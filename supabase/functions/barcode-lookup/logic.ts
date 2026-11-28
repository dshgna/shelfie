/**
 * Barcode lookup: everything except the Deno entry point (index.ts), so Vitest can test it. No
 * Deno, Node or Supabase imports here: only web standards (Request, Response, URL, Headers,
 * crypto.subtle, AbortController) that both runtimes have. `fetch` and the clock are passed in.
 *
 * The phone app (only when the person has turned on "Look up barcodes online") posts
 * `{"code": "<digits>"}` with the signed-in user's token; the platform checks the token
 * (verify_jwt = true in supabase/config.toml). This function asks Open Food Facts' universal
 * product endpoint, which covers Open Food Facts, Open Beauty Facts, Open Pet Food Facts and Open
 * Products Facts, and answers with a small fixed shape:
 *   { status: 'found', source, name, brand?, quantity?, categories }
 *   { status: 'not_found' }
 *   { status: 'error', reason: 'rate_limited' | 'upstream' | 'bad_request', retryAfterSeconds? }
 *
 * Privacy: the only thing sent on is the barcode number. The request to Open Food Facts carries
 * exactly two headers (our User-Agent and Accept): nothing from the incoming request, no IP,
 * forwarded-for, Authorization, cookie, referer or client User-Agent. Never log the barcode, the
 * user, the IP, headers, bodies or upstream error text: at most a fixed line with an HTTP status.
 * No table, no storage. The per-user throttle keys on a SHA-256 hash of the Authorization header,
 * held in memory for one minute only and never logged, stored or forwarded.
 *
 * Limits (Open Food Facts allows 15 product reads a minute per address, and every user shares
 * this function's address): an in-memory cache (found 24 hours, not found 1 hour, 500 entries),
 * at most 10 upstream reads a minute (redirect hops count) and 20 requests a minute per user.
 * These are best effort, per function instance: Supabase may run several instances, each with its
 * own cache and counters, so a shared limit will be needed at scale.
 */

export const MAX_BODY_BYTES = 200
export const UPSTREAM_TIMEOUT_MS = 6000
export const FOUND_TTL_MS = 24 * 60 * 60 * 1000
export const NOT_FOUND_TTL_MS = 60 * 60 * 1000
export const MAX_CACHE_ENTRIES = 500
export const UPSTREAM_PER_MINUTE = 10
export const USER_PER_MINUTE = 20
export const MAX_REDIRECTS = 2
const MINUTE_MS = 60_000

export const USER_AGENT = 'Shelfie/1.0 (hello@homeshelfie.com)'
export const UPSTREAM_START = 'https://world.openfoodfacts.org'
/** The only hosts a redirect may lead to (the four sister databases). */
export const ALLOWED_UPSTREAM_HOSTS = new Set([
  'world.openfoodfacts.org',
  'world.openbeautyfacts.org',
  'world.openpetfoodfacts.org',
  'world.openproductsfacts.org',
])
const FIELDS = 'product_type,product_name,brands,quantity,categories_tags'

export type Source = 'food' | 'beauty' | 'petfood' | 'product'
const SOURCES: ReadonlySet<string> = new Set(['food', 'beauty', 'petfood', 'product'])

export type LookupReply =
  | {
      status: 'found'
      source: Source
      name: string
      brand?: string
      quantity?: string
      categories: string[]
    }
  | { status: 'not_found' }
  | {
      status: 'error'
      reason: 'rate_limited' | 'upstream' | 'bad_request'
      retryAfterSeconds?: number
    }

/** In-memory state for one function instance: the cache and the two throttles. */
export interface LookupState {
  cache: Map<string, { reply: LookupReply; expires: number }>
  upstream: number[]
  users: Map<string, number[]>
}

export function createLookupState(): LookupState {
  return { cache: new Map(), upstream: [], users: new Map() }
}

export interface LookupDeps {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  now: () => number
  /** APP_ORIGINS, split: the only origins CORS allows. */
  appOrigins: readonly string[]
  state: LookupState
}

/** APP_ORIGINS (comma-separated) as a list, without blanks. */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '')
}

/** A GTIN: digits only, 8, 12, 13 or 14 long, with the right check digit (mod 10, weights 3 and 1). */
export function isValidBarcode(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false
  const digits = [...code].map(Number)
  const check = digits.pop() ?? -1
  let sum = 0
  digits.reverse().forEach((digit, index) => {
    sum += digit * (index % 2 === 0 ? 3 : 1)
  })
  return (10 - (sum % 10)) % 10 === check
}

// Control characters, matched on purpose so they can be removed.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

/** An upstream text field made safe: a string, control characters out, trimmed, cut to `max`. */
export function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
  return text === '' ? undefined : text
}

/** The reply's fields from a v3 product, or null when the product type is unknown. */
export function replyFromProduct(product: unknown): LookupReply | null {
  if (typeof product !== 'object' || product === null) return null
  const fields = product as Record<string, unknown>
  const type = fields.product_type
  if (typeof type !== 'string' || !SOURCES.has(type)) return null
  const name = cleanText(fields.product_name, 120)
  if (name === undefined) return { status: 'not_found' }
  const brand = cleanText(fields.brands, 80)
  const quantity = cleanText(fields.quantity, 40)
  const categories = (Array.isArray(fields.categories_tags) ? fields.categories_tags : [])
    .map((tag) => cleanText(tag, 60))
    .filter((tag): tag is string => tag !== undefined)
    .slice(0, 5)
  return {
    status: 'found',
    source: type as Source,
    name,
    ...(brand !== undefined ? { brand } : {}),
    ...(quantity !== undefined ? { quantity } : {}),
    categories,
  }
}

function json(status: number, body: LookupReply, cors: Record<string, string>): Response {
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

/** Timestamps from the last minute only. */
function recent(times: readonly number[], now: number): number[] {
  return times.filter((time) => now - time < MINUTE_MS)
}

function retryAfter(times: readonly number[], now: number): number {
  const oldest = times[0] ?? now
  return Math.max(1, Math.ceil((oldest + MINUTE_MS - now) / 1000))
}

async function userKey(request: Request): Promise<string> {
  const token = request.headers.get('authorization') ?? ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function cacheGet(state: LookupState, code: string, now: number): LookupReply | undefined {
  const hit = state.cache.get(code)
  if (!hit) return undefined
  if (hit.expires <= now) {
    state.cache.delete(code)
    return undefined
  }
  return hit.reply
}

/** Remembers a reply (never an error), dropping the oldest entries beyond MAX_CACHE_ENTRIES. */
export function cachePut(state: LookupState, code: string, reply: LookupReply, now: number) {
  if (reply.status === 'error') return
  const ttl = reply.status === 'found' ? FOUND_TTL_MS : NOT_FOUND_TTL_MS
  state.cache.delete(code)
  state.cache.set(code, { reply, expires: now + ttl })
  while (state.cache.size > MAX_CACHE_ENTRIES) {
    const oldest = state.cache.keys().next().value
    if (oldest === undefined) break
    state.cache.delete(oldest)
  }
}

const RATE_LIMITED = (seconds: number): LookupReply => ({
  status: 'error',
  reason: 'rate_limited',
  retryAfterSeconds: seconds,
})
const UPSTREAM: LookupReply = { status: 'error', reason: 'upstream' }
const BAD_REQUEST: LookupReply = { status: 'error', reason: 'bad_request' }

/** One upstream read, following at most two redirects to the allowed hosts. */
export async function askOpenFoodFacts(code: string, deps: LookupDeps): Promise<LookupReply> {
  const { state } = deps
  let url = `${UPSTREAM_START}/api/v3/product/${code}?product_type=all&fields=${FIELDS}`
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const now = deps.now()
    state.upstream = recent(state.upstream, now)
    if (state.upstream.length >= UPSTREAM_PER_MINUTE) {
      return RATE_LIMITED(retryAfter(state.upstream, now))
    }
    state.upstream.push(now)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
    let response: Response
    try {
      response = await deps.fetch(url, {
        method: 'GET',
        // Exactly these two headers, nothing from the incoming request.
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        redirect: 'manual',
        signal: controller.signal,
      })
    } catch {
      console.error('barcode-lookup: upstream failed (no response)')
      return UPSTREAM
    } finally {
      clearTimeout(timer)
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location || hop === MAX_REDIRECTS) return UPSTREAM
      let next: URL
      try {
        next = new URL(location, url)
      } catch {
        return UPSTREAM
      }
      if (next.protocol !== 'https:' || !ALLOWED_UPSTREAM_HOSTS.has(next.host)) return UPSTREAM
      url = next.toString()
      continue
    }
    if (response.status === 404) return { status: 'not_found' }
    if (response.status === 429 || response.status === 503) {
      const seconds = Number(response.headers.get('retry-after'))
      console.error(`barcode-lookup: upstream failed (${response.status})`)
      return RATE_LIMITED(Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60)
    }
    if (!response.ok) {
      console.error(`barcode-lookup: upstream failed (${response.status})`)
      return UPSTREAM
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      return UPSTREAM
    }
    const product = (body as { product?: unknown } | null)?.product
    return replyFromProduct(product) ?? UPSTREAM
  }
  return UPSTREAM
}

/** The whole request: CORS, method, body shape, validation, throttles, cache, upstream. */
export async function handleLookup(request: Request, deps: LookupDeps): Promise<Response> {
  const origin = request.headers.get('origin') ?? ''
  if (!deps.appOrigins.includes(origin)) {
    return new Response(null, {
      status: 403,
      headers: { Vary: 'Origin', 'Cache-Control': 'no-store' },
    })
  }
  const cors = corsFor(origin)
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Vary: 'Origin', ...cors } })
  }
  if (request.method !== 'POST') return json(405, BAD_REQUEST, { ...cors, Allow: 'POST, OPTIONS' })

  const raw = await request.text()
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return json(413, BAD_REQUEST, cors)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json(400, BAD_REQUEST, cors)
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return json(400, BAD_REQUEST, cors)
  }
  const keys = Object.keys(body)
  const code = (body as { code?: unknown }).code
  if (
    keys.length !== 1 ||
    keys[0] !== 'code' ||
    typeof code !== 'string' ||
    !isValidBarcode(code)
  ) {
    return json(400, BAD_REQUEST, cors)
  }

  const { state } = deps
  const now = deps.now()
  const user = await userKey(request)
  const mine = recent(state.users.get(user) ?? [], now)
  if (mine.length >= USER_PER_MINUTE) {
    state.users.set(user, mine)
    return json(429, RATE_LIMITED(retryAfter(mine, now)), cors)
  }
  mine.push(now)
  state.users.set(user, mine)
  // Forget users with no request in the last minute.
  for (const [key, times] of state.users) {
    if (recent(times, now).length === 0) state.users.delete(key)
  }

  const cached = cacheGet(state, code, now)
  if (cached) return json(200, cached, cors)
  const reply = await askOpenFoodFacts(code, deps)
  cachePut(state, code, reply, deps.now())
  const status = reply.status === 'error' ? (reply.reason === 'rate_limited' ? 429 : 502) : 200
  return json(status, reply, cors)
}
