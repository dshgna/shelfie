import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_PAGE_BYTES,
  createReadLinkState,
  handleReadLink,
  isPublicAddress,
  parseProductPage,
  type ReadLinkDeps,
} from './logic'

const ORIGIN = 'https://homeshelfie.example'
const PRODUCT_URL = 'https://shop.example.com/products/meadow-soap'

function request(body: unknown, url = 'https://project.example/functions/v1/read-link') {
  return new Request(url, {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      Authorization: 'Bearer invented-test-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

function dependencies(
  fetch: ReadLinkDeps['fetch'] = vi.fn(async () => new Response('')),
  resolve: ReadLinkDeps['resolve'] = async () => ['93.184.216.34'],
): ReadLinkDeps {
  return {
    fetch,
    resolve,
    lookupBarcode: vi.fn(async () => ({ status: 'not_found' as const })),
    now: () => 1_000,
    appOrigins: [ORIGIN],
    state: createReadLinkState(),
  }
}

function htmlResponse(html: string, headers: HeadersInit = {}) {
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers },
  })
}

afterEach(() => vi.restoreAllMocks())

describe('read-link product page parsing', () => {
  it('prefers JSON-LD Product data and extracts only visible page text', () => {
    const page = parseProductPage(
      `<html><head><script type="application/ld+json">
        {"@type":"Product","name":"Meadow Soap","brand":{"name":"Green Field"},"size":"400 ml","gtin13":"4006381333931"}
      </script><meta property="og:title" content="Wrong fallback"></head>
      <body><p>Meadow Soap, for daily use.</p><script>hidden secret</script></body></html>`,
      new URL(PRODUCT_URL),
    )
    expect(page).toMatchObject({
      name: 'Meadow Soap',
      brand: 'Green Field',
      size: '400 ml',
      barcode: '4006381333931',
      visibleText: 'Meadow Soap, for daily use.',
    })
  })

  it('falls back to Open Graph title when JSON-LD has no Product', () => {
    expect(
      parseProductPage(
        '<meta property="og:title" content="Calm Leaf Cleanser"><body>Cleanser</body>',
        new URL(PRODUCT_URL),
      ).name,
    ).toBe('Calm Leaf Cleanser')
  })
})

describe('read-link request flow', () => {
  it('fetches a public HTTPS page without cookies or caller headers and returns built-in details', async () => {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.redirect).toBe('manual')
      expect(init.credentials).toBe('omit')
      expect(init.headers).toEqual({
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Shelfie/1.0 (hello@homeshelfie.com)',
      })
      return htmlResponse(
        '<script type="application/ld+json">{"@type":"Product","name":"Meadow Soap","brand":"Green Field","size":"400 ml"}</script>',
      )
    })
    const response = await handleReadLink(request({ url: PRODUCT_URL }), dependencies(fetch))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: 'found',
      name: 'Meadow Soap',
      brand: 'Green Field',
      size: '400 ml',
      shop: 'Shop',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('passes a page barcode to the existing lookup seam before requesting AI', async () => {
    const lookupBarcode = vi.fn(async () => ({
      status: 'found' as const,
      source: 'beauty' as const,
      name: 'Barcode Soap',
      brand: 'Invented Brand',
      quantity: '250 ml',
      categories: [],
    }))
    const deps = dependencies(async () =>
      htmlResponse(
        '<script type="application/ld+json">{"@type":"Product","gtin13":"4006381333931"}</script><body>page</body>',
      ),
    )
    deps.lookupBarcode = lookupBarcode
    const response = await handleReadLink(request({ url: PRODUCT_URL }), deps)
    expect(lookupBarcode).toHaveBeenCalledWith('4006381333931')
    expect(await response.json()).toMatchObject({ status: 'found', name: 'Barcode Soap' })
  })

  it('returns visible text only when neither product metadata nor barcode gives a name', async () => {
    const response = await handleReadLink(
      request({ url: PRODUCT_URL }),
      dependencies(async () => htmlResponse('<body><p>Invented product description</p></body>')),
    )
    expect(await response.json()).toEqual({
      status: 'needs-ai',
      pageText: 'Invented product description',
    })
  })

  it('rejects private addresses before fetching', async () => {
    const fetch = vi.fn(async () => new Response(''))
    const response = await handleReadLink(
      request({ url: 'https://private.example.com/item' }),
      dependencies(fetch, async () => ['10.0.0.4']),
    )
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('revalidates every redirect and refuses a private redirect target', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { Location: 'https://private.example.com/inside' },
        }),
    )
    const response = await handleReadLink(
      request({ url: PRODUCT_URL }),
      dependencies(fetch, async (host) =>
        host === 'shop.example.com' ? ['93.184.216.34'] : ['127.0.0.1'],
      ),
    )
    expect(response.status).toBe(400)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('follows at most three public redirects', async () => {
    let hop = 0
    const fetch = vi.fn(async () => {
      hop += 1
      return new Response(null, {
        status: 302,
        headers: { Location: `https://shop.example.com/redirect-${hop}` },
      })
    })
    const response = await handleReadLink(request({ url: PRODUCT_URL }), dependencies(fetch))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'unreadable' })
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('rejects a page larger than one megabyte', async () => {
    const fetch = vi.fn(async () =>
      htmlResponse('<html></html>', { 'Content-Length': String(MAX_PAGE_BYTES + 1) }),
    )
    const response = await handleReadLink(request({ url: PRODUCT_URL }), dependencies(fetch))
    expect(await response.json()).toEqual({ status: 'unreadable' })
  })

  it('caps a streamed page even when it omits Content-Length', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new Uint8Array(MAX_PAGE_BYTES + 1))
              controller.close()
            },
          }),
          { headers: { 'Content-Type': 'text/html' } },
        ),
    )
    const response = await handleReadLink(request({ url: PRODUCT_URL }), dependencies(fetch))
    expect(await response.json()).toEqual({ status: 'unreadable' })
  })

  it.each([
    'http://shop.example.com/item',
    'https://127.0.0.1/item',
    'https://localhost/item',
    'https://shop.example.com/has space',
  ])('rejects unsafe URL %s', async (url) => {
    const fetch = vi.fn(async () => new Response(''))
    const response = await handleReadLink(request({ url }), dependencies(fetch))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not count a rejected per-user request against the shared rate limit', async () => {
    const deps = dependencies(async () => htmlResponse('<body>Invented page</body>'))
    let response: Response | undefined
    for (let attempt = 0; attempt < 9; attempt += 1) {
      response = await handleReadLink(request({ url: PRODUCT_URL }), deps)
    }
    expect(response?.status).toBe(429)
    expect(deps.state.all).toHaveLength(8)
  })

  it('allows only configured origins and exact request fields', async () => {
    const denied = await handleReadLink(
      new Request('https://project.example/functions/v1/read-link', {
        method: 'POST',
        headers: { Origin: 'https://elsewhere.example' },
        body: JSON.stringify({ url: PRODUCT_URL }),
      }),
      dependencies(),
    )
    const invalid = await handleReadLink(
      request({ url: PRODUCT_URL, itemName: 'leak' }),
      dependencies(),
    )
    expect(denied.status).toBe(403)
    expect(invalid.status).toBe(400)
  })
})

describe('public address checks', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '172.20.2.3',
    '192.168.1.1',
    '169.254.1.1',
    '::1',
    'fc00::1',
    'fe80::1',
  ])('rejects private address %s', (address) => expect(isPublicAddress(address)).toBe(false))
  it.each(['93.184.216.34', '2606:4700:4700::1111'])('accepts public address %s', (address) =>
    expect(isPublicAddress(address)).toBe(true),
  )
})
