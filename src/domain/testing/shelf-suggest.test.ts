import { describe, expect, it } from 'vitest'
import { DEFAULT_GROUPS } from '../item'
import { MAX_SUGGESTIONS, SHELF_RULES, suggestShelves } from '../shelf-suggest'

// Invented product names, not anyone's real purchases.

describe('SHELF_RULES', () => {
  it('names only shelves that exist, at most two per rule', () => {
    for (const [, shelves] of SHELF_RULES) {
      expect(shelves.length).toBeGreaterThan(0)
      expect(shelves.length).toBeLessThanOrEqual(MAX_SUGGESTIONS)
      for (const shelf of shelves) expect(DEFAULT_GROUPS[shelf.category]).toContain(shelf.group)
    }
  })
})

describe('suggestShelves', () => {
  it.each([
    ['Calm Leaf Soothing Toner', 'Step 3 · Toner', 'Step 4 · Essence'],
    ['Rice Essence', 'Step 4 · Essence', 'Step 3 · Toner'],
    ['Gentle Gel Cleanser', 'Step 2 · Water Cleanser', 'Step 1 · Oil Cleanser'],
    ['Cleansing Balm', 'Step 1 · Oil Cleanser', 'Step 2 · Water Cleanser'],
    ['Night Cream', 'Step 6 · Moisturiser', 'Eye Cream'],
    ['Daily SPF 50', 'Step 7 · Sun Protection', 'Body Creams'],
    ['Oat Shampoo', 'Shampoo', 'Conditioner'],
    ['Lemon Washing-Up Liquid', 'Dishwashing', 'Oven & Surfaces'],
  ])('%s: %s first, then %s', (name, first, second) => {
    expect(suggestShelves(name).map((shelf) => shelf.group)).toEqual([first, second])
  })

  it('checks the more exact rules first', () => {
    expect(suggestShelves('Fabric Conditioner')[0]).toEqual({
      category: 'laundry',
      group: 'Stain & Fabric Care',
    })
    expect(suggestShelves('Toilet Roll')[0]).toEqual({
      category: 'bathroom',
      group: 'Toilet Paper',
    })
    expect(suggestShelves('Toilet Cleaner')[0]).toEqual({ category: 'bathroom', group: 'Cleaning' })
    expect(suggestShelves('Lavender Hand Soap')[0]).toEqual({
      category: 'hair',
      group: 'Hand Soap',
    })
    expect(suggestShelves('Bar Soap')[0]).toEqual({ category: 'hair', group: 'Body Soap' })
  })

  it('gives one shelf when there is no likely other one', () => {
    expect(suggestShelves('Mint Toothpaste')).toEqual([
      { category: 'dental', group: 'Dental Care' },
    ])
  })

  it('ignores case and spaces around the name', () => {
    expect(suggestShelves('  SHAMPOO  ')[0]).toEqual({ category: 'hair', group: 'Shampoo' })
  })

  it('suggests nothing for an empty name or one it does not know', () => {
    expect(suggestShelves('')).toEqual([])
    expect(suggestShelves('   ')).toEqual([])
    expect(suggestShelves('Candle')).toEqual([])
  })

  it('returns copies, so changing one never changes the rules', () => {
    const [first] = suggestShelves('Oat Shampoo')
    if (first) first.group = 'Changed'
    expect(suggestShelves('Oat Shampoo')[0]?.group).toBe('Shampoo')
  })
})
