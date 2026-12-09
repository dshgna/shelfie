// Reading one screenshot: the prepared JPEG (images.ts) goes to Shelfie's own ai-import edge
// function through the app's one Supabase client (client.ts), which adds the signed-in user's
// token. It runs only when the person presses Read, one picture per request. The app never
// contacts the AI provider itself. The function's reply is untrusted: checked, trimmed and
// length-limited here again, and only ever shown as text.

import type { ImportItem } from './items'

export type ReadError = 'network' | 'rate_limited' | 'unreadable' | 'unavailable' | 'bad_response'
export type ReadResult =
  { ok: true; items: ImportItem[] } | { ok: false; error: ReadError; retryAfterSeconds?: number }
export type ReadScreenshot = (jpeg: Blob) => Promise<ReadResult>

/** The Supabase client's functions.invoke, as much of it as is used here. */
export type Invoke = (
  name: 'ai-import',
  options: { body: { image: string; mediaType: 'image/jpeg' } },
) => Promise<{ data: unknown; error: unknown }>

export const MAX_ITEMS = 40
export const TEXT_LIMITS = { name: 80, brand: 60, size: 30 } as const
const MAX_COUNT = 99

// eslint-disable-next-line no-control-regex -- control characters, matched to remove them
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g

function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
}

/** The function's reply, checked again on the device. Null when it isn't the agreed shape. */
export function parseImportReply(data: unknown):
  | { status: 'ok'; items: ImportItem[] }
  | {
      status: 'error'
      reason: 'rate_limited' | 'bad_request' | 'unreadable' | 'upstream' | 'unavailable'
      retryAfterSeconds?: number
    }
  | null {
  if (typeof data !== 'object' || data === null) return null
  const reply = data as Record<string, unknown>
  if (reply.status === 'error') {
    const reason = reply.reason
    if (
      reason !== 'rate_limited' &&
      reason !== 'bad_request' &&
      reason !== 'unreadable' &&
      reason !== 'upstream' &&
      reason !== 'unavailable'
    ) {
      return null
    }
    const seconds = reply.retryAfterSeconds
    return {
      status: 'error',
      reason,
      ...(typeof seconds === 'number' && seconds > 0 && seconds <= 86400
        ? { retryAfterSeconds: Math.ceil(seconds) }
        : {}),
    }
  }
  if (reply.status !== 'ok' || !Array.isArray(reply.items)) return null
  const items: ImportItem[] = []
  for (const entry of reply.items.slice(0, MAX_ITEMS)) {
    if (typeof entry !== 'object' || entry === null) continue
    const fields = entry as Record<string, unknown>
    const name = text(fields.name, TEXT_LIMITS.name)
    if (name === '') continue
    const count = fields.count
    items.push({
      name,
      brand: text(fields.brand, TEXT_LIMITS.brand),
      size: text(fields.size, TEXT_LIMITS.size),
      count:
        typeof count === 'number' && Number.isInteger(count) && count >= 1 && count <= MAX_COUNT
          ? count
          : 1,
    })
  }
  return { status: 'ok', items }
}

/** Reads the error reply out of a FunctionsHttpError (its `context` is the Response). */
async function errorBody(error: unknown): Promise<unknown> {
  const context = (error as { context?: unknown } | null)?.context
  if (context instanceof Response) {
    try {
      return await context.clone().json()
    } catch {
      return undefined
    }
  }
  return undefined
}

/** The picture as base64, without the data: prefix. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(new Error('could not read the picture'))
    reader.readAsDataURL(blob)
  })
}

/** One screenshot: send it, check the reply. Never throws, never logs the picture or reply. */
export async function readScreenshot(
  jpeg: Blob,
  deps: { invoke: Invoke; toBase64?: (blob: Blob) => Promise<string> },
): Promise<ReadResult> {
  let image: string
  try {
    image = await (deps.toBase64 ?? blobToBase64)(jpeg)
  } catch {
    return { ok: false, error: 'unreadable' }
  }
  let answer: { data: unknown; error: unknown }
  try {
    answer = await deps.invoke('ai-import', { body: { image, mediaType: 'image/jpeg' } })
  } catch {
    return { ok: false, error: 'network' }
  }
  let data = answer.data
  if (answer.error) {
    data = await errorBody(answer.error)
    if (data === undefined) return { ok: false, error: 'network' }
  }
  const reply = parseImportReply(data)
  if (reply === null) return { ok: false, error: 'bad_response' }
  if (reply.status === 'ok') return { ok: true, items: reply.items }
  switch (reply.reason) {
    case 'rate_limited':
      return {
        ok: false,
        error: 'rate_limited',
        ...(reply.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: reply.retryAfterSeconds }
          : {}),
      }
    case 'unreadable':
      return { ok: false, error: 'unreadable' }
    case 'unavailable':
      return { ok: false, error: 'unavailable' }
    case 'upstream':
      return { ok: false, error: 'network' }
    default:
      return { ok: false, error: 'bad_response' }
  }
}
