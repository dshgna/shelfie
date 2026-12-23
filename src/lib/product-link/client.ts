import { getSupabaseClient } from '../../auth/client'
import { cleanProductLink, readProductLinkLocally } from '../../domain/product-link'
import type { SettingsRepository } from '../../storage/settings-repository'
import type { ProductDetails, ProductLinkReader, ProductLinkResult } from './reader'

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

function localResult(details: ProductDetails | undefined): ProductLinkResult | undefined {
  if (!details) return undefined
  return {
    status: details.size.trim() === '' ? 'partial' : 'found',
    details,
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
      const localDetails = local
        ? {
            name: local.name,
            brand: local.brand,
            size: local.size,
            shop: local.shop,
            link: local.link,
            ...(local.count !== undefined ? { count: local.count } : {}),
          }
        : undefined
      const localFallback = localResult(localDetails)
      if (localDetails?.brand.trim() && localDetails.size.trim()) {
        return localFallback ?? { status: 'unreadable' }
      }
      if (new URL(link).protocol !== 'https:') return localFallback ?? { status: 'unreadable' }
      if (typeof window !== 'undefined' && !navigator.onLine) {
        return localFallback ?? { status: 'offline' }
      }
      if (!settings) return localFallback ?? { status: 'online-off' }
      try {
        if ((await settings.getUserPrefs()).linkLookup !== true) {
          return localFallback ?? { status: 'online-off' }
        }
      } catch {
        return localFallback ?? { status: 'unavailable' }
      }
      if (!(await signedIn())) return localFallback ?? { status: 'sign-in' }

      const { data, error } = await getSupabaseClient().functions.invoke('read-link', {
        body: { url: link },
      })
      if (error || typeof data !== 'object' || data === null) {
        return localFallback ?? { status: 'unreadable' }
      }
      const reply = data as LinkReply
      const remoteDetails = detailsFrom(reply, link)
      if (remoteDetails) {
        const details = {
          ...remoteDetails,
          name: remoteDetails.name.trim() ? remoteDetails.name : (localDetails?.name ?? ''),
          brand: remoteDetails.brand.trim() ? remoteDetails.brand : (localDetails?.brand ?? ''),
          size: remoteDetails.size.trim() ? remoteDetails.size : (localDetails?.size ?? ''),
          ...(localDetails?.count !== undefined ? { count: localDetails.count } : {}),
        }
        return { status: details.size.trim() === '' ? 'partial' : 'found', details }
      }
      if (reply.status === 'needs-ai' && typeof reply.pageText === 'string') {
        return {
          status: 'needs-ai',
          pageText: reply.pageText,
          ...(localDetails ? { details: localDetails } : {}),
        }
      }
      if (reply.status === 'list') return localFallback ?? { status: 'list' }
      if (reply.status === 'sign-in') return localFallback ?? { status: 'sign-in' }
      return localFallback ?? { status: 'unreadable' }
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
