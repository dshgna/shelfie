// @vitest-environment jsdom
// Choose a method, the first step of Fill my shelves: shipped methods work; other methods are
// Planned and greyed out.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { FillDialog } from '../FillDialog'
import { builtInMethods, IMPORT_METHODS, type WiredMethodId } from '../import-methods'

afterEach(() => setWide(false))

/** The visible method name on a phone card (with its hidden comma and Planned label). */
function nameOf(button: Element): string {
  return (button.textContent ?? '').replace(/,\s*/, ', ').trim()
}

function open(nowMethods: ReadonlySet<WiredMethodId> = builtInMethods(false)) {
  const onClose = vi.fn()
  render(
    <FillDialog
      repository={createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })}
      items={[]}
      householdId="household-example"
      today="2026-11-28"
      onClose={onClose}
      nowMethods={nowMethods}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: 'Fill my shelves' })
  const cards = [...dialog.querySelectorAll<HTMLButtonElement>('[data-method-card]')]
  return { dialog, cards, onClose }
}

describe('Choose a method', () => {
  it('asks the question in visible text; unavailable cards are Planned and aria-disabled (phone)', () => {
    setWide(false)
    const { dialog, cards } = open()
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
    expect(cards.map((card) => nameOf(card))).toEqual(
      IMPORT_METHODS.map((method) =>
        method.id === 'screenshots' || method.id === 'add'
          ? method.name
          : `${method.name}, Planned`,
      ),
    )
    expect(cards).toHaveLength(6)
    const available = cards.filter((card) =>
      ['Upload screenshots', 'Add each item'].includes(nameOf(card)),
    )
    expect(available).toHaveLength(2)
    for (const card of available) expect(card.hasAttribute('aria-disabled')).toBe(false)
    for (const card of cards.filter((card) => !available.includes(card))) {
      expect(card.getAttribute('aria-disabled')).toBe('true')
      expect(card.hasAttribute('disabled')).toBe(false) // still reachable
      expect(card.textContent).toContain('Planned')
      const description = document.getElementById(card.getAttribute('aria-describedby') ?? '')
      expect(description?.textContent).toContain('Planned, not available yet.')
    }
    expect(dialog.textContent).not.toMatch(/coming soon|claude/i)
  })

  it('on the web: available methods are buttons, Planned methods are disabled, and Scan is last', () => {
    setWide(true)
    const { dialog } = open(new Set<WiredMethodId>(['scan', 'add']))
    const group = within(dialog).getByRole('group', { name: 'Ways to fill your shelves' })
    const cards = within(group).getAllByRole('button')
    expect(cards.map((card) => card.textContent?.trim())).toEqual([
      'Paste or upload orders',
      'Upload screenshots',
      'Add each item',
      'Connect email',
      'Connect to a store',
    ])
    for (const card of cards) {
      const available = ['Upload screenshots', 'Add each item'].includes(
        card.textContent?.trim() ?? '',
      )
      expect((card as HTMLButtonElement).disabled).toBe(!available)
      if (!available) {
        const description = document.getElementById(card.getAttribute('aria-describedby') ?? '')
        expect(description?.textContent).toContain('Planned, not available yet.')
      }
    }
    const scan = dialog.querySelector('[data-phone-only]')
    expect(scan?.tagName).toBe('DIV')
    expect(scan?.querySelector('input, button')).toBeNull()
    expect(scan?.textContent).toContain('Scan receipts and barcodes')
    expect(scan?.textContent).toContain('In the Shelfie phone app.')
    expect(scan?.textContent).toContain('Planned')
    expect(group.lastElementChild).toBe(scan)
    expect(within(dialog).queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(dialog.textContent).not.toMatch(/coming soon|claude/i)
  })

  it('pressing a Planned card does nothing on the web', async () => {
    setWide(true)
    const user = userEvent.setup()
    const { cards, onClose, dialog } = open()
    for (const card of cards.filter((card) => card.disabled)) {
      await user.click(card)
    }
    expect(onClose).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('group', { name: 'Ways to fill your shelves' })).toBeTruthy()
  })

  it('a method switched on opens its screen on the web with one tap', async () => {
    setWide(true)
    const user = userEvent.setup()
    const { dialog } = open(new Set<WiredMethodId>(['paste', 'add']))
    const add = within(dialog).getByRole('button', { name: 'Add each item' })
    await user.click(add)
    expect(within(dialog).getByRole('region', { name: 'Add an item' })).toBeTruthy()
  })

  it('Close is always there', () => {
    const { dialog } = open()
    expect(within(dialog).getByRole('button', { name: 'Close Fill my shelves' })).toBeTruthy()
  })
})
