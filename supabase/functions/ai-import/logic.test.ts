import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ALL_PER_MINUTE,
  MAX_BODY_BYTES,
  MAX_COUNT,
  MAX_IMAGE_BASE64,
  MAX_ITEMS,
  MAX_PAGE_TEXT,
  TEXT_LIMITS,
  USER_PER_DAY,
  USER_PER_MINUTE,
  createImportState,
  handleImport,
  isValidImage,
  parseOrigins,
  type ImportDeps,
  type ImportItem,
} from './logic'
import { ReaderFailure, type ReadItemsInput, type ReaderResult, type ShelfieReader } from './reader'

const APP = 'capacitor://localhost'
const ORIGINS = ['https://homeshelfie.com', APP]
const JPEG = '/9j/' + 'A'.repeat(96)
const MODEL = 'invented-model'

function setup(answers: Array<ReaderResult | Error> = [], over: Partial<ImportDeps> = {}) {
  const queue = [...answers]
  const seen: ReadItemsInput[] = []
  let clock = Date.UTC(2026, 11, 8, 9, 0)
  const readItems = vi.fn(async (input: ReadItemsInput) => {
    seen.push(input)
    const next = queue.shift()
    if (!next) throw new Error('unexpected reader call')
    if (next instanceof Error) throw next
    return next
  })
  const reader: ShelfieReader = { readItems }
  const deps: ImportDeps = {
    reader,
    model: MODEL,
    now: () => clock,
    appOrigins: ORIGINS,
    state: createImportState(),
    ...over,
  }
  return {
    deps,
    seen,
    readItems,
    advance: (ms: number) => {
      clock += ms
    },
  }
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://invented.supabase.co/functions/v1/ai-import', {
    method: 'POST',
    headers: {
      origin: APP,
      authorization: 'Bearer invented-user-token',
      'content-type': 'application/json',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const valid = { image: JPEG, mediaType: 'image/jpeg' }
const inventedRows = [{ name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 2 }]
const result = (rows: ReaderResult['rows'] = inventedRows, inputTokens = 12, outputTokens = 7) => ({
  rows,
  usage: { inputTokens, outputTokens },
})

afterEach(() => vi.restoreAllMocks())

describe('the request', () => {
  it('allows only app origins, answers preflight, and only POST', async () => {
    const { deps } = setup()
    expect(
      (await handleImport(post(valid, { origin: 'https://elsewhere.example' }), deps)).status,
    ).toBe(403)
    const preflight = await handleImport(
      new Request('https://invented.supabase.co/functions/v1/ai-import', {
        method: 'OPTIONS',
        headers: { origin: APP },
      }),
      deps,
    )
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe(APP)
    const get = await handleImport(
      new Request('https://invented.supabase.co/functions/v1/ai-import', {
        headers: { origin: APP },
      }),
      deps,
    )
    expect(get.status).toBe(405)
  })

  it('accepts only the existing image shape and a base64 JPEG', async () => {
    for (const body of [
      'not json',
      [],
      { image: JPEG },
      { ...valid, extra: 'x' },
      { ...valid, mediaType: 'image/png' },
      { ...valid, image: 'iVBORw0KGgo=' },
      { ...valid, image: '/9j/***' },
      { ...valid, image: 42 },
    ]) {
      const { deps, readItems } = setup()
      const response = await handleImport(post(body), deps)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ status: 'error', reason: 'bad_request' })
      expect(readItems).not.toHaveBeenCalled()
    }
    expect(isValidImage('/9j/' + 'A'.repeat(MAX_IMAGE_BASE64))).toBe(false)
  })

  it('refuses oversized request bodies before calling the reader', async () => {
    const { deps, readItems } = setup()
    const big = await handleImport(
      post({ ...valid, image: '/9j/' + 'A'.repeat(MAX_BODY_BYTES) }),
      deps,
    )
    expect(big.status).toBe(413)
    expect(readItems).not.toHaveBeenCalled()
  })

  it('answers unavailable without a configured reader or model', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const over of [{ reader: undefined }, { model: undefined }, { model: '  ' }]) {
      const { deps, readItems } = setup([], over)
      const response = await handleImport(post(valid), deps)
      expect(response.status).toBe(503)
      expect(await response.json()).toEqual({ status: 'error', reason: 'unavailable' })
      expect(readItems).not.toHaveBeenCalled()
    }
  })

  it('reads APP_ORIGINS without blanks', () => {
    expect(parseOrigins(' https://a.example , ,capacitor://localhost ')).toEqual([
      'https://a.example',
      'capacitor://localhost',
    ])
    expect(parseOrigins(undefined)).toEqual([])
  })

  it('accepts only one nonempty text field within the existing limit', async () => {
    const { deps, readItems } = setup([result()])
    const response = await handleImport(post({ text: 'Invented public product page' }), deps)
    expect(response.status).toBe(200)
    expect(readItems).toHaveBeenCalledWith({ kind: 'text', text: 'Invented public product page' })

    for (const text of ['', 'x'.repeat(MAX_PAGE_TEXT + 1)]) {
      const invalid = await handleImport(post({ text }), deps)
      expect(invalid.status).toBe(400)
      expect(await invalid.json()).toEqual({ status: 'error', reason: 'bad_request' })
    }
  })

  it('passes only the image or visible text to the provider-neutral reader', async () => {
    const imageRead = setup([result()])
    const imageResponse = await handleImport(post(valid), imageRead.deps)
    expect(imageResponse.status).toBe(200)
    expect(imageRead.seen).toEqual([{ kind: 'screenshot', image: JPEG }])

    const textRead = setup([result()])
    await handleImport(post({ text: 'Invented page text' }), textRead.deps)
    expect(textRead.seen).toEqual([{ kind: 'text', text: 'Invented page text' }])
  })
})

describe('the app reply', () => {
  it('preserves the output shape and checks, trims, and length-limits every raw row', async () => {
    const rows = [
      { name: '  Invented Gel Cleanser ', brand: 'Meadowbrook', size: '150 ml', count: 2 },
      { name: 'Invented Toner', brand: '', size: '', count: 0 },
      { name: '', brand: 'No name', size: '', count: 1 },
      { name: 'X'.repeat(200), brand: 'B'.repeat(200), size: 'S'.repeat(200), count: 1.5 },
      { name: 'Line\u0007break', brand: 'Brand', size: '1 l', count: MAX_COUNT + 1 },
    ]
    const { deps } = setup([result(rows)])
    const response = await handleImport(post(valid), deps)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({
      status: 'ok',
      items: [
        { name: 'Invented Gel Cleanser', brand: 'Meadowbrook', size: '150 ml', count: 2 },
        { name: 'Invented Toner', brand: '', size: '', count: 1 },
        {
          name: 'X'.repeat(TEXT_LIMITS.name),
          brand: 'B'.repeat(TEXT_LIMITS.brand),
          size: 'S'.repeat(TEXT_LIMITS.size),
          count: 1,
        },
        { name: 'Line break', brand: 'Brand', size: '1 l', count: 1 },
      ],
    })
  })

  it('keeps at most MAX_ITEMS rows and drops fields outside the public shape', async () => {
    const rows = Array.from({ length: MAX_ITEMS + 5 }, (_, index) => ({
      name: `Invented ${index}`,
      brand: '',
      size: '',
      count: 1,
      price: '£2.00',
      shelf: 'kitchen',
    }))
    const { deps } = setup([result(rows)])
    const response = await handleImport(post(valid), deps)
    const body = (await response.json()) as { items: ImportItem[] }
    expect(body.items).toHaveLength(MAX_ITEMS)
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(['brand', 'count', 'name', 'size'])
  })

  it.each([
    ['rate_limited', 429, 429],
    ['too_large', 422, 422],
    ['unreadable', 422, 422],
    ['upstream', 502, 502],
  ] as const)(
    'maps provider-neutral %s failures to the existing app response',
    async (reason, status, expected) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { deps } = setup([new ReaderFailure(reason)])
      const response = await handleImport(post(valid), deps)
      expect(response.status).toBe(status)
      expect(await response.json()).toEqual(
        reason === 'rate_limited'
          ? { status: 'error', reason, retryAfterSeconds: 30 }
          : { status: 'error', reason: reason === 'upstream' ? 'upstream' : 'unreadable' },
      )
      expect(response.status).toBe(expected)
      expect(log.mock.calls.flat().join(' ')).not.toMatch(/anthropic|openai|invented-user-token/i)
    },
  )

  it('maps unexpected reader failures without exposing their message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { deps } = setup([new Error('invented private provider detail')])
    const response = await handleImport(post(valid), deps)
    expect(await response.json()).toEqual({ status: 'error', reason: 'upstream' })
    expect(log.mock.calls.flat().join(' ')).not.toContain('invented private provider detail')
  })
})

describe('the limits', () => {
  it(`allows ${USER_PER_MINUTE} a minute per user, then says how long to wait`, async () => {
    const answers = Array.from({ length: USER_PER_MINUTE + 2 }, () => result([]))
    const { deps, advance } = setup(answers)
    for (let index = 0; index < USER_PER_MINUTE; index += 1) {
      expect((await handleImport(post(valid), deps)).status).toBe(200)
    }
    const limited = await handleImport(post(valid), deps)
    expect(limited.status).toBe(429)
    expect(await limited.json()).toEqual({
      status: 'error',
      reason: 'rate_limited',
      retryAfterSeconds: 60,
    })
    expect(
      (await handleImport(post(valid, { authorization: 'Bearer another-user' }), deps)).status,
    ).toBe(200)
    advance(61_000)
    expect(deps.state.users.size).toBe(2)
  })

  it(`allows ${USER_PER_DAY} a day per user`, async () => {
    const { deps, advance } = setup(Array.from({ length: USER_PER_DAY }, () => result([])))
    for (let index = 0; index < USER_PER_DAY; index += 1) {
      expect((await handleImport(post(valid), deps)).status).toBe(200)
      advance(15_000)
    }
    const limited = await handleImport(post(valid), deps)
    expect(limited.status).toBe(429)
    const body = (await limited.json()) as { retryAfterSeconds: number }
    expect(body.retryAfterSeconds).toBeGreaterThan(60)
  })

  it(`allows ${ALL_PER_MINUTE} a minute for everyone on one instance`, async () => {
    const { deps } = setup(Array.from({ length: ALL_PER_MINUTE }, () => result([])))
    for (let index = 0; index < ALL_PER_MINUTE; index += 1) {
      const response = await handleImport(
        post(valid, { authorization: `Bearer user-${index}` }),
        deps,
      )
      expect(response.status).toBe(200)
    }
    const limited = await handleImport(post(valid, { authorization: 'Bearer user-x' }), deps)
    expect(limited.status).toBe(429)
  })
})
