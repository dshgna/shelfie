import { cleanProductLink as clean } from '../../domain/product-link'

export interface ProductDetails {
  name: string
  brand: string
  size: string
  shop: string
  link?: string
  count?: number
}

export type ProductLinkResult =
  | { status: 'found'; details: ProductDetails }
  | { status: 'partial'; details: ProductDetails }
  | { status: 'needs-ai'; pageText: string; details?: ProductDetails }
  | { status: 'unreadable' | 'list' | 'sign-in' | 'offline' | 'online-off' | 'unavailable' }

export interface ProductLinkReader {
  read(url: string): Promise<ProductLinkResult>
  ask?(pageText: string): Promise<ProductLinkResult>
}

export const cleanProductLink = clean

const EXAMPLE_DETAILS: ProductDetails = {
  name: 'Calm Leaf Toner',
  brand: 'Meadowbrook',
  size: '200 ml',
  shop: 'Green Grove',
}

/** Test-only reader. It returns invented details and never accesses a page or network. */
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
      return { status: 'partial', details: { ...EXAMPLE_DETAILS, size: '' } }
    }
    return { status: 'found', details: EXAMPLE_DETAILS }
  },
  async ask() {
    return { status: 'found', details: EXAMPLE_DETAILS }
  },
}
