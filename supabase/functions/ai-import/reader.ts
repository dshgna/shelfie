export type ReaderFailureReason = 'rate_limited' | 'unreadable' | 'upstream' | 'too_large'

export class ReaderFailure extends Error {
  constructor(readonly reason: ReaderFailureReason) {
    super(reason)
    this.name = 'ReaderFailure'
  }
}

export type ReadItemsInput = { kind: 'screenshot'; image: string } | { kind: 'text'; text: string }

export interface ShelfieRawRow {
  name: unknown
  brand: unknown
  size: unknown
  count: unknown
}

export interface ReaderResult {
  rows: ShelfieRawRow[]
  usage: {
    inputTokens: number
    outputTokens: number
  }
}

export interface ShelfieReader {
  readItems(input: ReadItemsInput): Promise<ReaderResult>
}

export function rowsFromStructuredOutput(value: unknown): ShelfieRawRow[] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const rows = (value as Record<string, unknown>).rows
  if (!Array.isArray(rows)) return undefined
  return rows.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return []
    const row = entry as Record<string, unknown>
    return [{ name: row.name, brand: row.brand, size: row.size, count: row.count }]
  })
}

export function tokenCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}
