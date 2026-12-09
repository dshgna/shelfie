import { describe, expect, it, vi } from 'vitest'
import { MAX_ITEMS, TEXT_LIMITS, parseImportReply, readScreenshot, type Invoke } from '../read'

// Invented pictures and products; the function is a fake invoke. No network.
const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
const toBase64 = async () => '/9j/4AAQ'

function answering(data: unknown, error: unknown = null) {
  const calls: Parameters<Invoke>[] = []
  const invoke: Invoke = vi.fn(async (...args: Parameters<Invoke>) => {
    calls.push(args)
    return { data, error }
  })
  return { invoke, calls }
}

/** A FunctionsHttpError's shape: the reply is on `context`. */
const httpError = (status: number, body: unknown) => ({
  name: 'FunctionsHttpError',
  context: new Response(JSON.stringify(body), { status }),
})

describe('readScreenshot', () => {
  it('sends only the picture, as a base64 JPEG, to ai-import', async () => {
    const { invoke, calls } = answering({ status: 'ok', items: [] })
    await readScreenshot(JPEG, { invoke, toBase64 })
    expect(calls).toEqual([['ai-import', { body: { image: '/9j/4AAQ', mediaType: 'image/jpeg' } }]])
  })

  it('returns the items, checked again on the device', async () => {
    const { invoke } = answering({
      status: 'ok',
      items: [
        { name: ' Invented Toner ', brand: 'Fernleaf', size: '200 ml', count: 2 },
        { name: '', brand: 'No name', size: '', count: 1 },
        { name: 'N'.repeat(500), brand: 7, size: null, count: -3, price: '£4' },
      ],
    })
    expect(await readScreenshot(JPEG, { invoke, toBase64 })).toEqual({
      ok: true,
      items: [
        { name: 'Invented Toner', brand: 'Fernleaf', size: '200 ml', count: 2 },
        { name: 'N'.repeat(TEXT_LIMITS.name), brand: '', size: '', count: 1 },
      ],
    })
  })

  it('maps each error reply, kept calm and short', async () => {
    const cases: [unknown, unknown][] = [
      [
        httpError(429, { status: 'error', reason: 'rate_limited', retryAfterSeconds: 42 }),
        { ok: false, error: 'rate_limited', retryAfterSeconds: 42 },
      ],
      [
        httpError(422, { status: 'error', reason: 'unreadable' }),
        { ok: false, error: 'unreadable' },
      ],
      [
        httpError(503, { status: 'error', reason: 'unavailable' }),
        { ok: false, error: 'unavailable' },
      ],
      [httpError(502, { status: 'error', reason: 'upstream' }), { ok: false, error: 'network' }],
      [
        httpError(400, { status: 'error', reason: 'bad_request' }),
        { ok: false, error: 'bad_response' },
      ],
      [httpError(500, { surprise: true }), { ok: false, error: 'bad_response' }],
      [{ name: 'FunctionsFetchError' }, { ok: false, error: 'network' }],
    ]
    for (const [error, expected] of cases) {
      const { invoke } = answering(null, error)
      expect(await readScreenshot(JPEG, { invoke, toBase64 })).toEqual(expected)
    }
  })

  it('never throws: a failed send is a network error', async () => {
    const invoke: Invoke = async () => {
      throw new TypeError('Failed to fetch')
    }
    expect(await readScreenshot(JPEG, { invoke, toBase64 })).toEqual({
      ok: false,
      error: 'network',
    })
  })
})

describe('parseImportReply', () => {
  it('keeps at most MAX_ITEMS items and refuses unknown shapes', () => {
    const many = Array.from({ length: MAX_ITEMS + 3 }, (_, i) => ({
      name: `Invented ${i}`,
      brand: '',
      size: '',
      count: 1,
    }))
    const reply = parseImportReply({ status: 'ok', items: many })
    expect(reply?.status === 'ok' && reply.items).toHaveLength(MAX_ITEMS)
    expect(parseImportReply({ status: 'ok' })).toBeNull()
    expect(parseImportReply({ status: 'error', reason: 'mystery' })).toBeNull()
    expect(parseImportReply('ok')).toBeNull()
  })
})
