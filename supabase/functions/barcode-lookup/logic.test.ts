import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_CACHE_ENTRIES,
  cachePut,
  UPSTREAM_PER_MINUTE,
  USER_AGENT,
  USER_PER_MINUTE,
  cleanText,
  createLookupState,
  handleLookup,
  isValidBarcode,
  parseOrigins,
  type LookupDeps,
} from './logic'

// Invented barcodes with valid check digits, and invented products. No real network.
const APP = 'capacitor://localhost'
const ORIGINS = ['https://homeshelfie.com', APP, 'https://localhost', 'http://localhost:5173']
const FOOD = '4006381333931' // EAN-13
const BEAUTY = '3600523303427'
const PET = '5000000000012'
const PRODUCT = '8710447445990'

function product(type: string, extra: Record<string, unknown> = {}) {
  return {
    status: 'success',
    result: { id: 'product_found', name: 'Product found' },
    product: {
      product_type: type,
      product_name: 'Invented Oat Shampoo',
      brands: 'Little Hill',
      quantity: '250 ml',
      categories_tags: ['en:hair-care', 'en:shampoos'],
      ...extra,
    },
  }
}

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

interface Captured {
  url: string
  init: RequestInit
}

function setup(answers: Array<Response | (() => Promise<Response>)> = []) {
  const seen: Captured[] = []
  let clock = Date.UTC(2026, 10, 28, 9, 0)
  const queue = [...answers]
  const deps: LookupDeps = {
    fetch: vi.fn(async (url: string, init: RequestInit) => {
      seen.push({ url, init })
      const next = queue.shift()
      if (!next) throw new Error('unexpected upstream call')
      return typeof next === 'function' ? next() : next
    }),
    now: () => clock,
    appOrigins: ORIGINS,
    state: createLookupState(),
  }
  return {
    deps,
    seen,
    tick: (ms: number) => {
      clock += ms
    },
  }
}

function request(
  body: unknown,
  {
    method = 'POST',
    origin = APP,
    token = 'Bearer invented-user-token',
    raw,
  }: { method?: string; origin?: string | null; token?: string; raw?: string } = {},
) {
  const headers: Record<string, string> = {
    authorization: token,
    'content-type': 'application/json',
    'x-forwarded-for': '203.0.113.7',
    cookie: 'invented=1',
    referer: 'capacitor://localhost/fill',
    'user-agent': 'InventedPhone/1.0',
  }
  if (origin !== null) headers.origin = origin
  return new Request('https://invented.supabase.co/functions/v1/barcode-lookup', {
    method,
    headers,
    ...(method === 'GET' || method === 'OPTIONS' ? {} : { body: raw ?? JSON.stringify(body) }),
  })
}

async function call(deps: LookupDeps, req: Request) {
  const response = await handleLookup(req, deps)
  const text = await response.text()
  return { response, body: text ? (JSON.parse(text) as Record<string, unknown>) : null }
}

let logs: { mock: { calls: unknown[][] } }[] = []
beforeEach(() => {
  logs = [
    vi.spyOn(console, 'log').mockImplementation(() => {}),
    vi.spyOn(console, 'error').mockImplementation(() => {}),
    vi.spyOn(console, 'warn').mockImplementation(() => {}),
    vi.spyOn(console, 'info').mockImplementation(() => {}),
  ]
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})
const logged = () =>
  logs.flatMap((spy) => spy.mock.calls.map((args: unknown[]) => args.map(String).join(' ')))

describe('the barcode itself', () => {
  it('accepts GTINs with the right check digit', () => {
    for (const code of [FOOD, '96385074', '036000291452', '10012345678902']) {
      expect(isValidBarcode(code), code).toBe(true)
    }
  })
  it('rejects a wrong check digit, wrong length or non-digits', () => {
    for (const code of [
      '4006381333932',
      '1234567',
      '123456789',
      '40063813339a1',
      '',
      ' 4006381333931',
    ]) {
      expect(isValidBarcode(code), code).toBe(false)
    }
  })
})

describe('the request', () => {
  it('rejects any method but POST (OPTIONS answers CORS)', async () => {
    const { deps } = setup()
    expect((await call(deps, request(undefined, { method: 'GET' }))).response.status).toBe(405)
    const pre = await handleLookup(request(undefined, { method: 'OPTIONS' }), deps)
    expect(pre.status).toBe(204)
    expect(pre.headers.get('access-control-allow-origin')).toBe(APP)
  })

  it('rejects the wrong shape, extra fields, oversized bodies and bad check digits', async () => {
    const { deps } = setup()
    for (const req of [
      request({ code: 4006381333931 }),
      request({ barcode: FOOD }),
      request({ code: FOOD, user: 'x' }),
      request([FOOD]),
      request(undefined, { raw: 'not json' }),
      request(undefined, { raw: JSON.stringify({ code: FOOD, pad: 'x'.repeat(250) }) }),
      request({ code: '4006381333932' }),
    ]) {
      const { response, body } = await call(deps, req)
      expect(response.status).toBeGreaterThanOrEqual(400)
      expect(body).toEqual({ status: 'error', reason: 'bad_request' })
    }
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('CORS allows only the listed origins, with Vary: Origin', async () => {
    const { deps } = setup([reply(200, product('food'))])
    for (const origin of ['https://evil.example', null]) {
      const response = await handleLookup(request({ code: FOOD }, { origin }), deps)
      expect(response.status).toBe(403)
      expect(response.headers.get('access-control-allow-origin')).toBeNull()
    }
    const ok = await handleLookup(request({ code: FOOD }, { origin: 'https://localhost' }), deps)
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://localhost')
    expect(ok.headers.get('vary')).toBe('Origin')
    expect(parseOrigins(' a , ,b')).toEqual(['a', 'b'])
  })
})

describe('Open Food Facts', () => {
  it.each([
    ['food', FOOD],
    ['beauty', BEAUTY],
    ['petfood', PET],
    ['product', PRODUCT],
  ])('a %s product is found', async (type, code) => {
    const { deps } = setup([reply(200, product(type))])
    const { body } = await call(deps, request({ code }))
    expect(body).toEqual({
      status: 'found',
      source: type,
      name: 'Invented Oat Shampoo',
      brand: 'Little Hill',
      quantity: '250 ml',
      categories: ['en:hair-care', 'en:shampoos'],
    })
  })

  it('a 404 is not found', async () => {
    const { deps } = setup([reply(404, { status: 'failure' })])
    expect((await call(deps, request({ code: FOOD }))).body).toEqual({ status: 'not_found' })
  })

  it('sends exactly the two allowed headers, and nothing from the incoming request', async () => {
    const { deps, seen } = setup([reply(200, product('food'))])
    await call(deps, request({ code: FOOD }))
    const [first] = seen
    expect(first?.url).toBe(
      `https://world.openfoodfacts.org/api/v3/product/${FOOD}?product_type=all&fields=product_type,product_name,brands,quantity,categories_tags`,
    )
    expect(first?.init.headers).toEqual({ 'User-Agent': USER_AGENT, Accept: 'application/json' })
    expect(first?.init.redirect).toBe('manual')
    const sent = JSON.stringify(first)
    for (const leak of [
      'invented-user-token',
      '203.0.113.7',
      'invented=1',
      'InventedPhone',
      'referer',
      'cookie',
    ]) {
      expect(sent).not.toContain(leak)
    }
  })

  it('follows a redirect to another allowed database', async () => {
    const { deps, seen } = setup([
      reply(302, undefined, {
        location: `https://world.openbeautyfacts.org/api/v3/product/${BEAUTY}?product_type=all`,
      }),
      reply(200, product('beauty')),
    ])
    const { body } = await call(deps, request({ code: BEAUTY }))
    expect(body?.source).toBe('beauty')
    expect(seen[1]?.url).toContain('world.openbeautyfacts.org')
    expect(seen[1]?.init.headers).toEqual({ 'User-Agent': USER_AGENT, Accept: 'application/json' })
  })

  it('rejects a redirect to any other host, and a third hop', async () => {
    const elsewhere = setup([reply(302, undefined, { location: 'https://tracker.example/x' })])
    expect((await call(elsewhere.deps, request({ code: FOOD }))).body).toEqual({
      status: 'error',
      reason: 'upstream',
    })
    const http = setup([reply(302, undefined, { location: 'http://world.openbeautyfacts.org/x' })])
    expect((await call(http.deps, request({ code: FOOD }))).body?.reason).toBe('upstream')
    const hop = (host: string) =>
      reply(302, undefined, { location: `https://${host}/api/v3/product/${FOOD}` })
    const third = setup([
      hop('world.openbeautyfacts.org'),
      hop('world.openproductsfacts.org'),
      hop('world.openpetfoodfacts.org'),
    ])
    expect((await call(third.deps, request({ code: FOOD }))).body?.reason).toBe('upstream')
    expect(third.seen).toHaveLength(3)
  })

  it('an unknown product type is an upstream error', async () => {
    const { deps } = setup([reply(200, product('cars'))])
    expect((await call(deps, request({ code: FOOD }))).body).toEqual({
      status: 'error',
      reason: 'upstream',
    })
  })

  it('429 and 503 are rate_limited; malformed JSON and timeouts are upstream', async () => {
    const limited = setup([reply(429, {}, { 'retry-after': '30' })])
    expect((await call(limited.deps, request({ code: FOOD }))).body).toEqual({
      status: 'error',
      reason: 'rate_limited',
      retryAfterSeconds: 30,
    })
    const busy = setup([reply(503, {})])
    expect((await call(busy.deps, request({ code: FOOD }))).body?.reason).toBe('rate_limited')
    const broken = setup([new Response('{not json', { status: 200 })])
    expect((await call(broken.deps, request({ code: FOOD }))).body?.reason).toBe('upstream')

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const slow = setup([
      () =>
        new Promise<Response>((_, reject) => {
          // Rejects when the 6 second timeout aborts the request.
          const init = slow.seen.at(-1)?.init
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        }),
    ])
    const pending = call(slow.deps, request({ code: FOOD }))
    // Wait (in real time) until the request has reached fetch, then let 6 seconds pass.
    while (slow.seen.length === 0) await new Promise((done) => setImmediate(done))
    await vi.advanceTimersByTimeAsync(6001)
    expect((await pending).body?.reason).toBe('upstream')
  })

  it('trims, length-limits and strips control characters from what comes back', async () => {
    const { deps } = setup([
      reply(
        200,
        product('beauty', {
          product_name: `  Night\u0000 Cream\u0007 ${'x'.repeat(200)} `,
          brands: '\u001b[31mBrand\u009b',
          quantity: '   ',
          categories_tags: ['en:a', 7, '', 'en:b', 'en:c', 'en:d', 'en:e', 'en:f', 'y'.repeat(90)],
        }),
      ),
    ])
    const { body } = await call(deps, request({ code: BEAUTY }))
    const name = String(body?.name)
    expect(name.length).toBeLessThanOrEqual(120)
    expect(name.startsWith('Night Cream')).toBe(true)
    // eslint-disable-next-line no-control-regex -- checking that none are left
    expect(/[\u0000-\u001f\u007f-\u009f]/.test(JSON.stringify(body))).toBe(false)
    expect(body?.quantity).toBeUndefined()
    expect(body?.categories).toEqual(['en:a', 'en:b', 'en:c', 'en:d', 'en:e'])
    expect(cleanText('y'.repeat(90), 60)?.length).toBe(60)
  })
})

describe('limits and cache', () => {
  it('answers a repeat from the cache: found 24 hours, not found 1 hour', async () => {
    const { deps, tick } = setup([reply(200, product('food')), reply(404, {}), reply(404, {})])
    await call(deps, request({ code: FOOD }))
    tick(23 * 60 * 60 * 1000)
    expect((await call(deps, request({ code: FOOD }))).body?.status).toBe('found')
    expect(deps.fetch).toHaveBeenCalledTimes(1)
    await call(deps, request({ code: BEAUTY }))
    tick(59 * 60 * 1000)
    await call(deps, request({ code: BEAUTY }))
    expect(deps.fetch).toHaveBeenCalledTimes(2)
    tick(2 * 60 * 1000)
    await call(deps, request({ code: BEAUTY }))
    expect(deps.fetch).toHaveBeenCalledTimes(3)
  })

  it('never caches errors, and keeps at most 500 entries', async () => {
    const { deps } = setup([reply(503, {}), reply(200, product('food'))])
    await call(deps, request({ code: FOOD }))
    expect((await call(deps, request({ code: FOOD }))).body?.status).toBe('found')
    const state = createLookupState()
    for (let i = 0; i < MAX_CACHE_ENTRIES + 10; i += 1) {
      cachePut(state, `code-${i}`, { status: 'not_found' }, 0)
    }
    expect(state.cache.size).toBe(MAX_CACHE_ENTRIES)
    expect(state.cache.has('code-0')).toBe(false) // the oldest went first
    cachePut(state, 'an-error', { status: 'error', reason: 'upstream' }, 0)
    expect(state.cache.has('an-error')).toBe(false)
  })

  it('allows at most 10 upstream reads a minute (redirect hops count)', async () => {
    const codes = [FOOD, BEAUTY, PET, PRODUCT, '96385074', '036000291452', '10012345678902']
    const answers = Array.from({ length: 20 }, () => reply(404, {}))
    const { deps, tick } = setup(answers)
    // 7 distinct reads plus 3 from different users' first calls... use distinct tokens.
    let sent = 0
    for (let i = 0; i < UPSTREAM_PER_MINUTE; i += 1) {
      const code = codes[i % codes.length] ?? FOOD
      deps.state.cache.clear()
      await call(deps, request({ code }, { token: `Bearer user-${i}` }))
      sent += 1
    }
    expect(sent).toBe(UPSTREAM_PER_MINUTE)
    deps.state.cache.clear()
    const over = await call(deps, request({ code: FOOD }, { token: 'Bearer another' }))
    expect(over.response.status).toBe(429)
    expect(over.body).toMatchObject({ status: 'error', reason: 'rate_limited' })
    expect(Number(over.body?.retryAfterSeconds)).toBeGreaterThan(0)
    tick(61_000)
    expect((await call(deps, request({ code: FOOD }, { token: 'Bearer another' }))).body).toEqual({
      status: 'not_found',
    })
  })

  it('allows at most 20 requests a minute per user (cache hits count)', async () => {
    const { deps, tick } = setup([reply(200, product('food'))])
    for (let i = 0; i < USER_PER_MINUTE; i += 1) await call(deps, request({ code: FOOD }))
    const over = await call(deps, request({ code: FOOD }))
    expect(over.body).toMatchObject({ status: 'error', reason: 'rate_limited' })
    // Another user is not affected.
    expect(
      (await call(deps, request({ code: FOOD }, { token: 'Bearer someone-else' }))).body?.status,
    ).toBe('found')
    tick(61_000)
    expect((await call(deps, request({ code: FOOD }))).body?.status).toBe('found')
  })
})

describe('privacy', () => {
  it('logs nothing for a found or not found product', async () => {
    const { deps } = setup([reply(200, product('food')), reply(404, {})])
    await call(deps, request({ code: FOOD }))
    await call(deps, request({ code: BEAUTY }))
    expect(logged()).toEqual([])
  })

  it('on an upstream failure logs only a fixed line with the status: no barcode, token or IP', async () => {
    const { deps } = setup([reply(500, { error: 'Invented upstream detail' })])
    await call(deps, request({ code: FOOD }))
    expect(logged()).toEqual(['barcode-lookup: upstream failed (500)'])
    const text = logged().join(' ')
    for (const leak of [FOOD, 'invented-user-token', '203.0.113.7', 'Invented upstream detail']) {
      expect(text).not.toContain(leak)
    }
  })
})
