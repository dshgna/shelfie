// @vitest-environment jsdom
// First run: empty shelves open Fill my shelves once, as soon as the items have loaded.

import { act, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryItemRepository } from '../../storage/memory-repository'
import { AppShell } from '../AppShell'
import { renderWithAuth, setWide } from '../auth/testing/helpers'
import { firstRunOpens, useFirstRunFill } from '../first-run'
import { SEED_HOUSEHOLD_ID, seedItems } from '../seed'

const TODAY = '2026-11-28'

afterEach(() => setWide(false))

describe('firstRunOpens', () => {
  it('waits while loading, then opens only on empty shelves', () => {
    expect(firstRunOpens(false, 0)).toBeNull()
    expect(firstRunOpens(true, 0)).toBe(true)
    expect(firstRunOpens(true, 3)).toBe(false)
  })
})

describe('useFirstRunFill', () => {
  it('stays closed while loading', () => {
    const { result } = renderHook(() => useFirstRunFill(false, 0))
    expect(result.current[0]).toBe(false)
  })

  it('opens on the first render after loading empty shelves', () => {
    const { result } = renderHook(() => useFirstRunFill(true, 0))
    expect(result.current[0]).toBe(true)
  })

  it('does not open on shelves with items', () => {
    const { result } = renderHook(() => useFirstRunFill(true, 2))
    expect(result.current[0]).toBe(false)
  })

  it('once closed, does not reopen in the same session', () => {
    const { result, rerender } = renderHook(({ count }) => useFirstRunFill(true, count), {
      initialProps: { count: 0 },
    })
    act(() => result.current[1](false))
    rerender({ count: 0 })
    expect(result.current[0]).toBe(false)
  })

  it('does not reopen when items are added and later removed', () => {
    const { result, rerender } = renderHook(({ count }) => useFirstRunFill(true, count), {
      initialProps: { count: 3 },
    })
    rerender({ count: 0 })
    expect(result.current[0]).toBe(false)
  })

  it('decides when loading finishes, not before', () => {
    const { result, rerender } = renderHook(({ loaded, count }) => useFirstRunFill(loaded, count), {
      initialProps: { loaded: false, count: 0 },
    })
    expect(result.current[0]).toBe(false)
    rerender({ loaded: true, count: 0 })
    expect(result.current[0]).toBe(true)
  })
})

describe('AppShell on start', () => {
  const repository = (withItems: boolean) => {
    const repo = createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })
    if (withItems) for (const item of seedItems(TODAY)) void repo.put(item)
    return repo
  }

  it('empty shelves: Loading first, then Fill my shelves, with no shelves behind it', async () => {
    renderWithAuth(<AppShell repository={repository(false)} householdId={SEED_HOUSEHOLD_ID} />)
    expect(screen.getByRole('status').textContent).toBe('Loading')
    expect(await screen.findByRole('dialog', { name: 'Fill my shelves' })).toBeTruthy()
    expect(screen.getByText('How do you want to fill your shelves?')).toBeTruthy()
  })

  it('shows the web welcome on empty shelves, disables search accessibly, and opens Fill my shelves', async () => {
    setWide(true)
    const { user } = renderWithAuth(
      <AppShell repository={repository(false)} householdId={SEED_HOUSEHOLD_ID} />,
    )
    const firstRun = await screen.findByRole('dialog', { name: 'Fill my shelves' })
    await user.click(within(firstRun).getByRole('button', { name: 'Close Fill my shelves' }))

    const welcome = screen.getByRole('region', { name: 'Your shelves are empty' })
    expect(within(welcome).getByRole('heading', { level: 2 })).toBeTruthy()
    expect(
      within(welcome).getByText(
        'Add your first items to get started. It only takes a couple of minutes.',
      ),
    ).toBeTruthy()
    expect(screen.getByText(/A blank shelf!/)).toBeTruthy()

    const search = screen.getByRole('searchbox', { name: 'Search' })
    expect(search.hasAttribute('disabled')).toBe(true)
    expect(search.getAttribute('aria-disabled')).toBe('true')
    const hintId = search.getAttribute('aria-describedby')
    expect(hintId).toBeTruthy()
    expect(document.getElementById(hintId ?? '')?.textContent).toBe('Add an item to enable search.')

    await user.click(within(welcome).getByRole('button', { name: 'Fill my shelves' }))
    expect(await screen.findByRole('dialog', { name: 'Fill my shelves' })).toBeTruthy()
  })

  it('returns to the normal status card and enables search when the first item is added', async () => {
    setWide(true)
    const repo = repository(false)
    const { user } = renderWithAuth(<AppShell repository={repo} householdId={SEED_HOUSEHOLD_ID} />)
    const firstRun = await screen.findByRole('dialog', { name: 'Fill my shelves' })
    await user.click(within(firstRun).getByRole('button', { name: 'Close Fill my shelves' }))
    await screen.findByRole('region', { name: 'Your shelves are empty' })

    const item = seedItems(TODAY)[0]
    expect(item).toBeDefined()
    if (!item) throw new Error('Expected an invented seed item for this test.')
    await act(async () => {
      await repo.put(item)
    })

    expect(await screen.findByRole('region', { name: 'Summary' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Your shelves are empty' })).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'Search' }).hasAttribute('disabled')).toBe(false)
  })

  it('shelves with items: the shelves, no Fill my shelves', async () => {
    renderWithAuth(<AppShell repository={repository(true)} householdId={SEED_HOUSEHOLD_ID} />)
    expect(await screen.findByRole('region', { name: 'Summary' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Fill my shelves' })).toBeNull()
  })
})
