import { describe, expect, it } from 'vitest'
import { normRow } from '../../../domain/import-rows'
import { rowsFromItems } from '../items'

// Invented products only.
const TODAY = '2026-12-09'

describe('rowsFromItems', () => {
  it('picks the shelf on the device from the name, with the next likeliest as an alternative', () => {
    const [toner] = rowsFromItems(
      [{ name: 'Rice Water Toner', brand: 'Fernleaf', size: '200 ml', count: 2 }],
      TODAY,
    )
    const read = normRow(toner, TODAY)
    expect(read.ok && read.draft).toMatchObject({
      name: 'Rice Water Toner',
      brand: 'Fernleaf',
      size: '200 ml',
      quantity: 2,
      boughtAt: TODAY,
      category: 'skincare',
      group: 'Step 3 · Toner',
      confidence: 'high',
      alternatives: [{ category: 'skincare', group: 'Step 4 · Essence' }],
    })
  })

  it('puts an unknown product on the fallback shelf, flagged for Review', () => {
    const [candle] = rowsFromItems([{ name: 'Candle', brand: '', size: '', count: 1 }], TODAY)
    const read = normRow(candle, TODAY)
    expect(read.ok && read.draft).toMatchObject({
      category: 'household',
      group: 'Other',
      confidence: 'low',
    })
  })
})
