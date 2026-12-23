import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('app product-link reader privacy', () => {
  it('does not send a URL when online lookup is off', async () => {
    const reader = createAppProductLinkReader(settings(false))
    const result = await reader.read('https://shop.example/dp/B012345678')
    expect(result).toEqual({ status: 'online-off' })
    expect(invoke).not.toHaveBeenCalled()
    expect(getSession).not.toHaveBeenCalled()
  })

  it('does not send a complete local result to the page reader', async () => {
    const reader = createAppProductLinkReader(settings(true))
    const result = await reader.read(
      'https://green-grove.example/products/ecover-laundry-detergent-400ml',
    )
    expect(result).toMatchObject({
      status: 'found',
      details: { name: 'Laundry Detergent', brand: 'Ecover', size: '400 ml' },
    })
    expect(invoke).not.toHaveBeenCalled()
    expect(getSession).not.toHaveBeenCalled()
  })

  it('uses the opted-in page reader to enrich a local name that has no brand', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'invented-user' } } } })
    invoke.mockResolvedValue({
      data: {
        status: 'found',
        name: '30 L Bin Liners',
        brand: 'The Seep Company',
        size: '30 L',
        shop: 'The Seep Company',
      },
      error: null,
    })
    const reader = createAppProductLinkReader(settings(true))
    const result = await reader.read(
      'https://theseepcompany.example/products/30l-bin-liners?utm_source=mail&variant=blue',
    )
    expect(result).toMatchObject({
      status: 'found',
      details: {
        name: '30 L Bin Liners',
        brand: 'The Seep Company',
        size: '30 L',
        link: 'https://theseepcompany.example/products/30l-bin-liners?variant=blue',
      },
    })
    expect(invoke).toHaveBeenCalledExactlyOnceWith('read-link', {
      body: { url: 'https://theseepcompany.example/products/30l-bin-liners?variant=blue' },
    })
  })

  it('keeps the local result and sends nothing when brand enrichment is opted out', async () => {
    const reader = createAppProductLinkReader(settings(false))
    const result = await reader.read(
      'https://theseepcompany.example/products/30l-bin-liners?utm_source=mail',
    )
    expect(result).toMatchObject({
      status: 'found',
      details: { name: 'Bin Liners', brand: '', size: '30 L' },
    })
    expect(invoke).not.toHaveBeenCalled()
    expect(getSession).not.toHaveBeenCalled()
  })

  it('still reads locally while offline and never invokes the page reader', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    vi.stubGlobal('window', {})
    const reader = createAppProductLinkReader(settings(true))
    const result = await reader.read(
      'https://theseepcompany.example/products/30l-bin-liners?utm_source=mail',
    )
    expect(result).toMatchObject({
      status: 'found',
      details: { name: 'Bin Liners', brand: '', size: '30 L' },
    })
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
