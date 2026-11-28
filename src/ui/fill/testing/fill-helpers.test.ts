import { afterEach, describe, expect, it, vi } from 'vitest'
import { doneGroups, doneNote, doneTitle, type SavedAddition } from '../done'
import { readScans } from '../read-scans'
import { reviewFeedbackDetails, reviewFeedbackHref } from '../review-feedback'
import { rowsFromReply } from '../review'

// Invented values only.
const ENV = {
  version: '1.2.3',
  native: true,
  platform: 'android',
  userAgent:
    'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
}

afterEach(() => vi.unstubAllGlobals())

describe('readScans (mock)', () => {
  it('returns rows in the reader reply shape and sends nothing anywhere', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const reply = await readScans([new Blob(['invented picture'])], 'receipt')
    expect(Array.isArray(reply.rows)).toBe(true)
    expect(rowsFromReply(reply, '2026-11-28').length).toBeGreaterThan(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('the Tell us draft', () => {
  const input = {
    ref: 'E-7F3K',
    method: 'Scan',
    found: 7,
    toCheck: 2,
    now: new Date(Date.UTC(2026, 10, 28, 9, 5)),
    env: ENV,
  }

  it('has only the reference, app, device, time, method and counts', () => {
    expect(reviewFeedbackDetails(input).split('\n')).toEqual([
      'Details for the Shelfie team (please keep):',
      'Ref: E-7F3K',
      'App: Shelfie 1.2.3 (native build)',
      'Device: Android, Android 15',
      'Time: 28 Nov 2026, 09:05 UTC',
      'Method: Scan',
      'Items found: 7',
      'Flagged to check: 2',
      'No item names, brands, shelves or account details are included.',
    ])
  })

  it('never includes item names, brands or shelf names, whatever the rows are', () => {
    // The draft is built from counts only, so distinctive row text can't reach it.
    const rows = rowsFromReply(
      {
        rows: [
          { name: 'Zanzibar Nightcream', brand: 'Quokkaline', cat: 'skincare', sub: 'Moonshelf' },
        ],
      },
      '2026-11-28',
    )
    const href = reviewFeedbackHref({ ...input, found: rows.length }, 'help@example.test') ?? ''
    const text = decodeURIComponent(href)
    expect(href.startsWith('mailto:help@example.test?subject=')).toBe(true)
    expect(text).toContain('Shelfie review feedback (Ref E-7F3K)')
    expect(text).toContain('What looked wrong? (optional)')
    for (const word of ['Zanzibar', 'Quokkaline', 'Moonshelf', 'skincare', 'Skincare']) {
      expect(text).not.toContain(word)
    }
  })

  it('is hidden (null) while no support address is set', () => {
    expect(reviewFeedbackHref(input, '')).toBeNull()
  })
})

describe('Done', () => {
  const saved = (over: Partial<SavedAddition>): SavedAddition => ({
    id: Math.random().toString(36),
    name: 'Invented Item',
    brand: 'Invented Brand',
    unit: 'bottle',
    category: 'skincare',
    group: 'Toner',
    count: 1,
    ...over,
  })

  it('groups what was saved by shelf, in first-seen order', () => {
    const groups = doneGroups([
      saved({ name: 'A', category: 'skincare', group: 'Toner' }),
      saved({ name: 'B', category: 'kitchen', group: 'Dishwashing' }),
      saved({ name: 'C', category: 'skincare', group: 'Toner' }),
    ])
    expect(groups.map((g) => [g.shelf, g.items.map((i) => i.name)])).toEqual([
      ['Skincare › Toner', ['A', 'C']],
      ['Kitchen › Dishwashing', ['B']],
    ])
  })

  it('says how many are on the shelves, and what was left off', () => {
    expect(doneTitle(6, false)).toBe('6 items on your shelves')
    expect(doneTitle(6, true)).toBe('6 Items on Your Shelves')
    expect(doneTitle(1, false)).toBe('1 item on your shelves')
    expect(doneNote(1, 0)).toBe('1 marked as gift or return, so I left it off.')
    expect(doneNote(1, 0, 2)).toBe(
      'From 2 orders. 1 was marked as gift or return, so I left it off.',
    )
    expect(doneNote(0, 0)).toBe('')
    expect(doneNote(0, 2)).toBe("2 couldn't be added; try those again.")
  })
})
