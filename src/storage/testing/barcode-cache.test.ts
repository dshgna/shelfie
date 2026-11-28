import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { cacheRow, createMemoryBarcodeCache, type BarcodeCacheStore } from '../barcode-cache'
import { EXPORTED_TABLES, LOCAL_ONLY_TABLES, STORES_V1, openDb, type ShelfieDB } from '../db'
import { createDexieBarcodeCache } from '../dexie-barcode-cache'

// Invented products only.
const FOUND = {
  status: 'found' as const,
  source: 'beauty' as const,
  name: 'Invented Oat Shampoo',
  categories: ['en:shampoos'],
}
const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(Date.UTC(2026, 10, 28, 9, 0))
const later = (days: number) => new Date(NOW.getTime() + days * DAY)

let db: ShelfieDB | undefined
afterEach(async () => {
  if (db) {
    db.close()
    await db.delete()
    db = undefined
  }
})

function stores(): [string, () => BarcodeCacheStore][] {
  return [
    ['memory', () => createMemoryBarcodeCache()],
    [
      'dexie',
      () => {
        db = openDb(`barcode-cache-test-${Math.random().toString(36).slice(2)}`)
        return createDexieBarcodeCache(db)
      },
    ],
  ]
}

describe.each(stores())('the %s barcode cache', (_, make) => {
  it('keeps a found product for 90 days', async () => {
    const cache = make()
    await cache.put('4006381333931', FOUND, NOW)
    expect(await cache.get('4006381333931', later(89))).toEqual(FOUND)
    expect(await cache.get('4006381333931', later(91))).toBeUndefined()
  })

  it('keeps not found for 7 days', async () => {
    const cache = make()
    await cache.put('4006381333931', { status: 'not_found' }, NOW)
    expect(await cache.get('4006381333931', later(6))).toEqual({ status: 'not_found' })
    expect(await cache.get('4006381333931', later(8))).toBeUndefined()
  })

  it('has nothing for an unknown barcode', async () => {
    expect(await make().get('96385074', NOW)).toBeUndefined()
  })
})

describe('the barcode cache is not user data', () => {
  it('is never part of an export (or sync)', () => {
    expect(EXPORTED_TABLES).not.toContain('barcodeCache')
    expect(LOCAL_ONLY_TABLES).toContain('barcodeCache')
    // Every table is either exported or local-only, so a new table has to choose.
    expect([...EXPORTED_TABLES, ...LOCAL_ONLY_TABLES].sort()).toEqual(Object.keys(STORES_V1).sort())
  })

  it('an export built from EXPORTED_TABLES contains no barcodeCache rows', async () => {
    db = openDb(`barcode-export-test-${Math.random().toString(36).slice(2)}`)
    await db.barcodeCache.put(cacheRow('4006381333931', FOUND, NOW))
    const exported: Record<string, unknown[]> = {}
    for (const table of EXPORTED_TABLES) exported[table] = await db.table(table).toArray()
    expect(Object.keys(exported)).not.toContain('barcodeCache')
    expect(JSON.stringify(exported)).not.toContain('Invented Oat Shampoo')
  })
})
