import { describe, expect, it } from 'vitest'
import {
  IMPORT_METHODS,
  builtInMethods,
  methodOverrides,
  methodsFor,
  runOrder,
  selectedSummary,
  type ImportMethod,
  type WiredMethodId,
} from '../fill/import-methods'
import { seedExamplesForE2e, shouldSeedExamples } from '../seed'
import { createMemoryItemRepository } from '../../storage/memory-repository'

describe('the import methods', () => {
  it('marks Upload screenshots as always available and enables Add each item in every build', () => {
    expect(
      IMPORT_METHODS.filter((method) => method.status === 'now').map((method) => method.id),
    ).toEqual(['screenshots'])
    for (const native of [false, true]) {
      expect(
        methodsFor(false, builtInMethods(native)).find((method) => method.id === 'add')?.status,
      ).toBe('now')
    }
  })

  it('have the design names, and never say "Coming soon"', () => {
    expect(IMPORT_METHODS.map((method) => method.name)).toEqual([
      'Scan receipts and barcodes',
      'Paste or upload orders',
      'Upload screenshots',
      'Add each item',
      'Connect email',
      'Connect to a store',
    ])
    expect(JSON.stringify(IMPORT_METHODS)).not.toMatch(/coming soon|claude/i)
  })

  it('only Scan, Paste, Upload screenshots and Add each item can be switched on (they work)', () => {
    // A 'now' status for a method without a screen does not type-check:
    // @ts-expect-error Connect email has no screen yet, so it can only be 'planned'.
    const email: ImportMethod = { ...IMPORT_METHODS[4], id: 'email', status: 'now' }
    expect(email.id).toBe('email')
    const all = methodsFor(false, new Set<WiredMethodId>(['scan', 'paste', 'add']))
    expect(all.filter((method) => method.status === 'now').map((method) => method.id)).toEqual([
      'scan',
      'paste',
      'screenshots',
      'add',
    ])
  })

  it('Scan is on in the phone app, and Planned on the web at any width', () => {
    const scanIn = (wide: boolean, native: boolean) =>
      methodsFor(wide, builtInMethods(native)).find((method) => method.id === 'scan')?.status
    expect(scanIn(false, true)).toBe('now')
    expect(scanIn(false, false)).toBe('planned')
    expect(scanIn(true, false)).toBe('planned')
    // Add each item is also on in both builds.
    expect([...builtInMethods(true)]).toEqual(['scan', 'add'])
    expect([...builtInMethods(false)]).toEqual(['add'])
  })

  it('the phone lists Scan first; the web lists it last', () => {
    expect(methodsFor(false)[0]?.id).toBe('scan')
    expect(methodsFor(true).at(-1)?.id).toBe('scan')
  })
})

describe('the e2e-only ?methods= switch', () => {
  it('works in the e2e build, for wired methods only', () => {
    expect([...methodOverrides('e2e', '?methods=paste,add')]).toEqual(['paste', 'add'])
    expect([...methodOverrides('e2e', '?methods=scan,email,add')]).toEqual(['scan', 'add'])
    expect([...methodOverrides('e2e', '')]).toEqual([])
  })

  it('is ignored in every other mode', () => {
    for (const mode of ['production', 'development', 'native', 'test']) {
      expect([...methodOverrides(mode, '?methods=paste,add')]).toEqual([])
    }
  })
})

describe('example shelves', () => {
  it('are seeded only by the e2e build, and not with ?empty', () => {
    expect(shouldSeedExamples('e2e', '')).toBe(true)
    expect(shouldSeedExamples('e2e', '?empty')).toBe(false)
    for (const mode of ['production', 'native', 'development', 'test']) {
      expect(shouldSeedExamples(mode, '')).toBe(false)
    }
  })

  it('production and native builds never put anything into an account', async () => {
    for (const mode of ['production', 'native']) {
      const repo = createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })
      await seedExamplesForE2e(repo, 'household-a', '2026-11-28', mode, '')
      expect(await repo.list('household-a')).toEqual([])
    }
  })

  it('the e2e build fills an empty account once, in that household', async () => {
    const repo = createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })
    await seedExamplesForE2e(repo, 'household-a', '2026-11-28', 'e2e', '')
    const first = await repo.list('household-a')
    expect(first.length).toBeGreaterThan(0)
    expect(first.every((item) => item.householdId === 'household-a')).toBe(true)
    await seedExamplesForE2e(repo, 'household-a', '2026-11-28', 'e2e', '')
    expect(await repo.list('household-a')).toHaveLength(first.length)
  })
})

describe('the web Choose a method', () => {
  it('says what is ticked, and that several run one after another', () => {
    expect(selectedSummary([])).toEqual({ count: 'Nothing selected yet.', rest: '' })
    expect(selectedSummary(['Paste or upload orders'])).toEqual({
      count: '1 selected:',
      rest: 'Paste or upload orders.',
    })
    expect(selectedSummary(['Paste or upload orders', 'Add each item'])).toEqual({
      count: '2 selected:',
      rest: "Paste or upload orders, Add each item. You'll do them one after another.",
    })
  })

  it('runs the ticked methods in the grid order, with Add each item last', () => {
    expect(runOrder(new Set(['add', 'store', 'paste']))).toEqual(['paste', 'store', 'add'])
    expect(runOrder(new Set(['add']))).toEqual(['add'])
    expect(runOrder(new Set())).toEqual([])
  })
})
