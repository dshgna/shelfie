// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AddedItem } from '../add-items'
import {
  ADD_FAILED,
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
  reader = { read: vi.fn(async () => ({ status: 'found' as const, details: DETAILS })) },
  web = true,
}: {
  items?: readonly AddedItem[]
  onItems?: (items: AddedItem[]) => void
  reader?: ProductLinkReader
  web?: boolean
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  return (
    <AddItemsScreen
      methods={methodsFor(web, new Set(['add']), IMPORT_METHODS)}
      web={web}
      headingRef={headingRef}
      today={TODAY}
      items={items}
      onItems={onItems}
      onReview={() => {}}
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
const clickAdd = (form: HTMLElement) => within(form).getByRole('button', { name: 'Add item' })
const typeLink = async (user: ReturnType<typeof userEvent.setup>, form: HTMLElement) => {
  await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
  await user.click(within(form).getByRole('button', { name: 'Read link' }))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Add each item link reading', () => {
  it('uses the invented mock details and retains the shop URL on the draft', async () => {
    const { user, form } = renderScreen()
    await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
    await user.click(within(form).getByRole('button', { name: 'Read link' }))
    expect(input(form, 'Name').value).toBe('Calm Leaf Toner')
    expect(input(form, 'Brand').value).toBe('Meadowbrook')
    expect(within(form).getByText('Filled in from Green Grove')).toBeTruthy()
    expect(input(form, 'Product link (optional)').value).toBe('https://shop.example/product/1')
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
    expect(input(form, 'Product link (optional)').value).toBe(
      'https://shop.example/product/1?variant=blue',
    )
    expect(input(form, 'Name').value).toBe(DETAILS.name)
    expect(input(form, 'Brand').value).toBe(DETAILS.brand)
    expect(input(form, 'Size').value).toBe(DETAILS.size)
    expect(within(form).getByText('Filled in from Green Grove')).toBeTruthy()

    await user.click(clickAdd(form))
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
    const { user, form } = renderScreen({ reader: { read, ask } })
    await user.type(input(form, 'Name'), 'Typed name')
    await user.type(input(form, 'Product link (optional)'), 'https://shop.example/product/1')
    await user.click(within(form).getByRole('button', { name: 'Read link' }))

    expect(ask).not.toHaveBeenCalled()
    expect(input(form, 'Name').value).toBe('Typed name')
    expect(within(form).getByText(PRODUCT_LINK_ASK_TEXT)).toBeTruthy()
    await user.click(within(form).getByRole('button', { name: 'Ask Shelfie to read this page' }))
    expect(ask).toHaveBeenCalledWith('Invented public page text')
    expect(input(form, 'Name').value).toBe('Typed name')
    expect(input(form, 'Brand').value).toBe(DETAILS.brand)
    expect(input(form, 'Size').value).toBe(DETAILS.size)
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
  it('requires a name only after Add item and clears the error as soon as it is fixed', async () => {
    const { user, form } = renderScreen()
    const name = input(form, 'Name')
    expect(within(form).queryByText(NAME_NEEDED)).toBeNull()
    await user.click(clickAdd(form))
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
    await user.click(clickAdd(form))
    expect(within(form).getByText(NAME_TOO_LONG)).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name).toBe(document.activeElement)
  })

  it('rejects a size that cannot be parsed and associates its message with Size', async () => {
    const { user, form } = renderScreen()
    await user.type(input(form, 'Name'), 'Rice Toner')
    const size = input(form, 'Size')
    await user.type(size, 'big bottle')
    await user.click(clickAdd(form))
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
    await user.click(clickAdd(form))
    expect(within(form).getByText(BOUGHT_IN_FUTURE)).toBeTruthy()
    expect(bought.getAttribute('aria-invalid')).toBe('true')
    expect(bought.getAttribute('aria-describedby')).toBeTruthy()
    expect(bought).toBe(document.activeElement)
  })

  it('requires a choice or a new shelf after opening Other shelf', async () => {
    const { user, form } = renderScreen()
    await user.type(input(form, 'Name'), 'Rice Toner')
    await user.click(within(form).getByRole('button', { name: 'Other shelf' }))
    const other = input(form, 'Other shelf')
    await user.click(clickAdd(form))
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

  it('shows the save failure on Add item if adding the draft fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onItems = () => {
      throw new Error('test failure')
    }
    const { user, form } = renderScreen({ onItems })
    await user.type(input(form, 'Name'), 'Rice Toner')
    await user.click(clickAdd(form))
    expect(within(form).getByText(ADD_FAILED)).toBeTruthy()
    expect(
      within(form).getByRole('button', { name: 'Add item' }).getAttribute('aria-describedby'),
    ).toBe('add-item-save-error')
  })
})
