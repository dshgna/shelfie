// The barcode lookup cache: what the barcode-lookup function said about a barcode, kept on this
// device so the same product is looked up once. It holds product facts only (name, brand,
// quantity, source, category tags), nothing about the person, and is not user data: it is never
// exported or synced (db.ts EXPORTED_TABLES) and is cleared with the account's other local data.
//
// How long an answer is kept: found 90 days, not found 7 days. Errors are never cached.
// Two versions, as for the other repositories: createMemoryBarcodeCache (here, for tests) and
// createDexieBarcodeCache (dexie-barcode-cache.ts, for the app). This file must not import Dexie.

export type CachedLookup =
  | {
      status: 'found'
      source: 'food' | 'beauty' | 'petfood' | 'product'
      name: string
      brand?: string
      quantity?: string
      categories: string[]
    }
  | { status: 'not_found' }

export interface BarcodeCacheRow {
  code: string
  result: CachedLookup
  /** ISO date-time the answer came. */
  fetchedAt: string
  /** ISO date-time after which it is looked up again. */
  expiresAt: string
}

export const FOUND_DAYS = 90
export const NOT_FOUND_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export interface BarcodeCacheStore {
  /** The cached answer, if there is one that hasn't expired at `now`. */
  get(code: string, now: Date): Promise<CachedLookup | undefined>
  /** Keeps an answer (found or not found) until its expiry. */
  put(code: string, result: CachedLookup, now: Date): Promise<void>
}

/** The row to store for an answer, with its expiry. */
export function cacheRow(code: string, result: CachedLookup, now: Date): BarcodeCacheRow {
  const days = result.status === 'found' ? FOUND_DAYS : NOT_FOUND_DAYS
  return {
    code,
    result,
    fetchedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + days * DAY_MS).toISOString(),
  }
}

export function isFresh(row: BarcodeCacheRow | undefined, now: Date): row is BarcodeCacheRow {
  return row !== undefined && row.expiresAt > now.toISOString()
}

export function createMemoryBarcodeCache(): BarcodeCacheStore & {
  rows: Map<string, BarcodeCacheRow>
} {
  const rows = new Map<string, BarcodeCacheRow>()
  return {
    rows,
    async get(code, now) {
      const row = rows.get(code)
      return isFresh(row, now) ? structuredClone(row.result) : undefined
    },
    async put(code, result, now) {
      rows.set(code, cacheRow(code, structuredClone(result), now))
    },
  }
}
