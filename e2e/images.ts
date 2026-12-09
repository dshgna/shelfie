import { crc32, deflateSync } from 'node:zlib'

// Invented test pictures for Upload screenshots, made in Node: a plain PNG of any size (grey
// stripes on white, like lines of text), and helpers to read a JPEG's size and look for metadata
// in what the app sent. No real screenshots, no personal data.

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

/** A width x height RGB PNG: white with a grey stripe every 24 rows. */
export function stripedPng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // RGB
  const row = width * 3 + 1
  const raw = Buffer.alloc(row * height, 0xff)
  for (let y = 0; y < height; y += 1) {
    raw[y * row] = 0 // no filter
    if (y % 24 < 6) raw.fill(0x88, y * row + 1 + width * 0.3, y * row + 1 + width * 2.4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** A JPEG's width and height, from its start-of-frame marker. */
export function jpegSize(jpeg: Buffer): { width: number; height: number } {
  let at = 2
  while (at < jpeg.length) {
    if (jpeg[at] !== 0xff) throw new Error('not a JPEG marker')
    const marker = jpeg[at + 1] ?? 0
    const length = jpeg.readUInt16BE(at + 2)
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: jpeg.readUInt16BE(at + 5), width: jpeg.readUInt16BE(at + 7) }
    }
    at += 2 + length
  }
  throw new Error('no frame in the JPEG')
}

/**
 * An APP1 Exif segment with an invented location in it, to put right after a JPEG's first two
 * bytes: a minimal TIFF header with no entries, then the text "GPSLatitude 51.5 invented".
 */
export function exifSegment(): Buffer {
  const payload = Buffer.concat([
    Buffer.from('Exif\0\0', 'binary'),
    Buffer.from([
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]),
    Buffer.from('GPSLatitude 51.5 invented', 'ascii'),
  ])
  const length = Buffer.alloc(2)
  length.writeUInt16BE(payload.length + 2)
  return Buffer.concat([Buffer.from([0xff, 0xe1]), length, payload])
}

/** The JPEG with exifSegment() added after its start marker. */
export function withExif(jpeg: Buffer): Buffer {
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(), jpeg.subarray(2)])
}
