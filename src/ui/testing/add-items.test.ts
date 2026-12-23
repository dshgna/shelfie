import { describe, expect, it } from 'vitest'
import { normRow } from '../../domain/import-rows'
import {
  MAX_HOW_MANY,
  MIN_HOW_MANY,
  UNSURE_SHELF,
  clampHowMany,
  detailLine,
  rawRow,
  shelfLabel,
  shortGroup,
  type AddedItem,
} from '../fill/add-items'

// Invented items only.

const toner: AddedItem = {
  key: 'added-0',
  name: 'Rice Toner',
  brand: 'Fernleaf',
  size: '200 ml',
  count: 2,
  boughtAt: '2026-12-08',
  shelf: { category: 'skincare', group: 'Step 3 · Toner' },
  sure: true,
}

describe('add-items', () => {
  it('shows shelves without the skincare step number', () => {
    expect(shortGroup('Step 3 · Toner')).toBe('Toner')
    expect(shortGroup('Dishwashing')).toBe('Dishwashing')
    expect(shelfLabel(toner.shelf)).toBe('Skincare › Toner')
  })

  it('builds the list line, skipping a blank brand or size', () => {
    expect(detailLine(toner)).toBe('Fernleaf · 200 ml · ×2 · Skincare › Toner')
    expect(detailLine({ ...toner, brand: '  ', size: '' })).toBe('×2 · Skincare › Toner')
  })

  it('makes a raw row normRow reads, sure or flagged', () => {
    const sure = normRow(rawRow(toner, '2026-12-08'), '2026-12-08')
    expect(sure.ok && sure.draft).toMatchObject({
      name: 'Rice Toner',
      brand: 'Fernleaf',
      size: '200 ml',
      quantity: 2,
      boughtAt: '2026-12-08',
      category: 'skincare',
      group: 'Step 3 · Toner',
      confidence: 'high',
    })
    const unsure = normRow(
      rawRow({ ...toner, name: 'Candle', shelf: UNSURE_SHELF, sure: false }, '2026-12-08'),
      '2026-12-08',
    )
    expect(unsure.ok && unsure.draft).toMatchObject({
      category: 'household',
      group: 'Other',
      confidence: 'low',
    })
  })

  it('carries a cleaned shop link into the review row', () => {
    const withLink = { ...toner, link: 'https://shop.example/toner?variant=blue' }
    const result = normRow(rawRow(withLink, '2026-12-08'), '2026-12-08')
    expect(result.ok && result.draft.link).toBe('https://shop.example/toner?variant=blue')
  })

  it('keeps How many whole and between 1 and 99', () => {
    expect(clampHowMany(0)).toBe(MIN_HOW_MANY)
    expect(clampHowMany(150)).toBe(MAX_HOW_MANY)
    expect(clampHowMany(2.4)).toBe(2)
    expect(clampHowMany(Number.NaN)).toBe(MIN_HOW_MANY)
  })
})
