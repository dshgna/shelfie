// Looking up a barcode's product name: only when the person has turned on "Look up barcodes
// online" (CLAUDE.md rule 7: a lookup reveals what someone owns, so it is opt-in, default off).
//
// What leaves the phone: the barcode number, sent to Shelfie's own barcode-lookup edge function
// through the signed-in Supabase client (which adds the user's token). That function asks Open
// Food Facts and its sister databases on the person's behalf. The app never contacts any Open
// Food Facts host itself, and nothing else about the person or their shelves is sent.
//
// Order of checks: a valid barcode (otherwise nothing leaves the device), the opt-in, the device
// cache (barcode-cache.ts: the same product is looked up once per device), signed in, then the
// function. Its reply is untrusted: validated, trimmed and length-limited here again, and only
// ever rendered as text.

import { normaliseBarcode } from './validate'
import { shelfFor, type LookupSource, type ShelfGuess } from './categories'
import type { BarcodeCacheStore, CachedLookup } from '../../storage/barcode-cache'

export type LookupError =
  'not_enabled' | 'not_signed_in' | 'network' | 'rate_limited' | 'bad_response'

export type LookupResult =
  | {
      status: 'found'
      name: string
      brand?: string
      quantity?: string
      source: LookupSource
      category: ShelfGuess
    }
  | { status: 'not_found' }
  | { status: 'error'; error: LookupError; retryAfterSeconds?: number }

/** The Supabase client's functions.invoke, as much of it as is used here. */
export type Invoke = (
  name: 'barcode-lookup',
  options: { body: { code: string }; signal?: AbortSignal },
) => Promise<{ data: unknown; error: unknown }>

export interface LookupDeps {
  /** The person's choice; false unless they turned it on. */
  optedIn: () => Promise<boolean>
  signedIn: () => Promise<boolean>
  invoke: Invoke
  cache: BarcodeCacheStore
  now?: () => Date
}

const SOURCES: ReadonlySet<string> = new Set(['food', 'beauty', 'petfood', 'product'])
// eslint-disable-next-line no-control-regex -- control characters, matched to remove them
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const clean = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
  return clean === '' ? undefined : clean
}

/** The function's reply, checked again on the phone. Null when it isn't the agreed shape. */
export function parseReply(data: unknown):
  | CachedLookup
  | {
      status: 'error'
      reason: 'rate_limited' | 'upstream' | 'bad_request'
      retryAfterSeconds?: number
    }
  | null {
  if (typeof data !== 'object' || data === null) return null
  const reply = data as Record<string, unknown>
  if (reply.status === 'not_found') return { status: 'not_found' }
  if (reply.status === 'error') {
    const reason = reply.reason
    if (reason !== 'rate_limited' && reason !== 'upstream' && reason !== 'bad_request') return null
    const seconds = reply.retryAfterSeconds
    return {
      status: 'error',
      reason,
      ...(typeof seconds === 'number' && seconds > 0 && seconds < 3600
        ? { retryAfterSeconds: Math.ceil(seconds) }
        : {}),
    }
  }
  if (reply.status !== 'found') return null
  const source = reply.source
  const name = text(reply.name, 120)
  if (typeof source !== 'string' || !SOURCES.has(source) || name === undefined) return null
  const brand = text(reply.brand, 80)
  const quantity = text(reply.quantity, 40)
  const categories = (Array.isArray(reply.categories) ? reply.categories : [])
    .map((tag) => text(tag, 60))
    .filter((tag): tag is string => tag !== undefined)
    .slice(0, 5)
  return {
    status: 'found',
    source: source as LookupSource,
    name,
    ...(brand !== undefined ? { brand } : {}),
    ...(quantity !== undefined ? { quantity } : {}),
    categories,
  }
}

function toResult(cached: CachedLookup): LookupResult {
  if (cached.status === 'not_found') return { status: 'not_found' }
  return {
    status: 'found',
    name: cached.name,
    ...(cached.brand !== undefined ? { brand: cached.brand } : {}),
    ...(cached.quantity !== undefined ? { quantity: cached.quantity } : {}),
    source: cached.source,
    category: shelfFor(cached.source, cached.categories),
  }
}

/** Reads the error reply out of a FunctionsHttpError (its `context` is the Response). */
async function errorBody(error: unknown): Promise<unknown> {
  const context = (error as { context?: unknown } | null)?.context
  if (context instanceof Response) {
    try {
      return await context.clone().json()
    } catch {
      return null
    }
  }
  return undefined
}

export async function lookupBarcode(
  code: string,
  deps: LookupDeps,
  { signal }: { signal?: AbortSignal } = {},
): Promise<LookupResult> {
  const valid = normaliseBarcode(code)
  if (valid === null) return { status: 'error', error: 'bad_response' }
  if (!(await deps.optedIn())) return { status: 'error', error: 'not_enabled' }
  const now = deps.now ?? (() => new Date())

  const cached = await deps.cache.get(valid, now())
  if (cached) return toResult(cached)
  if (!(await deps.signedIn())) return { status: 'error', error: 'not_signed_in' }

  let answer: { data: unknown; error: unknown }
  try {
    answer = await deps.invoke('barcode-lookup', {
      body: { code: valid },
      ...(signal ? { signal } : {}),
    })
  } catch {
    return { status: 'error', error: 'network' }
  }
  let data = answer.data
  if (answer.error) {
    const body = await errorBody(answer.error)
    if (body === undefined) return { status: 'error', error: 'network' }
    data = body
  }
  const reply = parseReply(data)
  if (reply === null) return { status: 'error', error: 'bad_response' }
  if (reply.status === 'error') {
    if (reply.reason === 'rate_limited') {
      return {
        status: 'error',
        error: 'rate_limited',
        ...(reply.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: reply.retryAfterSeconds }
          : {}),
      }
    }
    return { status: 'error', error: reply.reason === 'upstream' ? 'network' : 'bad_response' }
  }
  await deps.cache.put(valid, reply, now())
  return toResult(reply)
}

/**
 * Looks barcodes up one at a time, in the order asked, with no automatic retry. Asking for a code
 * that is already waiting or in flight gives the same answer (no second request).
 */
export function createLookupQueue(lookup: (code: string) => Promise<LookupResult>) {
  const pending = new Map<string, Promise<LookupResult>>()
  let tail: Promise<unknown> = Promise.resolve()
  return (code: string): Promise<LookupResult> => {
    const waiting = pending.get(code)
    if (waiting) return waiting
    const next = tail.then(() => lookup(code)).finally(() => pending.delete(code))
    tail = next.catch(() => {})
    pending.set(code, next)
    return next
  }
}
