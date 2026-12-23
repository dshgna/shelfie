// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ItemRepository } from '../../storage/repository'
import type { ProductLinkReader } from '../../lib/product-link/reader'
import { makeItem } from '../../domain/testing/helpers/fixtures'
import { ItemEditor } from '../ItemEditor'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ItemEditor product link', () => {
  it('uses a full-screen editor dialog', () => {
    const repository: ItemRepository = {
      list: vi.fn(async () => []),
      get: vi.fn(async () => undefined),
      put: vi.fn(async (item) => item),
      putWithPurchase: vi.fn(async () => {
        throw new Error('not used')
      }),
      remove: vi.fn(async () => {}),
      subscribe: vi.fn(() => () => {}),
    }
    render(
      <ItemEditor
        target={{ kind: 'add', householdId: 'household-invented' }}
        repository={repository}
        today="2026-12-24"
        onClose={() => {}}
      />,
    )

    expect(screen.getByRole('dialog').parentElement?.className).toContain('h-dvh')
  })

  describe('ItemEditor multipack stock', () => {
    it('lets the person edit Left and resets the pack count from today', async () => {
      const user = userEvent.setup()
      const today = '2026-12-24'
      const item = makeItem({
        quantity: 2,
        packSize: 9,
        piecesLeft: 14,
        lifeDays: 9,
        startedOn: today,
      })
      const put: ItemRepository['put'] = vi.fn(async (next) => ({
        ...next,
        updatedAt: '2026-12-24T12:00:00.000Z',
      }))
      const repository: ItemRepository = {
        list: vi.fn(async () => []),
        get: vi.fn(async () => item),
        put,
        putWithPurchase: vi.fn(async () => {
          throw new Error('not used')
        }),
        remove: vi.fn(async () => {}),
        subscribe: vi.fn(() => () => {}),
      }
      render(
        <ItemEditor
          target={{ kind: 'edit', item }}
          repository={repository}
          today={today}
          onClose={() => {}}
        />,
      )

      expect((screen.getByLabelText('Left') as HTMLInputElement).value).toBe('14')
      expect(
        screen.getByText(
          /14 of 18 peppermint toothpaste\. Shelfie counts down from how fast a pack usually lasts/i,
        ),
      ).toBeTruthy()
      await user.clear(screen.getByLabelText('Left'))
      await user.type(screen.getByLabelText('Left'), '11')
      await user.click(screen.getByRole('button', { name: 'Save item' }))

      expect(put).toHaveBeenCalledWith(
        expect.objectContaining({
          quantity: 2,
          packSize: 9,
          piecesLeft: 11,
          startedOn: today,
        }),
      )
    })
  })

  it('saves the eco-friendly choice and multiple selected rooms', async () => {
    const user = userEvent.setup()
    const putWithPurchase: ItemRepository['putWithPurchase'] = vi.fn(async (item, purchase) => ({
      item: { ...item, updatedAt: '2026-12-24T12:00:00.000Z' },
      purchase: {
        ...purchase,
        addedAt: '2026-12-24T12:00:00.000Z',
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
    }))
    const repository: ItemRepository = {
      list: vi.fn(async () => []),
      get: vi.fn(async () => undefined),
      put: vi.fn(async (item) => ({ ...item, updatedAt: '2026-12-24T12:00:00.000Z' })),
      putWithPurchase,
      remove: vi.fn(async () => {}),
      subscribe: vi.fn(() => () => {}),
    }
    render(
      <ItemEditor
        target={{ kind: 'add', householdId: 'household-invented' }}
        repository={repository}
        today="2026-12-24"
        onClose={() => {}}
      />,
    )
    await user.type(screen.getByLabelText('Name'), 'Invented Dish Soap')
    await user.click(screen.getByRole('checkbox', { name: 'Eco-friendly' }))
    await user.click(screen.getByRole('checkbox', { name: 'Kitchen' }))
    await user.click(screen.getByRole('checkbox', { name: 'Living room' }))
    await user.click(screen.getByRole('button', { name: 'Save item' }))

    expect(putWithPurchase).toHaveBeenCalledWith(
      expect.objectContaining({
        ecoFriendly: true,
        rooms: ['Kitchen', 'Living room'],
      }),
      expect.any(Object),
    )
  })

  it('fills only empty fields and saves the cleaned shop link on the item', async () => {
    const user = userEvent.setup()
    const putWithPurchase: ItemRepository['putWithPurchase'] = vi.fn(async (item, purchase) => ({
      item: { ...item, updatedAt: '2026-12-24T12:00:00.000Z' },
      purchase: {
        ...purchase,
        addedAt: '2026-12-24T12:00:00.000Z',
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
    }))
    const repository: ItemRepository = {
      list: vi.fn(async () => []),
      get: vi.fn(async () => undefined),
      put: vi.fn(async (item) => ({ ...item, updatedAt: '2026-12-24T12:00:00.000Z' })),
      putWithPurchase,
      remove: vi.fn(async () => {}),
      subscribe: vi.fn(() => () => {}),
    }
    const reader: ProductLinkReader = {
      read: vi.fn(async () => ({
        status: 'found' as const,
        details: {
          name: 'Meadow Soap',
          brand: 'Green Field',
          size: '400 ml',
          shop: 'Green Shop',
          link: 'https://shop.example/soap?variant=blue',
        },
      })),
    }
    render(
      <ItemEditor
        target={{ kind: 'add', householdId: 'household-invented' }}
        repository={repository}
        reader={reader}
        today="2026-12-24"
        onClose={() => {}}
      />,
    )
    const link = screen.getByLabelText('Product link (optional)')
    await user.type(link, 'https://shop.example/soap?variant=blue&utm_source=mail')
    await user.click(screen.getByRole('button', { name: 'Read link' }))

    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Meadow Soap')
    expect((screen.getByLabelText('Brand') as HTMLInputElement).value).toBe('Green Field')
    expect((screen.getByLabelText('Size') as HTMLInputElement).value).toBe('400 ml')
    expect(screen.getByText('Filled in from Green Shop')).toBeTruthy()
    expect((link as HTMLInputElement).value).toBe('https://shop.example/soap?variant=blue')
    await user.click(screen.getByRole('button', { name: 'Save item' }))

    expect(putWithPurchase).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Meadow Soap',
        link: 'https://shop.example/soap?variant=blue',
      }),
      expect.objectContaining({ quantity: 1 }),
    )
  })

  it('does not replace a name already typed before reading the link', async () => {
    const user = userEvent.setup()
    const repository: ItemRepository = {
      list: vi.fn(async () => []),
      get: vi.fn(async () => undefined),
      put: vi.fn(async (item) => ({ ...item, updatedAt: '2026-12-24T12:00:00.000Z' })),
      putWithPurchase: vi.fn(async () => {
        throw new Error('not used')
      }),
      remove: vi.fn(async () => {}),
      subscribe: vi.fn(() => () => {}),
    }
    const reader: ProductLinkReader = {
      read: vi.fn(async () => ({
        status: 'found' as const,
        details: {
          name: 'Link Name',
          brand: 'Link Brand',
          size: '100 ml',
          shop: 'Green Shop',
        },
      })),
    }
    render(
      <ItemEditor
        target={{ kind: 'add', householdId: 'household-invented' }}
        repository={repository}
        reader={reader}
        today="2026-12-24"
        onClose={() => {}}
      />,
    )
    await user.type(screen.getByLabelText('Name'), 'Typed name')
    await user.type(screen.getByLabelText('Product link (optional)'), 'https://shop.example/item')
    await user.click(screen.getByRole('button', { name: 'Read link' }))
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Typed name')
    expect((screen.getByLabelText('Brand') as HTMLInputElement).value).toBe('Link Brand')
  })
})
