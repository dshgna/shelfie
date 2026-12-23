// @vitest-environment jsdom
// Fill my shelves on the web (8 Dec 2026): ticking methods on Choose a method, running them in
// order into one Review, Add each item last from Done, the Paste, Add each item and Planned
// screens, and the method row. Invented items and file names only; no network or storage.

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { ADD_LINE, ADD_TITLE, NAME_NEEDED } from '../AddItemsScreen'
import { FillDialog } from '../FillDialog'
import type { WiredMethodId } from '../import-methods'
import { PASTE_LINE, PASTE_PRIVACY, PASTE_TITLE } from '../PasteScreen'

afterEach(() => setWide(false))

function open(now: readonly WiredMethodId[] = ['paste', 'add'], wide = true) {
  setWide(wide)
  const repository = createMemoryItemRepository({ now: () => '2026-12-08T09:00:00.000Z' })
  render(
    <FillDialog
      repository={repository}
      items={[]}
      householdId="household-example"
      today="2026-12-08"
      onClose={() => {}}
      nowMethods={new Set(now)}
      scanner={null}
    />,
  )
  const dialog = screen.getByRole('dialog', { name: 'Fill my shelves' })
  return { dialog, repository, user: userEvent.setup() }
}

/** The form's "+ Add item" (the method row has an "Add item" tile too). */
const addButton = (dialog: HTMLElement) =>
  within(within(dialog).getByRole('region', { name: 'Add an item' })).getByRole('button', {
    name: 'Add item',
  })

const box = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole('checkbox', { name }) as HTMLInputElement

async function addItem(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  name: string,
) {
  await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), name)
  await user.click(addButton(dialog))
}

describe('Choose a method on the web', () => {
  it('uses the method-row accent tint for the current-step circle', async () => {
    const { dialog } = open()
    const currentStep = within(dialog)
      .getByRole('list', { name: 'Steps' })
      .querySelector('li[aria-current="step"] span')
    expect(currentStep?.className).toContain('bg-accent/12')
    expect(currentStep?.className).not.toContain('bg-cream')
  })

  it('uses the same current-step tint on the phone', async () => {
    const { dialog } = open(['add'], false)
    const currentStep = within(dialog)
      .getByRole('list', { name: 'Steps' })
      .querySelector('li[aria-current="step"] span')
    expect(currentStep?.className).toContain('bg-accent/12')
    expect(currentStep?.className).not.toContain('bg-cream')
  })

  it('ticks only methods that are on, says what is ticked, and enables Continue', async () => {
    const { dialog, user } = open()
    const continueButton = within(dialog).getByRole('button', { name: 'Continue' })
    expect((continueButton as HTMLButtonElement).disabled).toBe(true)
    expect(box(dialog, 'Connect email, Planned').disabled).toBe(true)

    await user.click(box(dialog, 'Paste or upload orders'))
    expect(within(dialog).getByText('1 selected:')).toBeTruthy()
    expect(within(dialog).getByText(/^\s*Paste or upload orders\.$/)).toBeTruthy()
    await user.click(box(dialog, 'Add each item'))
    expect(within(dialog).getByText('2 selected:')).toBeTruthy()
    expect(
      within(dialog).getByText(
        /Paste or upload orders, Add each item\. You'll do them one after another\./,
      ),
    ).toBeTruthy()
    expect((continueButton as HTMLButtonElement).disabled).toBe(false)

    await user.click(box(dialog, 'Paste or upload orders'))
    await user.click(box(dialog, 'Add each item'))
    expect(within(dialog).getByText('Nothing selected yet.')).toBeTruthy()
    expect((continueButton as HTMLButtonElement).disabled).toBe(true)
  })

  it('with only Add each item ticked, Continue opens its screen', async () => {
    const { dialog, user } = open()
    await user.click(box(dialog, 'Add each item'))
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    expect(within(dialog).getByRole('heading', { name: ADD_TITLE })).toBe(document.activeElement)
    expect(within(dialog).getByText(ADD_LINE)).toBeTruthy()
  })
})

describe('running the ticked methods', () => {
  it('Paste, then Review and Done, then "Next: Add each item" and its own Review', async () => {
    const { dialog, user, repository } = open()
    await user.click(box(dialog, 'Add each item'))
    await user.click(box(dialog, 'Paste or upload orders'))
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))

    // Paste first (Add each item always runs last), its title in the bubble as the heading.
    const heading = within(dialog).getByRole('heading', { name: PASTE_TITLE })
    expect(heading).toBe(document.activeElement)
    expect(within(dialog).getByText(PASTE_LINE)).toBeTruthy()
    expect(within(dialog).getByText(PASTE_PRIVACY)).toBeTruthy()
    const nav = within(dialog).getByRole('navigation', { name: 'Import method' })
    expect(within(nav).getByRole('button', { name: 'Paste' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(nav).queryByRole('button', { name: /Scan/ })).toBeNull()

    const read = within(dialog).getByRole('button', { name: 'Read my orders' })
    expect((read as HTMLButtonElement).disabled).toBe(true)
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Paste or upload your orders' }),
      'Invented order text',
    )
    await user.click(read)
    expect(await within(dialog).findByRole('heading', { name: 'Review 5 Items' })).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Add 4 to my shelves' }))
    await within(dialog).findByRole('heading', { name: '4 Items on Your Shelves' })
    expect((await repository.list('household-example')).length).toBe(4)

    await user.click(within(dialog).getByRole('button', { name: 'Next: Add each item' }))
    expect(within(dialog).getByRole('heading', { name: ADD_TITLE })).toBe(document.activeElement)
    await addItem(user, dialog, 'Mint Toothpaste')
    await user.click(within(dialog).getByRole('button', { name: 'Review 1 item' }))
    expect(await within(dialog).findByRole('heading', { name: 'Review 1 Item' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add 1 to my shelves' }))
    await within(dialog).findByRole('heading', { name: '1 Item on Your Shelves' })
    // Nothing left to do: no Next.
    expect(within(dialog).queryByRole('button', { name: /^Next:/ })).toBeNull()
    expect((await repository.list('household-example')).map((item) => item.name)).toContain(
      'Mint Toothpaste',
    )
  })
})

describe('Paste or upload orders', () => {
  it('lists chosen PDFs (up to ten), lets each be removed, and reads with PDFs alone', async () => {
    const { dialog, user } = open()
    await user.click(box(dialog, 'Paste or upload orders'))
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    const input = dialog.querySelector<HTMLInputElement>('input[type=file]')
    expect(input?.accept).toBe('application/pdf')
    const pdf = (name: string) => new File(['%PDF-1.4 invented'], name, { type: 'application/pdf' })
    if (!input) throw new Error('no file input')
    await user.upload(input, [pdf('Invented order 1.pdf'), pdf('Invented order 2.pdf')])

    const list = within(dialog).getByRole('list', { name: 'PDFs to read' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('Invented order 1.pdf')).toBeTruthy()
    expect(within(list).getAllByText(/^PDF · \d+ KB$/)).toHaveLength(2)
    expect(
      (within(dialog).getByRole('button', { name: 'Read my orders' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false)

    await user.click(within(list).getByRole('button', { name: 'Remove Invented order 1.pdf' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)

    await user.upload(
      input,
      Array.from({ length: 11 }, (_, index) => pdf(`Invented extra ${index + 1}.pdf`)),
    )
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
    expect(within(dialog).getByText('Up to 10 PDFs, so I kept the first ten.')).toBeTruthy()
  })
})

describe('Add each item', () => {
  async function openAdd() {
    const view = open(['add'])
    await view.user.click(box(view.dialog, 'Add each item'))
    await view.user.click(within(view.dialog).getByRole('button', { name: 'Continue' }))
    return view
  }

  it('suggests a shelf from the name, with the likeliest other one and Other shelf', async () => {
    const { dialog, user } = await openAdd()
    expect(within(dialog).getByText("Type a name and I'll suggest a shelf.")).toBeTruthy()
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Name' }),
      'Calm Leaf Soothing Toner',
    )
    const shelves = within(dialog).getByRole('radiogroup', { name: 'Shelf' })
    const radios = within(shelves).getAllByRole('radio') as HTMLInputElement[]
    expect(radios.map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Skincare › Toner',
      'Skincare › Essence',
    ])
    expect(radios[0]?.checked).toBe(true)

    await user.click(within(shelves).getByRole('button', { name: 'Other shelf' }))
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    expect(within(dialog).getByRole('textbox', { name: 'Other shelf' })).toBe(
      document.activeElement,
    )
  })

  it('needs a name, lists what was added with a ×, and counts it on Review', async () => {
    const { dialog, user } = await openAdd()
    const review = () =>
      within(dialog).getByRole('button', { name: /^Review \d+ items?$/ }) as HTMLButtonElement
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeTruthy()
    const quantity = within(dialog).getByRole('textbox', { name: 'Quantity' })
    expect(quantity).toBeTruthy()
    expect(
      (within(dialog).getByRole('button', { name: /^One fewer/ }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(review().disabled).toBe(false)

    await user.click(review())
    expect(within(dialog).getByText('Add at least one item to review.')).toBeTruthy()
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBe(document.activeElement)
    await user.click(addButton(dialog))
    expect(within(dialog).getByText(NAME_NEEDED)).toBeTruthy()

    await user.type(within(dialog).getByRole('textbox', { name: 'Brand' }), 'Fernleaf')
    await user.type(within(dialog).getByRole('textbox', { name: 'Size' }), '200 ml')
    await user.click(within(dialog).getByRole('button', { name: /^One more/ }))
    await addItem(user, dialog, 'Rice Toner')
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBe(document.activeElement)
    await addItem(user, dialog, 'Candle')

    expect(within(dialog).getByRole('heading', { name: 'Added so Far (2)' })).toBeTruthy()
    expect(within(dialog).getByText('Fernleaf · 200 ml · ×2 · Skincare › Toner')).toBeTruthy()
    // No shelf suggested: the fallback shelf, flagged for Review.
    expect(within(dialog).getByText('×1 · Household Cleaning › Other')).toBeTruthy()
    expect(review().textContent).toBe('Review 2 items')

    await user.click(within(dialog).getByRole('button', { name: 'Remove Candle' }))
    expect(within(dialog).getByRole('heading', { name: 'Added so Far (1)' })).toBeTruthy()
    await user.click(review())
    expect(await within(dialog).findByRole('heading', { name: 'Review 1 Item' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Edit details of Rice Toner' }))
    const editor = within(dialog).getByRole('group', { name: 'Details of Rice Toner' })
    expect(within(editor).getByLabelText('Name')).toBeTruthy()
    expect(within(editor).getByLabelText('Quantity')).toBeTruthy()
  })
})

describe('the method row', () => {
  it('opens a Planned method screen, where nothing can be pressed and the action says Planned', async () => {
    const { dialog, user } = open()
    await user.click(box(dialog, 'Paste or upload orders'))
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    // Each screen has its own method row, so find it again after every switch.
    const nav = () => within(dialog).getByRole('navigation', { name: 'Import method' })

    for (const [tile, title, action] of [
      ['Email, Planned', 'Connect email.', 'Read 12 order emails'],
      ['Store, Planned', 'Connect to a store.', 'Read 8 orders'],
    ] as const) {
      await user.click(within(nav()).getByRole('button', { name: tile }))
      expect(within(dialog).getByRole('heading', { name: title })).toBe(document.activeElement)
      const main = within(dialog).getByRole('button', { name: action }) as HTMLButtonElement
      expect(main.disabled).toBe(true)
      expect(main.parentElement?.textContent).toContain('Planned')
    }
    for (const connect of within(dialog).queryAllByRole('button', { name: /^Connect / })) {
      expect((connect as HTMLButtonElement).disabled).toBe(true)
    }

    await user.click(within(nav()).getByRole('button', { name: 'Paste' }))
    expect(within(dialog).getByRole('heading', { name: PASTE_TITLE })).toBeTruthy()
  })
})
