import { describe, expect, it } from 'vitest'
import { SEED_HOUSEHOLD_ID, seedItems } from '../seed'
import { routineSummary } from '../Shelves'
import { UP_NEXT_COUNT, upNext } from '../UpNext'
import { needsExpiry, needsRestock } from '../../domain/status'
import { statusLabel } from '../status-label'
import type { Item } from '../../domain/item'

const TODAY = '2026-11-28'
const items = seedItems(TODAY, SEED_HOUSEHOLD_ID).map(
  (item) => ({ ...item, updatedAt: '2026-11-28T09:00:00.000Z' }) as Item,
)

describe('the routine line (web)', () => {
  it('names the one missing step, or counts several', () => {
    expect(routineSummary(6, 7, ['Step 4 · Essence'])).toBe(
      '6 of 7 steps stocked. Step 4, Essence, is missing.',
    )
    expect(routineSummary(2, 7, ['Step 3 · Toner', 'Step 4 · Essence'])).toBe(
      '2 of 7 steps stocked. 2 steps are missing.',
    )
    expect(routineSummary(7, 7, [])).toBe('All 7 steps stocked. Glow mode on!')
  })
})

describe('Up Next', () => {
  it('lists at most three items that need attention, the most urgent first', () => {
    const next = upNext(items, TODAY)
    expect(next.length).toBeLessThanOrEqual(UP_NEXT_COUNT)
    expect(next.length).toBeGreaterThan(0)
    for (const item of next) {
      expect(needsRestock(item, TODAY) || needsExpiry(item, TODAY)).toBe(true)
    }
    const tones = next.map((item) => statusLabel(item, TODAY).tone)
    // No urgent (bad) item comes after a less urgent one.
    const firstCalmer = tones.findIndex((tone) => tone !== 'bad')
    expect(firstCalmer === -1 || tones.slice(firstCalmer).every((tone) => tone !== 'bad')).toBe(
      true,
    )
  })

  it('is empty when nothing needs attention', () => {
    expect(upNext([], TODAY)).toEqual([])
  })
})
