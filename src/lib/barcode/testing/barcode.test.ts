import { describe, expect, it, vi } from 'vitest'
import { createMemoryBarcodeCache } from '../../../storage/barcode-cache'
import { rowsFromReply } from '../../../ui/fill/review'
import { shelfFor } from '../categories'
import {
  createLookupQueue,
  lookupBarcode,
  parseReply,
  type Invoke,
  type LookupDeps,
} from '../lookup'
import { placeholderName, rowFromScan } from '../rows'
import { isValidBarcode, normaliseBarcode, upcEToUpcA } from '../validate'

// Invented barcodes (valid check digits) and invented products. No network.
const EAN13 = '4006381333931'
const UPCA = '036000291452'
const EAN8 = '96385074'
const NOW = new Date(Date.UTC(2026, 10, 28, 9, 0))

const found = (source: string, categories: string[] = []) => ({
  status: 'found',
  source,
  name: 'Invented Oat Shampoo',
  brand: 'Little Hill',
  quantity: '250 ml',
  categories,
})

function deps(over: Partial<LookupDeps> = {}, data: unknown = found('beauty', ['en:shampoos'])) {
  const invoke = vi.fn<Invoke>(async () => ({ data, error: null }))
  return {
    invoke,
    deps: {
      optedIn: async () => true,
      signedIn: async () => true,
      invoke,
      cache: createMemoryBarcodeCache(),
      now: () => NOW,
      ...over,
    } satisfies LookupDeps,
  }
}

describe('barcode numbers', () => {
  it('accepts valid EAN-13, UPC-A and EAN-8, and rejects bad check digits', () => {
    for (const code of [EAN13, UPCA, EAN8]) expect(isValidBarcode(code), code).toBe(true)
    for (const code of ['4006381333932', '036000291453', '96385075', '12345', 'abcdefgh']) {
      expect(isValidBarcode(code), code).toBe(false)
    }
  })

  it('expands UPC-E to UPC-A before checking it', () => {
    expect(upcEToUpcA('04252614')).toBe('042100005264')
    expect(normaliseBarcode('04252614', 'UPC_E')).toBe('042100005264')
    expect(normaliseBarcode('04252615', 'UPC_E')).toBeNull()
    expect(normaliseBarcode(` ${EAN13} `)).toBe(EAN13)
  })
})

describe('lookupBarcode', () => {
  it('refuses unless the person turned lookups on, and sends nothing', async () => {
    const { deps: d, invoke } = deps({ optedIn: async () => false })
    expect(await lookupBarcode(EAN13, d)).toEqual({ status: 'error', error: 'not_enabled' })
    expect(invoke).not.toHaveBeenCalled()
  })

  it('refuses when signed out', async () => {
    const { deps: d, invoke } = deps({ signedIn: async () => false })
    expect(await lookupBarcode(EAN13, d)).toEqual({ status: 'error', error: 'not_signed_in' })
    expect(invoke).not.toHaveBeenCalled()
  })

  it('an invalid barcode never leaves the phone', async () => {
    const { deps: d, invoke } = deps()
    expect((await lookupBarcode('4006381333932', d)).status).toBe('error')
    expect(invoke).not.toHaveBeenCalled()
  })

  it.each([
    ['food', ['en:breakfast-cereals'], 'kitchen'],
    ['beauty', ['en:shampoos'], 'hair'],
    ['petfood', ['en:dog-food'], 'household'],
    ['product', ['en:dishwashing-liquids'], 'kitchen'],
  ])(
    'finds a %s product through the function, with only the code in the body',
    async (source, tags, category) => {
      const { deps: d, invoke } = deps({}, found(source, tags))
      const result = await lookupBarcode(EAN13, d)
      expect(result).toMatchObject({ status: 'found', source, name: 'Invented Oat Shampoo' })
      expect(result.status === 'found' && result.category.category).toBe(category)
      expect(invoke).toHaveBeenCalledWith('barcode-lookup', { body: { code: EAN13 } })
    },
  )

  it('maps not found, rate limited, upstream and network failures', async () => {
    expect(await lookupBarcode(EAN13, deps({}, { status: 'not_found' }).deps)).toEqual({
      status: 'not_found',
    })
    const limited = new Response(
      JSON.stringify({ status: 'error', reason: 'rate_limited', retryAfterSeconds: 20 }),
      { status: 429 },
    )
    const rateLimited = deps({
      invoke: async () => ({ data: null, error: { context: limited } }),
    })
    expect(await lookupBarcode(EAN13, rateLimited.deps)).toEqual({
      status: 'error',
      error: 'rate_limited',
      retryAfterSeconds: 20,
    })
    expect(
      await lookupBarcode(EAN13, deps({}, { status: 'error', reason: 'upstream' }).deps),
    ).toEqual({ status: 'error', error: 'network' })
    const offline = deps({ invoke: async () => ({ data: null, error: new Error('offline') }) })
    expect(await lookupBarcode(EAN13, offline.deps)).toEqual({ status: 'error', error: 'network' })
    const thrown = deps({ invoke: async () => Promise.reject(new Error('offline')) })
    expect(await lookupBarcode(EAN13, thrown.deps)).toEqual({ status: 'error', error: 'network' })
  })

  it('checks the reply shape again: anything else is bad_response', async () => {
    for (const data of [
      null,
      'found',
      { status: 'found', source: 'cars', name: 'x', categories: [] },
      { status: 'found', source: 'food', categories: [] },
      { status: 'error', reason: 'something' },
    ]) {
      expect(await lookupBarcode(EAN13, deps({}, data).deps)).toEqual({
        status: 'error',
        error: 'bad_response',
      })
    }
    const messy = parseReply({
      status: 'found',
      source: 'beauty',
      name: `  <b>Night</b>\u0000 Cream ${'x'.repeat(300)}`,
      brand: '',
      categories: ['en:a', 1, 'en:b'],
    })
    expect(messy?.status).toBe('found')
    if (messy?.status === 'found') {
      expect(messy.name.length).toBeLessThanOrEqual(120)
      expect(messy.name).not.toContain('\u0000')
      expect(messy.brand).toBeUndefined()
      expect(messy.categories).toEqual(['en:a', 'en:b'])
    }
  })

  it('a cached product is not looked up again; errors are not cached', async () => {
    const { deps: d, invoke } = deps()
    await lookupBarcode(EAN13, d)
    await lookupBarcode(EAN13, d)
    expect(invoke).toHaveBeenCalledTimes(1)
    const failing = deps({}, { status: 'error', reason: 'upstream' })
    await lookupBarcode(EAN13, failing.deps)
    await lookupBarcode(EAN13, failing.deps)
    expect(failing.invoke).toHaveBeenCalledTimes(2)
  })

  it('looks again once the cached answer has expired', async () => {
    let now = NOW
    const { deps: d, invoke } = deps({ now: () => now })
    await lookupBarcode(EAN13, d)
    now = new Date(NOW.getTime() + 91 * 24 * 60 * 60 * 1000)
    await lookupBarcode(EAN13, d)
    expect(invoke).toHaveBeenCalledTimes(2)
  })
})

describe('the lookup queue', () => {
  it('looks codes up one at a time, in order, and shares an in-flight request', async () => {
    const order: string[] = []
    let running = 0
    let most = 0
    const lookup = vi.fn(async (code: string) => {
      running += 1
      most = Math.max(most, running)
      order.push(code)
      await new Promise((done) => setTimeout(done, 5))
      running -= 1
      return { status: 'not_found' as const }
    })
    const queue = createLookupQueue(lookup)
    await Promise.all([queue(EAN13), queue(UPCA), queue(EAN13), queue(EAN8)])
    expect(order).toEqual([EAN13, UPCA, EAN8])
    expect(most).toBe(1)
  })
})

describe('shelves from category tags', () => {
  it.each([
    ['beauty', ['en:shampoos'], 'hair', 'Shampoo', true],
    ['beauty', ['en:sunscreens'], 'skincare', 'Step 7 · Sun Protection', true],
    ['beauty', ['en:toothpastes'], 'dental', 'Dental Care', true],
    ['product', ['en:laundry-detergents'], 'laundry', 'Washing', true],
    ['product', ['en:toilet-paper'], 'bathroom', 'Toilet Paper', true],
    ['product', ['en:candles'], 'household', 'Other', false],
    ['food', ['en:breakfast-cereals'], 'kitchen', 'Other', false],
    ['petfood', ['en:cat-food'], 'household', 'Other', false],
    ['beauty', [], 'beauty', 'Other', false],
  ] as const)('%s %j → %s › %s', (source, tags, category, group, sure) => {
    expect(shelfFor(source, tags)).toEqual({ category, group, sure })
  })
})

describe('rows for Review', () => {
  it('a found product is a confident row; anything else is flagged with a placeholder name', () => {
    const today = '2026-11-28'
    const named = rowFromScan(
      {
        code: EAN13,
        count: 2,
        result: {
          status: 'found',
          name: 'Invented Oat Shampoo',
          brand: 'Little Hill',
          quantity: '250 ml',
          source: 'beauty',
          category: shelfFor('beauty', ['en:shampoos']),
        },
      },
      today,
    )
    const unnamed = rowFromScan({ code: UPCA, count: 1 }, today)
    const rows = rowsFromReply({ rows: [named, unnamed] }, today)
    expect(rows.map((row) => [row.draft.name, row.draft.quantity, row.draft.confidence])).toEqual([
      ['Invented Oat Shampoo', 2, 'high'],
      [placeholderName(UPCA), 1, 'low'],
    ])
    expect(rows[0]?.draft.category).toBe('hair')
  })
})
