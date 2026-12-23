import { suggestShelves } from './shelf-suggest'
import { isSafeLink } from './validate'
import type { Shelf } from './import-rows'

export interface LocalProductDetails {
  name: string
  brand: string
  size: string
  count?: number
  shop: string
  shelves: Shelf[]
  link: string
}

const BRANDS = [
  'Astonish',
  'Aveeno',
  'Dove',
  'Ecover',
  'Fairy',
  'Garnier',
  'Head & Shoulders',
  'Method',
  'Nivea',
  'Oral-B',
  'Simple',
  'The Ordinary',
  'TRESemmé',
  'Vaseline',
]

const TRACKING_PARAMETER =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|_ga|_gl|igshid|vero_id|yclid|ttclid|irclickid|gbraid|wbraid|srsltid|mkt_tok|_hsenc|_hsmi|epik|ref|ref_.+|tag|affiliate|affid|clickid|campaign|source)$/i

export function cleanProductLink(value: string): string | undefined {
  const trimmed = value.trim()
  if (!isSafeLink(trimmed).ok) return undefined

  const match = /^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(?:#.*)?$/i.exec(trimmed)
  if (!match) return undefined
  const scheme = match[1]?.toLowerCase()
  const authority = match[2]
  const path = match[3] || '/'
  const query = match[4]
  const kept = (query?.slice(1).split('&') ?? []).filter((part) => {
    if (part === '') return false
    const rawKey = part.split('=', 1)[0] ?? ''
    let key = rawKey
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' '))
    } catch {
      // Keep malformed but otherwise safe non-tracking parameters unchanged.
    }
    return !TRACKING_PARAMETER.test(key)
  })
  return `${scheme}://${authority}${path}${kept.length > 0 ? `?${kept.join('&')}` : ''}`
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(
      /(^|[\s-])([a-z])/g,
      (_match, separator: string, letter: string) => `${separator}${letter.toUpperCase()}`,
    )
}

function shopName(hostname: string): string {
  const host = hostname.replace(/^www\./i, '')
  const label = host.split('.')[0] ?? host
  return titleCase(label.replace(/[-_]+/g, ' '))
}

function sizeFrom(text: string): string {
  const match = text.match(/\b(\d+(?:[.,]\d+)?)\s*(fl\s?oz|ml|l|mg|g|kg|oz|lb)\b/i)
  if (!match) return ''
  const unit = match[2]?.toLowerCase().replace(/\s+/g, '')
  return `${match[1]} ${unit === 'l' ? 'L' : unit}`
}

function packCountFrom(text: string): number | undefined {
  const match =
    text.match(/\b(?:pack|pack of|set of|box of|case of)\s*(?:of\s*)?(\d{1,2})\b/i) ??
    text.match(/\b(\d{1,2})\s*[- ]?pack\b/i)
  const count = Number(match?.[1])
  return Number.isInteger(count) && count >= 1 && count <= 99 ? count : undefined
}

function isIdentifier(segment: string): boolean {
  return /^\d+$/.test(segment) || /^b0[a-z0-9]{8,}$/i.test(segment)
}

function nameFromPath(pathname: string): {
  name: string
  brand: string
  size: string
  count?: number
} {
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment)
      } catch {
        return segment
      }
    })
    .filter((segment) => !/^(?:products?|items?|dp|gp|p)$/i.test(segment))
    .filter((segment) => !isIdentifier(segment))
  const raw =
    segments
      .at(-1)
      ?.replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[-_+]+/g, ' ') ?? ''
  const size = sizeFrom(raw)
  const count = packCountFrom(raw)
  let name = raw
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:fl\s?oz|ml|l|mg|g|kg|oz|lb)\b/gi, ' ')
    .replace(/\b(?:pack|pack of|set of|box of|case of)\s*\d{1,2}\b/gi, ' ')
    .replace(/\b\d{1,2}\s*[- ]?pack\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const brand =
    BRANDS.find((candidate) => {
      const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(^|\\s)${escaped}(\\s|$)`, 'i').test(name)
    }) ?? ''
  if (brand) {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    name = name.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'i'), ' ').trim()
  }
  return {
    name: titleCase(name.replace(/\s+/g, ' ')),
    brand,
    size,
    ...(count === undefined ? {} : { count }),
  }
}

/** Reads only the address itself; it never accesses the network or page contents. */
export function readProductLinkLocally(value: string): LocalProductDetails | undefined {
  const link = cleanProductLink(value)
  if (!link) return undefined
  const match = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(link)
  const authority = match?.[1] ?? ''
  const hostname = authority.startsWith('[')
    ? authority.slice(1, authority.indexOf(']'))
    : (authority.split(':')[0] ?? '')
  const parsed = nameFromPath(match?.[2] ?? '')
  if (parsed.name === '') return undefined
  return {
    ...parsed,
    shop: shopName(hostname),
    shelves: suggestShelves(parsed.name),
    link,
  }
}
