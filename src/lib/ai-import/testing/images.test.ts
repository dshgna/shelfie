import { describe, expect, it } from 'vitest'
import { MAX_LONG_EDGE, scaledSize, sniffImageType } from '../images'

const bytes = (...values: number[]) => new Uint8Array(values)
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0))

describe('sniffImageType', () => {
  it('knows PNG, JPEG and WebP from their first bytes', () => {
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe(
      'image/png',
    )
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg')
    expect(sniffImageType(bytes(...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')))).toBe('image/webp')
  })

  it('refuses anything else, whatever its name says', () => {
    expect(sniffImageType(bytes(...ascii('GIF89a')))).toBeNull()
    expect(sniffImageType(bytes(...ascii('%PDF-1.4')))).toBeNull()
    expect(sniffImageType(bytes(...ascii('<svg xmlns')))).toBeNull()
    expect(sniffImageType(bytes(...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WAVE')))).toBeNull()
    expect(sniffImageType(bytes())).toBeNull()
  })
})

describe('scaledSize', () => {
  it('fits the long edge into the limit, keeping the shape', () => {
    expect(scaledSize(1179, 2556)).toEqual({ width: 923, height: MAX_LONG_EDGE })
    expect(scaledSize(4000, 1000)).toEqual({ width: MAX_LONG_EDGE, height: 500 })
  })

  it('never enlarges, and never goes below 1 pixel', () => {
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 })
    expect(scaledSize(10000, 1)).toEqual({ width: MAX_LONG_EDGE, height: 1 })
    expect(scaledSize(0, 0)).toEqual({ width: 1, height: 1 })
  })
})
