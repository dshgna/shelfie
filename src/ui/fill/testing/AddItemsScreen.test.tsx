// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AddedItem } from '../add-items'
import {
  ADD_FAILED,
  BRAND_MISSING_WARNING,
  BOUGHT_IN_FUTURE,
  LINK_PRIVACY,
  NAME_NEEDED,
  NAME_TOO_LONG,
  PRODUCT_LINK_DUPLICATE,
  PRODUCT_LINK_ASK_TEXT,
  PRODUCT_LINK_INVALID,
  PRODUCT_LINK_LIST,
  PRODUCT_LINK_OFFLINE,
  PRODUCT_LINK_SIGN_IN,
  PRODUCT_LINK_UNREADABLE,
  REVIEW_NEEDS_ITEMS,
  SHELF_NEEDED,
  SIZE_MISSING_WARNING,
  SIZE_UNREADABLE,
} from '../AddItemsScreen'
import { AddItemsScreen } from '../AddItemsScreen'
import { IMPORT_METHODS, methodsFor } from '../import-methods'
import type { ProductLinkReader, ProductLinkResult } from '../../../lib/product-link/reader'

const TODAY = '2026-12-23'
const DETAILS = {
  name: 'Calm Leaf Toner',
  brand: 'Meadowbrook',
  size: '200 ml',
  shop: 'Green Grove',
}

function Harness({
  items = [],
  onItems = vi.fn(),
  onReview = vi.fn(),
  reader = { read: vi.fn(async () => ({ status: 'found' as const, details: DETAILS })) },
  web = true,
}: {
  items?: readonly AddedItem[]
  onItems?: (items: AddedItem[]) => void
  onReview?: (items: AddedItem[]) => void
  reader?: ProductLinkReader
  web?: boolean
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [currentItems, setCurrentItems] = useState(items)
  const saveItems = (next: AddedItem[]) => {
    setCurrentItems(next)
    onItems(next)
  }
  return (
    <AddItemsScreen
      methods={methodsFor(web, new Set(['add']), IMPORT_METHODS)}
      web={web}
      headingRef={headingRef}
      today={TODAY}
      items={currentItems}
      onItems={saveItems}
      onReview={onReview}
      onChoose={() => {}}
      reader={reader}
    />
  )
}

function renderScreen(props: Parameters<typeof Harness>[0] = {}) {
  const user = userEvent.setup()
  render(<Harness {...props} />)
  return { user, form: screen.getByRole('region', { name: 'Add an item' }) }
}

const input = (form: HTMLElement, label: string) =>
  within(form).getByLabelText(label) as HTMLInputElement
const clickReview = () => screen.getByRole('button', { name: /^Review \d+ items?$/ })
const typeLink = async (user: ReturnType<typeof userEvent.setup>, form: HTMLElement) => {
  await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
  await user.click(within(form).getByRole('button', { name: 'Read link' }))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Add each item link reading', () => {
  it('automatically stages a complete link read and keeps its shop URL', async () => {
    const onItems = vi.fn()
    const { user, form } = renderScreen({ onItems })
    await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
    await user.click(within(form).getByRole('button', { name: 'Read link' }))
    expect(onItems).toHaveBeenCalledWith([
      expect.objectContaining({
        name: DETAILS.name,
        brand: DETAILS.brand,
        size: DETAILS.size,
        link: 'https://shop.example/product/1',
      }),
    ])
    expect(screen.getByRole('heading', { name: 'Added so Far (1)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review 1 item' })).toBeTruthy()
    expect(within(form).queryByRole('button', { name: 'Add item' })).toBeNull()
  })

  it('strips tracking parameters, keeps the cleaned shop link, and shows phone privacy copy', async () => {
    const read = vi.fn(async () => ({ status: 'found' as const, details: DETAILS }))
    const onItems = vi.fn()
    const { user, form } = renderScreen({
      web: false,
      reader: { read },
      onItems,
    })

    expect(within(form).getByText(LINK_PRIVACY)).toBeTruthy()
    expect(input(form, 'Bought').value).toBe(TODAY)
    await user.type(
      input(form, 'Product link (optional)'),
      'https://shop.example/product/1?variant=blue&utm_source=mail&gclid=tracking',
    )
    await user.click(within(form).getByRole('button', { name: 'Read link' }))

    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('https://shop.example/product/1?variant=blue')
    expect(onItems).toHaveBeenCalledWith([
      expect.objectContaining({
        name: DETAILS.name,
        brand: DETAILS.brand,
        size: DETAILS.size,
        link: 'https://shop.example/product/1?variant=blue',
        boughtAt: TODAY,
      }),
    ])
    const saved = vi.mocked(onItems).mock.calls[0]?.[0]?.[0]
    expect(saved?.link).toBe('https://shop.example/product/1?variant=blue')
  })

  it('fills only empty fields and asks AI only after a separate button press', async () => {
    const read = vi.fn(async () => ({
      status: 'needs-ai' as const,
      pageText: 'Invented public page text',
    }))
    const ask = vi.fn(async () => ({ status: 'found' as const, details: DETAILS }))
    const onItems = vi.fn()
    const { user, form } = renderScreen({ reader: { read, ask }, onItems })
    await user.type(input(form, 'Name'), 'Typed name')
    await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
    await user.click(within(form).getByRole('button', { name: 'Read link' }))

    expect(ask).not.toHaveBeenCalled()
    expect(input(form, 'Name').value).toBe('Typed name')
    expect(within(form).getByText(PRODUCT_LINK_ASK_TEXT)).toBeTruthy()
    await user.click(within(form).getByRole('button', { name: 'Ask Shelfie to read this page' }))
    expect(ask).toHaveBeenCalledWith('Invented public page text')
    expect(onItems).toHaveBeenCalledWith([
      expect.objectContaining({
        name: 'Typed name',
        brand: DETAILS.brand,
        size: DETAILS.size,
        link: 'https://shop.example/product/1',
      }),
    ])
  })

  it('requires a full HTTPS URL and associates the message with the field', async () => {
    const read = vi.fn(async () => ({ status: 'found' as const, details: DETAILS }))
    const { user, form } = renderScreen({ reader: { read } })
    const link = input(form, 'Product link (optional)')
    await user.type(link, 'not a web address')
    expect(within(form).queryByText(PRODUCT_LINK_INVALID)).toBeNull()
    await user.click(within(form).getByRole('button', { name: 'Read link' }))

    expect(within(form).getByText(PRODUCT_LINK_INVALID)).toBeTruthy()
    expect(link.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(link.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      PRODUCT_LINK_INVALID,
    )
    expect(link).toBe(document.activeElement)
    expect(read).not.toHaveBeenCalled()
    await user.clear(link)
    await user.type(link, 'https://shop.example/product/1')
    expect(within(form).queryByText(PRODUCT_LINK_INVALID)).toBeNull()
  })

  it.each([
    ['unreadable', PRODUCT_LINK_UNREADABLE],
    ['list', PRODUCT_LINK_LIST],
    ['sign-in', PRODUCT_LINK_SIGN_IN],
    ['offline', PRODUCT_LINK_OFFLINE],
  ] as const)('shows the %s reader message', async (status, message) => {
    const result: ProductLinkResult = { status }
    const { user, form } = renderScreen({
      reader: { read: vi.fn(async () => result) },
    })
    await typeLink(user, form)
    const link = input(form, 'Product link (optional)')
    expect(within(form).getByText(message)).toBeTruthy()
    expect(link.getAttribute('aria-invalid')).toBe('true')
    expect(link.getAttribute('aria-describedby')).toBeTruthy()
    expect(link).toBe(document.activeElement)
  })

  it('shows a partial-read warning in amber and links it to Size without marking an error', async () => {
    const reader: ProductLinkReader = {
      read: vi.fn(async () => ({
        status: 'partial' as const,
        details: { ...DETAILS, size: '' },
      })),
    }
    const { user, form } = renderScreen({ reader })
    await typeLink(user, form)
    const size = input(form, 'Size')
    const warning = within(form).getByText(SIZE_MISSING_WARNING)

    expect(warning.classList.contains('text-warn')).toBe(true)
    expect(size.getAttribute('aria-invalid')).not.toBe('true')
    expect(document.getElementById(size.getAttribute('aria-describedby') ?? '')).toBe(warning)
    expect(within(form).queryByText('Filled in from Green Grove')).toBeNull()
    await user.type(size, '200 ml')
    expect(within(form).queryByText(SIZE_MISSING_WARNING)).toBeNull()
  })

  it('does not fill a link result already in Added so far', async () => {
    const items: AddedItem[] = [
      {
        key: 'added-0',
        name: DETAILS.name,
        brand: DETAILS.brand,
        size: DETAILS.size,
        count: 1,
        boughtAt: TODAY,
        shelf: { category: 'skincare', group: 'Step 3 · Toner' },
        sure: true,
      },
    ]
    const { user, form } = renderScreen({ items })
    await typeLink(user, form)
    expect(within(form).getByText(PRODUCT_LINK_DUPLICATE)).toBeTruthy()
    expect(input(form, 'Product link (optional)').getAttribute('aria-invalid')).toBe('true')
    expect(input(form, 'Name').value).toBe('')
  })
})

describe('Add each item inline validation', () => {
  it.each([true, false])('records pieces per pack on %s layout', async (web) => {
    const onReview = vi.fn()
    const { user, form } = renderScreen({ web, onReview })
    expect(
      within(form).getByText('2 packs of 9 = 18 rolls. Leave Pack of empty for single items.'),
    ).toBeTruthy()
    await user.type(input(form, 'Name'), 'Dishwasher Tablets')
    await user.type(input(form, 'Pack of'), '30')
    await user.click(clickReview())
    expect(onReview).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'Dishwasher Tablets', count: 1, packSize: 30 }),
    ])
  })

  it('requires a name on Review and clears the error as soon as it is fixed', async () => {
    const { user, form } = renderScreen()
    const name = input(form, 'Name')
    expect(within(form).queryByText(NAME_NEEDED)).toBeNull()
    await user.type(input(form, 'Brand'), 'Meadowbrook')
    await user.click(clickReview())
    expect(within(form).getByText(NAME_NEEDED)).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name.getAttribute('aria-describedby')).toBeTruthy()
    expect(name).toBe(document.activeElement)
    await user.type(name, 'Rice Toner')
    expect(within(form).queryByText(NAME_NEEDED)).toBeNull()
  })

  it('rejects names over 150 characters', async () => {
    const { user, form } = renderScreen()
    const name = input(form, 'Name')
    await user.type(name, 'a'.repeat(151))
    await user.click(clickReview())
    expect(within(form).getByText(NAME_TOO_LONG)).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name).toBe(document.activeElement)
  })

  it('rejects a size that cannot be parsed and associates its message with Size', async () => {
    const { user, form } = renderScreen()
    await user.type(input(form, 'Name'), 'Rice Toner')
    const size = input(form, 'Size')
    await user.type(size, 'big bottle')
    await user.click(clickReview())
    expect(within(form).getByText(SIZE_UNREADABLE)).toBeTruthy()
    expect(size.getAttribute('aria-invalid')).toBe('true')
    expect(size.getAttribute('aria-describedby')).toBeTruthy()
    expect(size).toBe(document.activeElement)
  })

  it('rejects a future Bought date on the phone', async () => {
    const { user, form } = renderScreen({ web: false })
    await user.type(input(form, 'Name'), 'Rice Toner')
    const bought = input(form, 'Bought')
    fireEvent.change(bought, { target: { value: '2026-12-24' } })
    await user.click(clickReview())
    expect(within(form).getByText(BOUGHT_IN_FUTURE)).toBeTruthy()
    expect(bought.getAttribute('aria-invalid')).toBe('true')
    expect(bought.getAttribute('aria-describedby')).toBeTruthy()
    expect(bought).toBe(document.activeElement)
  })

  it('requires a choice or a new shelf after opening the shelf editor', async () => {
    const { user, form } = renderScreen()
    await user.type(input(form, 'Name'), 'Odd Widget')
    await user.click(within(form).getByRole('button', { name: 'Edit shelf' }))
    const other = input(form, 'Other shelf')
    await user.click(clickReview())
    expect(within(form).getByText(SHELF_NEEDED)).toBeTruthy()
    expect(other.getAttribute('aria-invalid')).toBe('true')
    expect(other.getAttribute('aria-describedby')).toBeTruthy()
    expect(other).toBe(document.activeElement)
    await user.type(other, 'Shaving')
    expect(within(form).queryByText(SHELF_NEEDED)).toBeNull()
  })

  it('allows pressing Review with no items and points back to Name', async () => {
    const { user, form } = renderScreen()
    await user.click(screen.getByRole('button', { name: 'Review 0 items' }))
    expect(screen.getByText(REVIEW_NEEDS_ITEMS)).toBeTruthy()
    expect(input(form, 'Name')).toBe(document.activeElement)
  })

  it('shows a save failure if staging the draft for Review fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onItems = () => {
      throw new Error('test failure')
    }
    const { user, form } = renderScreen({ onItems })
    await user.type(input(form, 'Name'), 'Rice Toner')
    await user.click(clickReview())
    expect(within(form).getByText(ADD_FAILED)).toBeTruthy()
    expect(within(form).getByRole('alert').getAttribute('id')).toBe('add-item-save-error')
  })

  it('keeps an item as a reviewable draft when the link reader cannot find its brand', async () => {
    const read = vi.fn(async () => ({
      status: 'found' as const,
      details: { ...DETAILS, brand: '' },
    }))
    const { user, form } = renderScreen({ reader: { read } })
    await typeLink(user, form)
    expect(input(form, 'Name').value).toBe(DETAILS.name)
    expect(within(form).getByText(BRAND_MISSING_WARNING)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review 1 item' })).toBeTruthy()
  })
})
