// The barcode lookup cache in the account's own database (barcode-cache.ts has the rules).
import { cacheRow, isFresh, type BarcodeCacheStore } from './barcode-cache'
import type { ShelfieDB } from './db'

export function createDexieBarcodeCache(db: ShelfieDB): BarcodeCacheStore {
  return {
    async get(code, now) {
      const row = await db.barcodeCache.get(code)
      return isFresh(row, now) ? row.result : undefined
    },
    async put(code, result, now) {
      await db.barcodeCache.put(cacheRow(code, result, now))
    },
  }
}
