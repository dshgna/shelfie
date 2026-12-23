import { ReaderFailure, type ShelfieReader, type ShelfieRawRow } from './reader.ts'

export const MAX_BODY_BYTES = 3_000_000
export const MAX_IMAGE_BASE64 = 2_900_000
export const MAX_PAGE_TEXT = 20_000
export const USER_PER_MINUTE = 6
export const USER_PER_DAY = 100
export const ALL_PER_MINUTE = 60
export const MAX_ITEMS = 40
export const MAX_COUNT = 99
export const TEXT_LIMITS = { name: 80, brand: 60, size: 30 } as const
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

export type ImportItem = { name: string; brand: string; size: string; count: number }

export type ImportReply =
  | { status: 'ok'; items: ImportItem[] }
  | {
      status: 'error'
      reason: 'rate_limited' | 'bad_request' | 'unreadable' | 'upstream' | 'unavailable'
      retryAfterSeconds?: number
    }

export interface ImportState {
  users: Map<string, number[]>
  all: number[]
}

export function createImportState(): ImportState {
  return { users: new Map(), all: [] }
}

export interface ImportDeps {
  reader: ShelfieReader | undefined
  model: string | undefined
  now: () => number
  appOrigins: readonly string[]
  state: ImportState
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '')
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const JPEG_START = '/9j/'

export function isValidImage(image: unknown): image is string {
  return (
    typeof image === 'string' &&
    image.length > JPEG_START.length &&
    image.length <= MAX_IMAGE_BASE64 &&
    image.length % 4 === 0 &&
    BASE64.test(image) &&
    image.startsWith(JPEG_START)
  )
}

// eslint-disable-next-line no-control-regex -- control characters are removed from untrusted text
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
}

function itemsFromRows(rows: readonly ShelfieRawRow[]): ImportItem[] {
  const items: ImportItem[] = []
  for (const row of rows) {
    if (items.length >= MAX_ITEMS) break
    const name = cleanText(row.name, TEXT_LIMITS.name)
    if (name === '') continue
    const count = row.count
    items.push({
      name,
      brand: cleanText(row.brand, TEXT_LIMITS.brand),
      size: cleanText(row.size, TEXT_LIMITS.size),
      count:
        typeof count === 'number' && Number.isInteger(count) && count >= 1 && count <= MAX_COUNT
          ? count
          : 1,
    })
  }
  return items
}

const UNREADABLE: ImportReply = { status: 'error', reason: 'unreadable' }
const UPSTREAM: ImportReply = { status: 'error', reason: 'upstream' }
const BAD_REQUEST: ImportReply = { status: 'error', reason: 'bad_request' }
const UNAVAILABLE: ImportReply = { status: 'error', reason: 'unavailable' }
const RATE_LIMITED = (seconds: number): ImportReply => ({
  status: 'error',
  reason: 'rate_limited',
  retryAfterSeconds: seconds,
})

function json(status: number, body: ImportReply, cors: Record<string, string>): Response {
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

function within(times: readonly number[], now: number, span: number): number[] {
  return times.filter((time) => now - time < span)
}

function retryAfter(times: readonly number[], now: number, span: number): number {
  const oldest = times[0] ?? now
  return Math.max(1, Math.ceil((oldest + span - now) / 1000))
}

async function userKey(request: Request): Promise<string> {
  const token = request.headers.get('authorization') ?? ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function throttle(
  request: Request,
  state: ImportState,
  now: number,
): Promise<number | null> {
  state.all = within(state.all, now, MINUTE_MS)
  if (state.all.length >= ALL_PER_MINUTE) return retryAfter(state.all, now, MINUTE_MS)
  const user = await userKey(request)
  const day = within(state.users.get(user) ?? [], now, DAY_MS)
  const minute = within(day, now, MINUTE_MS)
  if (day.length >= USER_PER_DAY) {
    state.users.set(user, day)
    return retryAfter(day, now, DAY_MS)
  }
  if (minute.length >= USER_PER_MINUTE) {
    state.users.set(user, day)
    return retryAfter(minute, now, MINUTE_MS)
  }
  day.push(now)
  state.users.set(user, day)
  state.all.push(now)
  for (const [key, times] of state.users) {
    if (within(times, now, DAY_MS).length === 0) state.users.delete(key)
  }
  return null
}

export async function handleImport(request: Request, deps: ImportDeps): Promise<Response> {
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

  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return json(413, BAD_REQUEST, cors)
  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return json(413, BAD_REQUEST, cors)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json(400, BAD_REQUEST, cors)
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return json(400, BAD_REQUEST, cors)
  }
  const keys = Object.keys(body).sort()
  const { image, mediaType, text } = body as {
    image?: unknown
    mediaType?: unknown
    text?: unknown
  }
  const imageRequest =
    keys.length === 2 &&
    keys[0] === 'image' &&
    keys[1] === 'mediaType' &&
    mediaType === 'image/jpeg' &&
    isValidImage(image)
  const textRequest =
    keys.length === 1 &&
    keys[0] === 'text' &&
    typeof text === 'string' &&
    text.trim() !== '' &&
    new TextEncoder().encode(text).length <= MAX_PAGE_TEXT
  if (!imageRequest && !textRequest) return json(400, BAD_REQUEST, cors)

  if (!deps.reader || !deps.model?.trim()) {
    console.error('ai-import: not configured')
    return json(503, UNAVAILABLE, cors)
  }

  const wait = await throttle(request, deps.state, deps.now())
  if (wait !== null) return json(429, RATE_LIMITED(wait), cors)

  try {
    const result = await deps.reader.readItems(
      imageRequest
        ? { kind: 'screenshot', image: image as string }
        : { kind: 'text', text: text as string },
    )
    return json(200, { status: 'ok', items: itemsFromRows(result.rows) }, cors)
  } catch (error) {
    if (!(error instanceof ReaderFailure)) {
      console.error('ai-import: reader failed (no response)')
      return json(502, UPSTREAM, cors)
    }
    switch (error.reason) {
      case 'rate_limited':
        return json(429, RATE_LIMITED(30), cors)
      case 'too_large':
      case 'unreadable':
        console.error('ai-import: no report (unreadable)')
        return json(422, UNREADABLE, cors)
      case 'upstream':
        console.error('ai-import: reader failed (upstream)')
        return json(502, UPSTREAM, cors)
    }
  }
}
