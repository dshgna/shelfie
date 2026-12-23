import { getSupabaseClient } from '../../auth/client'
import { cleanProductLink, readProductLinkLocally } from '../../domain/product-link'
import type { SettingsRepository } from '../../storage/settings-repository'
import type { ProductDetails, ProductLinkReader } from './reader'

interface LinkReply {
  status?: unknown
  name?: unknown
  brand?: unknown
  size?: unknown
  shop?: unknown
  pageText?: unknown
}

const signedIn = async (): Promise<boolean> => {
  try {
    const { data } = await getSupabaseClient().auth.getSession()
    return data.session !== null
  } catch {
    return false
  }
}

function detailsFrom(value: LinkReply, link: string): ProductDetails | undefined {
  if (typeof value.name !== 'string' || value.name.trim() === '') return undefined
  const shop = typeof value.shop === 'string' ? value.shop : new URL(link).hostname
  return {
    name: value.name,
    brand: typeof value.brand === 'string' ? value.brand : '',
    size: typeof value.size === 'string' ? value.size : '',
    shop,
    link,
  }
}

export function createAppProductLinkReader(
  settings: SettingsRepository | undefined,
): ProductLinkReader {
  return {
    async read(value) {
      const link = cleanProductLink(value)
      if (!link) return { status: 'unreadable' }
      const local = readProductLinkLocally(link)
      if (local) {
        return {
          status: local.size === '' ? 'partial' : 'found',
          details: {
            name: local.name,
            brand: local.brand,
            size: local.size,
            shop: local.shop,
            link: local.link,
            ...(local.count !== undefined ? { count: local.count } : {}),
          },
        }
      }
      if (new URL(link).protocol !== 'https:') return { status: 'unreadable' }
      if (!settings) return { status: 'online-off' }
      try {
        if ((await settings.getUserPrefs()).linkLookup !== true) return { status: 'online-off' }
      } catch {
        return { status: 'unavailable' }
      }
      if (!(await signedIn())) return { status: 'sign-in' }

      const { data, error } = await getSupabaseClient().functions.invoke('read-link', {
        body: { url: link },
      })
      if (error || typeof data !== 'object' || data === null) return { status: 'unreadable' }
      const reply = data as LinkReply
      const details = detailsFrom(reply, link)
      if (details) return { status: details.size === '' ? 'partial' : 'found', details }
      if (reply.status === 'needs-ai' && typeof reply.pageText === 'string') {
        return { status: 'needs-ai', pageText: reply.pageText }
      }
      if (reply.status === 'list') return { status: 'list' }
      if (reply.status === 'sign-in') return { status: 'sign-in' }
      return { status: 'unreadable' }
    },
    async ask(pageText) {
      if (!(await signedIn())) return { status: 'sign-in' }
      const { data, error } = await getSupabaseClient().functions.invoke('ai-import', {
        body: { text: pageText },
      })
      if (error || typeof data !== 'object' || data === null) return { status: 'unreadable' }
      const items = (data as { items?: unknown }).items
      if (!Array.isArray(items) || items.length === 0) return { status: 'unreadable' }
      const item = items[0] as Record<string, unknown>
      if (typeof item.name !== 'string' || item.name.trim() === '') return { status: 'unreadable' }
      return {
        status: typeof item.size === 'string' && item.size.trim() !== '' ? 'found' : 'partial',
        details: {
          name: item.name,
          brand: typeof item.brand === 'string' ? item.brand : '',
          size: typeof item.size === 'string' ? item.size : '',
          shop: 'your link',
          ...(typeof item.count === 'number' && Number.isInteger(item.count)
            ? { count: item.count }
            : {}),
        },
      }
    },
  }
}
