// @vitest-environment jsdom
// Choose a method, the first step of Fill my shelves: one card per method, every one Planned and
// greyed out until its feature ships.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { FillDialog } from '../FillDialog'
import { IMPORT_METHODS, type WiredMethodId } from '../import-methods'

afterEach(() => setWide(false))

/** The accessible name: the button's own text (the name, a hidden comma and Planned). */
function nameOf(button: Element): string {
  return (button.textContent ?? '').replace(/,\s*/, ', ').trim()
}

function open(nowMethods: ReadonlySet<WiredMethodId> = new Set()) {
  const onClose = vi.fn()
  const onAddEach = vi.fn()
  render(
    <FillDialog
      repository={createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })}
      items={[]}
      householdId="household-example"
      today="2026-11-28"
      onClose={onClose}
      onAddEach={onAddEach}
      nowMethods={nowMethods}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: 'Fill my shelves' })
  // The method cards: the only buttons with a description (Close has none).
  const cards = [...dialog.querySelectorAll<HTMLButtonElement>('button[aria-describedby]')]
  return { dialog, cards, onClose, onAddEach }
}

describe('Choose a method', () => {
  it('asks the question in visible text; every card but Upload screenshots is Planned and aria-disabled (phone)', () => {
    setWide(false)
    const { dialog, cards } = open()
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
    expect(cards.map((card) => nameOf(card))).toEqual(
      IMPORT_METHODS.map((method) =>
        method.id === 'screenshots' ? method.name : `${method.name}, Planned`,
      ),
    )
    expect(cards).toHaveLength(6)
    const shots = cards.find((card) => nameOf(card) === 'Upload screenshots')
    expect(shots?.hasAttribute('aria-disabled')).toBe(false)
    for (const card of cards.filter((card) => card !== shots)) {
      expect(card.getAttribute('aria-disabled')).toBe('true')
      expect(card.hasAttribute('disabled')).toBe(false) // still reachable
      expect(card.textContent).toContain('Planned')
      const description = document.getElementById(card.getAttribute('aria-describedby') ?? '')
      expect(description?.textContent).toContain('Planned, not available yet.')
    }
    expect(dialog.textContent).not.toMatch(/coming soon|claude/i)
  })

  it('on the web: tick boxes, Planned ones disabled, and Scan a dashed card (not a tick box), last', () => {
    setWide(true)
    const { dialog } = open(new Set<WiredMethodId>(['scan']))
    expect(within(dialog).getByText('Select all that apply.')).toBeTruthy()
    const group = within(dialog).getByRole('group', { name: 'Ways to fill your shelves' })
    const boxes = within(group).getAllByRole('checkbox')
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toEqual([
      'Paste or upload orders, Planned',
      'Upload screenshots',
      'Add each item, Planned',
      'Connect email, Planned',
      'Connect to a store, Planned',
    ])
    for (const box of boxes) {
      const shots = box.getAttribute('aria-label') === 'Upload screenshots'
      expect((box as HTMLInputElement).disabled).toBe(!shots)
    }
    const scan = dialog.querySelector('[data-phone-only]')
    expect(scan?.tagName).toBe('DIV')
    expect(scan?.querySelector('input, button')).toBeNull()
    expect(scan?.textContent).toContain('Scan receipts and barcodes')
    expect(scan?.textContent).toContain('In the Shelfie phone app.')
    expect(scan?.textContent).toContain('Planned')
    expect(group.lastElementChild).toBe(scan)
    expect(within(dialog).getByText('Nothing selected yet.')).toBeTruthy()
    expect(
      (within(dialog).getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(dialog.textContent).not.toMatch(/coming soon|claude/i)
  })

  it('pressing a Planned card does nothing (phone)', async () => {
    setWide(false)
    const user = userEvent.setup()
    const { cards, onAddEach, onClose, dialog } = open()
    for (const card of cards.filter((card) => card.getAttribute('aria-disabled') === 'true')) {
      await user.click(card)
    }
    expect(onAddEach).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
  })

  it('a method switched on is pressable on the phone: Add each item calls its handler, Paste opens Orders', async () => {
    setWide(false)
    const user = userEvent.setup()
    const { onAddEach, dialog } = open(new Set<WiredMethodId>(['paste', 'add']))
    const add = within(dialog).getByRole('button', { name: 'Add each item' })
    expect(add.hasAttribute('aria-disabled')).toBe(false)
    await user.click(add)
    expect(onAddEach).toHaveBeenCalledTimes(1)
    await user.click(within(dialog).getByRole('button', { name: 'Paste or upload orders' }))
    expect(within(dialog).getByLabelText('Order text')).toBeTruthy()
  })

  it('Close is always there', () => {
    const { dialog } = open()
    expect(within(dialog).getByRole('button', { name: 'Close Fill my shelves' })).toBeTruthy()
  })
})
