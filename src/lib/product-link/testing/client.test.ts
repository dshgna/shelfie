import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultUserPrefs } from '../../../domain/user'
import type { SettingsRepository } from '../../../storage/settings-repository'

const { invoke, getSession } = vi.hoisted(() => ({
  invoke: vi.fn(),
  getSession: vi.fn(),
}))

vi.mock('../../../auth/client', () => ({
  getSupabaseClient: () => ({
    auth: { getSession },
    functions: { invoke },
  }),
}))

import { createAppProductLinkReader } from '../client'

function settings(linkLookup: boolean): SettingsRepository {
  return {
    getUserPrefs: vi.fn(async () => ({ ...defaultUserPrefs(), linkLookup })),
    updateUserPrefs: vi.fn(async (change) => ({ ...defaultUserPrefs(), ...change })),
    getHouseholdPrefs: vi.fn(async () => ({ reorderDefaultShare: 0.9 })),
    updateHouseholdPrefs: vi.fn(async () => ({ reorderDefaultShare: 0.9 })),
    subscribe: vi.fn(() => () => {}),
  }
}

beforeEach(() => {
  invoke.mockReset()
  getSession.mockReset()
})

describe('app product-link reader privacy', () => {
  it('does not send a URL when online lookup is off', async () => {
    const reader = createAppProductLinkReader(settings(false))
    const result = await reader.read('https://shop.example/dp/B012345678')
    expect(result).toEqual({ status: 'online-off' })
    expect(invoke).not.toHaveBeenCalled()
    expect(getSession).not.toHaveBeenCalled()
  })

  it('sends only the tracking-cleaned URL to the signed-in page reader', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'invented-user' } } } })
    invoke.mockResolvedValue({
      data: { status: 'needs-ai', pageText: 'Invented public page text' },
      error: null,
    })
    const reader = createAppProductLinkReader(settings(true))
    const result = await reader.read(
      'https://shop.example/dp/B012345678?item=1&utm_source=mail&gclid=tracking',
    )
    expect(result).toEqual({ status: 'needs-ai', pageText: 'Invented public page text' })
    expect(invoke).toHaveBeenCalledExactlyOnceWith('read-link', {
      body: { url: 'https://shop.example/dp/B012345678?item=1' },
    })
  })

  it('sends only visible page text to AI after the explicit ask action', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'invented-user' } } } })
    invoke.mockResolvedValue({
      data: { status: 'ok', items: [{ name: 'Meadow Soap', brand: '', size: '250 ml', count: 1 }] },
      error: null,
    })
    const reader = createAppProductLinkReader(settings(true))
    const result = await reader.ask?.('Invented public page text')
    expect(result).toMatchObject({
      status: 'found',
      details: { name: 'Meadow Soap', size: '250 ml' },
    })
    expect(invoke).toHaveBeenCalledExactlyOnceWith('ai-import', {
      body: { text: 'Invented public page text' },
    })
  })
})
