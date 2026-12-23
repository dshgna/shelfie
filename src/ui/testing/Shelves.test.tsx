// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routineFor } from '../../domain/routine'
import { makeItem } from '../../domain/testing/helpers/fixtures'
import { NO_FILTERS } from '../filter-state'
import { ItemRow } from '../ItemRow'
import { Shelves } from '../Shelves'
import { shelvesFor } from '../shelf-view'

afterEach(cleanup)

const TODAY = '2026-12-23'
const view = { query: '', section: 'all' as const, filters: NO_FILTERS }

describe('shelf sections', () => {
  it('hides the skincare routine when there are no skincare items', () => {
    const householdItem = makeItem({ category: 'household', group: 'Other' })
    render(
      <Shelves
        categories={shelvesFor([householdItem], view, TODAY)}
        empty={false}
        today={TODAY}
        onOpen={() => {}}
        routine={{
          routine: routineFor([householdItem], TODAY),
          filtersActive: false,
          visible: true,
        }}
      />,
    )

    expect(screen.queryByRole('heading', { name: 'Skincare Routine' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Household Cleaning' })).toBeTruthy()
  })

  it('keeps the skincare routine when it has an item', () => {
    const skincareItem = makeItem({
      category: 'skincare',
      group: 'Step 1 · Oil Cleanser',
    })
    render(
      <Shelves
        categories={shelvesFor([skincareItem], view, TODAY)}
        empty={false}
        today={TODAY}
        onOpen={() => {}}
        routine={{
          routine: routineFor([skincareItem], TODAY),
          filtersActive: false,
          visible: true,
        }}
      />,
    )

    expect(screen.getByRole('heading', { name: /Skincare routine/ })).toBeTruthy()
  })
})

describe('item edit control', () => {
  it('opens the selected item from the small edit button', async () => {
    const user = userEvent.setup()
    const item = makeItem()
    const onOpen = vi.fn()
    render(<ItemRow item={item} today={TODAY} onOpen={onOpen} />)

    await user.click(screen.getByRole('button', { name: 'Edit Peppermint Toothpaste' }))
    expect(onOpen).toHaveBeenCalledWith(item)
  })
})
