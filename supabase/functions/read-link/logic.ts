/**
 * Reads public product pages only after an authenticated, opted-in request. Fetch and DNS
 * resolution are injected so limits, redirects and private-address rejection are testable.
 * The function never forwards request headers or stores page data.
 */

import { parseHTML } from 'linkedom'
import { isValidBarcode, type LookupReply } from '../barcode-lookup/logic'

export const MAX_BODY_BYTES = 4096
export const MAX_PAGE_BYTES = 1_000_000
export const MAX_REDIRECTS = 3
export const FETCH_TIMEOUT_MS = 6000
export const MAX_VISIBLE_TEXT = 20_000
export const USER_PER_MINUTE = 8
export const ALL_PER_MINUTE = 60
const MINUTE_MS = 60_000
const USER_AGENT = 'Shelfie/1.0 (hello@homeshelfie.com)'
// Control characters are removed from untrusted page metadata and visible text.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

export interface ProductPage {
  name?: string
  brand?: string
  size?: string
  barcode?: string
  list: boolean
  signIn: boolean
  visibleText: string
}

export interface ReadLinkState {
  users: Map<string, number[]>
  all: number[]
}

export function createReadLinkState(): ReadLinkState {
  return { users: new Map(), all: [] }
}

export interface ReadLinkDeps {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  resolve: (hostname: string) => Promise<string[]>
  lookupBarcode: (code: string) => Promise<LookupReply>
  now: () => number
  appOrigins: readonly string[]
  state: ReadLinkState
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '')
}

function isPublicIpv4(address: string): boolean {
  const octets = address.split('.').map(Number)
  if (
    octets.length !== 4 ||
    octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false
  }
  const [a = 0, b = 0, c = 0] = octets
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  )
}

function ipv6Groups(value: string): number[] | undefined {
  let host = value.toLowerCase().replace(/^\[|\]$/g, '')
  if (host.includes('%')) return undefined
  if (host.includes('.')) {
    const lastColon = host.lastIndexOf(':')
    const ipv4 = host.slice(lastColon + 1)
    if (!isPublicIpv4(ipv4)) return undefined
    const octets = ipv4.split('.').map(Number)
    host = `${host.slice(0, lastColon)}:${((octets[0] ?? 0) * 256 + (octets[1] ?? 0)).toString(16)}:${((octets[2] ?? 0) * 256 + (octets[3] ?? 0)).toString(16)}`
  }
  const halves = host.split('::')
  if (halves.length > 2) return undefined
  const left = halves[0] ? halves[0].split(':') : []
  const right = halves[1] ? halves[1].split(':') : []
  const parse = (part: string) => (/^[0-9a-f]{1,4}$/.test(part) ? Number.parseInt(part, 16) : NaN)
  const leftNumbers = left.map(parse)
  const rightNumbers = right.map(parse)
  if ([...leftNumbers, ...rightNumbers].some(Number.isNaN)) return undefined
  const missing = 8 - leftNumbers.length - rightNumbers.length
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1))
    return undefined
  return [...leftNumbers, ...Array.from({ length: missing }, () => 0), ...rightNumbers]
}

function isPublicIpv6(address: string): boolean {
  const groups = ipv6Groups(address)
  if (!groups || groups.length !== 8) return false
  const [first = 0, second = 0, third = 0] = groups
  const allZero = groups.every((part) => part === 0)
  if (allZero || (groups.slice(0, 7).every((part) => part === 0) && groups[7] === 1)) return false
  if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) {
    return false
  }
  if (first === 0x2001 && second <= 0x01ff) return false
  if (first === 0x2001 && second === 0x0db8) return false
  if (first === 0x2002) return false
  if (first === 0x3fff && second <= 0x0fff) return false
  if (first === 0 && second === 0 && third === 0xffff) {
    const mapped = groups
      .slice(6)
      .flatMap((part) => [part >> 8, part & 0xff])
      .join('.')
    return isPublicIpv4(mapped)
  }
  return first >= 0x2000 && first <= 0x3fff
}

export function isPublicAddress(address: string): boolean {
  if (address.includes(':')) return isPublicIpv6(address)
  return isPublicIpv4(address)
}

function isIpLiteral(hostname: string): boolean {
  return hostname.startsWith('[') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
}

async function publicUrl(url: URL, resolve: ReadLinkDeps['resolve']): Promise<boolean> {
  const hostname = url.hostname.replace(/\.$/, '')
  if (
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    (url.port !== '' && url.port !== '443') ||
    url.hostname === '' ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion)$/i.test(hostname)
  ) {
    return false
  }
  if (isIpLiteral(hostname)) return isPublicAddress(hostname)
  try {
    const addresses = await resolve(hostname)
    return addresses.length > 0 && addresses.every(isPublicAddress)
  } catch {
    return false
  }
}

async function publicUrlBeforeDeadline(
  url: URL,
  resolve: ReadLinkDeps['resolve'],
  deadline: number,
  now: () => number,
): Promise<boolean | undefined> {
  const remaining = deadline - now()
  if (remaining <= 0) return undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      publicUrl(url, resolve),
      new Promise<undefined>((resolveTimeout) => {
        timer = setTimeout(() => resolveTimeout(undefined), remaining)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function clean(value: unknown, limit = 160): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, limit).trim()
  return text === '' ? undefined : text
}

function containsSpaceOrControl(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0
    if (code <= 0x20 || code === 0x7f) return true
  }
  return false
}

function productNode(value: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const child of value) {
      const found = productNode(child)
      if (found) return found
    }
    return undefined
  }
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  const types = Array.isArray(record['@type']) ? record['@type'] : [record['@type']]
  if (types.some((type) => typeof type === 'string' && type.toLowerCase() === 'product')) {
    return record
  }
  for (const child of Object.values(record)) {
    const found = productNode(child)
    if (found) return found
  }
  return undefined
}

function firstValue(...values: unknown[]): string | undefined {
  return values.map((value) => clean(value)).find((value) => value !== undefined)
}

function barcodeFrom(product: Record<string, unknown> | undefined): string | undefined {
  if (!product) return undefined
  for (const key of ['gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'barcode', 'sku']) {
    const candidate = clean(product[key], 20)
    if (candidate && isValidBarcode(candidate)) return candidate
  }
  return undefined
}

function shopFromUrl(url: URL): string {
  return (url.hostname.replace(/^www\./i, '').split('.')[0] ?? url.hostname)
    .replace(/[-_]+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

/** Parses built-in product metadata first, then Open Graph; visible text is returned for explicit AI. */
export function parseProductPage(html: string, url: URL): ProductPage {
  const { document } = parseHTML(html)
  let product: Record<string, unknown> | undefined
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      product = productNode(JSON.parse(script.textContent ?? ''))
      if (product) break
    } catch {
      continue
    }
  }

  const meta = (property: string) =>
    document
      .querySelector(`meta[property="${property}"], meta[name="${property}"]`)
      ?.getAttribute('content')
  const brandValue = product?.brand
  const brand =
    typeof brandValue === 'object' && brandValue !== null
      ? (brandValue as Record<string, unknown>).name
      : brandValue
  const name = firstValue(product?.name, meta('og:title'))
  const brandName = firstValue(brand, meta('product:brand'), meta('og:brand'))
  const sizeText = firstValue(product?.size, product?.weight, product?.description)
  const size = sizeText?.match(/\b\d+(?:[.,]\d+)?\s*(?:fl\s?oz|ml|l|mg|g|kg|oz|lb)\b/i)?.[0]
  const metadataBarcode = firstValue(
    meta('product:gtin'),
    meta('product:ean13'),
    meta('og:barcode'),
  )
  const barcode =
    barcodeFrom(product) ??
    (metadataBarcode && isValidBarcode(metadataBarcode) ? metadataBarcode : undefined)
  const visibleRoot = document.documentElement ?? document
  for (const element of visibleRoot.querySelectorAll(
    'script,style,noscript,svg,nav,footer,form,[hidden],[aria-hidden="true"]',
  )) {
    element.remove()
  }
  const visibleText = (visibleRoot.textContent ?? '')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_VISIBLE_TEXT)
  const ogType = meta('og:type')?.toLowerCase() ?? ''
  const signIn = /\/(?:account|login|sign-in|signin)(?:\/|$)/i.test(url.pathname)
  const list =
    /\/(?:search|category|collections?|catalog)(?:\/|$)/i.test(url.pathname) ||
    (ogType.includes('website') && !name)
  return {
    ...(name ? { name } : {}),
    ...(brandName ? { brand: brandName } : {}),
    ...(size ? { size } : {}),
    ...(barcode ? { barcode } : {}),
    list,
    signIn,
    visibleText,
  }
}

async function readCapped(response: Response): Promise<string | undefined> {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_PAGE_BYTES) {
    await response.body?.cancel()
    return undefined
  }
  const reader = response.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_PAGE_BYTES) {
        await reader.cancel()
        return undefined
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

async function readPage(
  urlValue: string,
  deps: ReadLinkDeps,
): Promise<
  | { ok: true; url: URL; page: ProductPage }
  | { ok: false; reason: 'unsafe' | 'list' | 'sign-in' | 'unreadable' }
> {
  let url: URL
  try {
    url = new URL(urlValue)
  } catch {
    return { ok: false, reason: 'unsafe' }
  }
  const deadline = deps.now() + FETCH_TIMEOUT_MS
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const publicAddress = await publicUrlBeforeDeadline(url, deps.resolve, deadline, deps.now)
    if (publicAddress === undefined) return { ok: false, reason: 'unreadable' }
    if (!publicAddress) return { ok: false, reason: 'unsafe' }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.max(1, deadline - deps.now()))
    let response: Response
    try {
      response = await deps.fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': USER_AGENT },
        redirect: 'manual',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      })
    } catch {
      clearTimeout(timer)
      console.error('read-link: page request failed')
      return { ok: false, reason: 'unreadable' }
    }
    if (response.status >= 300 && response.status < 400) {
      clearTimeout(timer)
      await response.body?.cancel()
      const location = response.headers.get('location')
      if (!location || hop === MAX_REDIRECTS) return { ok: false, reason: 'unreadable' }
      try {
        url = new URL(location, url)
      } catch {
        return { ok: false, reason: 'unsafe' }
      }
      continue
    }
    if (response.status === 401 || response.status === 403) {
      clearTimeout(timer)
      return { ok: false, reason: 'sign-in' }
    }
    if (!response.ok) {
      clearTimeout(timer)
      return { ok: false, reason: 'unreadable' }
    }
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      clearTimeout(timer)
      return { ok: false, reason: 'unreadable' }
    }
    let html: string | undefined
    try {
      html = await readCapped(response)
    } catch {
      clearTimeout(timer)
      return { ok: false, reason: 'unreadable' }
    } finally {
      clearTimeout(timer)
    }
    if (html === undefined || deps.now() > deadline) return { ok: false, reason: 'unreadable' }
    const page = parseProductPage(html, url)
    if (page.signIn) return { ok: false, reason: 'sign-in' }
    if (page.list) return { ok: false, reason: 'list' }
    return { ok: true, url, page }
  }
  return { ok: false, reason: 'unreadable' }
}

async function requestText(request: Request): Promise<string | undefined> {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_BODY_BYTES) {
        await reader.cancel()
        return undefined
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

function response(status: number, body: Record<string, unknown>, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      ...cors,
    },
  })
}

function corsFor(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '600',
  }
}

async function userKey(request: Request): Promise<string> {
  const token = request.headers.get('authorization') ?? ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function handleReadLink(request: Request, deps: ReadLinkDeps): Promise<Response> {
  const origin = request.headers.get('origin') ?? ''
  if (!deps.appOrigins.includes(origin)) return new Response(null, { status: 403 })
  const cors = corsFor(origin)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return response(405, { status: 'error' }, cors)
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return response(413, { status: 'error' }, cors)
  }
  let body: unknown
  try {
    const raw = await requestText(request)
    if (raw === undefined) return response(413, { status: 'error' }, cors)
    body = JSON.parse(raw)
  } catch {
    return response(400, { status: 'error' }, cors)
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    typeof (body as { url?: unknown }).url !== 'string' ||
    new TextEncoder().encode((body as { url: string }).url).length > MAX_BODY_BYTES
  ) {
    return response(400, { status: 'error' }, cors)
  }
  const urlValue = (body as { url: string }).url
  if (urlValue !== urlValue.trim() || containsSpaceOrControl(urlValue)) {
    return response(400, { status: 'error' }, cors)
  }
  const now = deps.now()
  deps.state.all = deps.state.all.filter((time) => now - time < MINUTE_MS)
  if (deps.state.all.length >= ALL_PER_MINUTE) return response(429, { status: 'error' }, cors)
  const user = await userKey(request)
  const recent = (deps.state.users.get(user) ?? []).filter((time) => now - time < MINUTE_MS)
  if (recent.length >= USER_PER_MINUTE) return response(429, { status: 'error' }, cors)
  recent.push(now)
  deps.state.users.set(user, recent)
  deps.state.all.push(now)
  for (const [key, times] of deps.state.users) {
    if (!times.some((time) => now - time < MINUTE_MS)) deps.state.users.delete(key)
  }

  const result = await readPage(urlValue, deps)
  if (!result.ok) {
    if (result.reason === 'unsafe') return response(400, { status: 'error' }, cors)
    return response(200, { status: result.reason }, cors)
  }
  const { page, url } = result
  if (page.name) {
    return response(
      200,
      {
        status: 'found',
        name: page.name,
        brand: page.brand ?? '',
        size: page.size ?? '',
        shop: shopFromUrl(url),
      },
      cors,
    )
  }
  if (page.barcode && isValidBarcode(page.barcode)) {
    const lookup = await deps.lookupBarcode(page.barcode)
    if (lookup.status === 'found') {
      return response(
        200,
        {
          status: 'found',
          name: lookup.name,
          brand: lookup.brand ?? '',
          size: lookup.quantity ?? '',
          shop: shopFromUrl(url),
        },
        cors,
      )
    }
  }
  return response(200, { status: 'needs-ai', pageText: page.visibleText }, cors)
}
