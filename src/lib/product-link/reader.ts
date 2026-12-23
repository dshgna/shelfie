import { isSafeLink } from '../../domain/validate'

export interface ProductDetails {
  name: string
  brand: string
  size: string
  shop: string
}

export type ProductLinkResult =
  | { status: 'found'; details: ProductDetails }
  | { status: 'partial'; details: ProductDetails }
  | { status: 'unreadable' | 'list' | 'sign-in' | 'offline' }

export interface ProductLinkReader {
  read(url: string): Promise<ProductLinkResult>
}

const TRACKING_PARAMETER =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|_ga|_gl|igshid|vero_id|yclid|ttclid|irclickid|gbraid|wbraid|srsltid|mkt_tok|_hsenc|_hsmi|epik|ref|ref_.+|tag|affiliate|affid|clickid|campaign|source)$/i

export function cleanProductLink(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed.toLowerCase().startsWith('https://') || !isSafeLink(trimmed).ok) return undefined

  const url = new URL(trimmed)
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return undefined
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMETER.test(key)) url.searchParams.delete(key)
  }
  return url.toString()
}

const EXAMPLE_DETAILS: ProductDetails = {
  name: 'Calm Leaf Toner',
  brand: 'Meadowbrook',
  size: '200 ml',
  shop: 'Green Grove',
}

export const mockProductLinkReader: ProductLinkReader = {
  async read(value) {
    const url = new URL(value)
    if (/\/(?:search|category)(?:\/|$)/i.test(url.pathname) || url.searchParams.has('q')) {
      return { status: 'list' }
    }
    if (/\/(?:your-orders|basket|account)(?:\/|$)/i.test(url.pathname)) {
      return { status: 'sign-in' }
    }
    if (url.hostname === 'example-shop.com') return { status: 'unreadable' }
    if (url.pathname.includes('/partial/')) {
      return {
        status: 'partial',
        details: { ...EXAMPLE_DETAILS, size: '' },
      }
    }
    return { status: 'found', details: EXAMPLE_DETAILS }
  },
}
