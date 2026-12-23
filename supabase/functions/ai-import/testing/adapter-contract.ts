import { describe, expect, it, vi } from 'vitest'
import type { ShelfieReader } from '../reader'

export interface ReaderContractFixtures {
  success: unknown
  unreadable: unknown
  usage: { inputTokens: number; outputTokens: number }
  row: { name: string; brand: string; size: string; count: number }
}

export function testReaderContract(
  name: string,
  createReader: (fetcher: typeof fetch) => ShelfieReader,
  fixtures: ReaderContractFixtures,
) {
  describe(`${name} reader contract`, () => {
    it('returns Shelfie raw rows and the common usage fields', async () => {
      const fetcher: typeof fetch = vi.fn(async () => Response.json(fixtures.success))
      const reader = createReader(fetcher)
      const result = await reader.readItems({
        kind: 'text',
        text: 'Invented public product page says Meadow Soap, 250 ml.',
      })
      expect(result).toEqual({ rows: [fixtures.row], usage: fixtures.usage })
      expect(Object.keys(result.rows[0] ?? {}).sort()).toEqual(['brand', 'count', 'name', 'size'])
      expect(Object.keys(result.usage).sort()).toEqual(['inputTokens', 'outputTokens'])
    })

    it.each([
      [429, 'rate_limited'],
      [413, 'too_large'],
      [502, 'upstream'],
    ] as const)('maps provider HTTP %i to %s', async (status, reason) => {
      const fetcher: typeof fetch = vi.fn(async () => new Response(null, { status }))
      const reader = createReader(fetcher)
      await expect(
        reader.readItems({ kind: 'text', text: 'Invented product page' }),
      ).rejects.toMatchObject({ reason })
    })

    it('returns unreadable for an unusable saved reply', async () => {
      const fetcher: typeof fetch = vi.fn(async () => Response.json(fixtures.unreadable))
      const reader = createReader(fetcher)
      await expect(
        reader.readItems({ kind: 'text', text: 'Invented product page' }),
      ).rejects.toMatchObject({ reason: 'unreadable' })
    })

    it('maps transport failures to upstream', async () => {
      const fetcher: typeof fetch = vi.fn(async () => {
        throw new Error('invented private transport detail')
      })
      const reader = createReader(fetcher)
      await expect(
        reader.readItems({ kind: 'text', text: 'Invented product page' }),
      ).rejects.toMatchObject({ reason: 'upstream' })
    })
  })
}
