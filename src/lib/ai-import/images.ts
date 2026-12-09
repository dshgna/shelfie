// Screenshots for Upload screenshots, made ready to send. Everything here runs on the device.
//
// 1. The file type is checked from the file's first bytes (PNG, JPEG or WebP), not from its name
//    or the type the browser reports. Anything else is left out before it is opened.
// 2. The picture is drawn onto a canvas at most MAX_LONG_EDGE pixels on its long edge (never
//    larger than it was) and re-saved as JPEG. A canvas keeps only pixels, so the new file has no
//    location, camera or other metadata from the original.
// 3. A small thumbnail (an ImageBitmap) is made for the screen; the page draws it on a canvas, so
//    no image URL is needed (the app's CSP allows images from its own origin only).
// The original file is not kept. Pictures stay in memory only and are never logged or stored.

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export type AcceptedType = (typeof ACCEPTED_TYPES)[number]
/** The most screenshots on the screen at once. */
export const MAX_SCREENSHOTS = 10
/** Long edge of the picture sent: legible receipt text, well under the provider's limits. */
export const MAX_LONG_EDGE = 2000
/** JPEG quality: high enough that small text stays sharp. */
export const JPEG_QUALITY = 0.85
export const THUMB_WIDTH = 240
/** A file bigger than this is not opened at all. */
export const MAX_FILE_BYTES = 30 * 1024 * 1024

/** The file's real type from its first bytes, or null when it isn't PNG, JPEG or WebP. */
export function sniffImageType(bytes: Uint8Array): AcceptedType | null {
  const starts = (...values: number[]) => values.every((value, i) => bytes[i] === value)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to))
  if (bytes.length >= 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** The size to draw at: the long edge at most `maxEdge`, never enlarged, at least 1 by 1. */
export function scaledSize(
  width: number,
  height: number,
  maxEdge = MAX_LONG_EDGE,
): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export interface PreparedScreenshot {
  /** The JPEG to send. */
  jpeg: Blob
  width: number
  height: number
  /** For the screen; null where the browser can't make one. */
  thumb: ImageBitmap | null
}

export type PrepareError = 'not_an_image' | 'too_big' | 'unreadable'
export type PrepareResult =
  { ok: true; picture: PreparedScreenshot } | { ok: false; error: PrepareError }
export type Prepare = (file: File) => Promise<PrepareResult>

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
}

/** The browser's version: type check, scale, re-save as JPEG, thumbnail. */
export const prepareScreenshot: Prepare = async (file) => {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: 'too_big' }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (sniffImageType(head) === null) return { ok: false, error: 'not_an_image' }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return { ok: false, error: 'unreadable' }
  }
  try {
    const { width, height } = scaledSize(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return { ok: false, error: 'unreadable' }
    // JPEG has no transparency: a see-through screenshot goes on plain white, not black. This is
    // the picture's own background, not a colour of the app.
    context.fillStyle = 'white'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    const jpeg = await toJpeg(canvas)

    const thumbSize = scaledSize(width, height, THUMB_WIDTH * 2)
    const small = document.createElement('canvas')
    small.width = thumbSize.width
    small.height = thumbSize.height
    small.getContext('2d')?.drawImage(canvas, 0, 0, thumbSize.width, thumbSize.height)
    const thumb = await createImageBitmap(small).catch(() => null)
    // Let the canvases go.
    canvas.width = 0
    small.width = 0
    if (!jpeg) return { ok: false, error: 'unreadable' }
    return { ok: true, picture: { jpeg, width, height, thumb } }
  } finally {
    bitmap.close()
  }
}
