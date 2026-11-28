// Scanned barcodes as rows for Review, in the same raw shape the order reader's reply uses
// (read-orders.ts), so rowsFromReply, normRow and the Review step are reused unchanged. Nothing is
// saved until the person adds the rows from Review.
//
// A product that was found and whose shelf is clear comes in with confidence 'high'. Anything
// else (not found, not looked up, or no clear shelf) comes in with confidence 'low', so Review
// lists it under "To check", and a note says what to do.

import type { IsoDate } from '../../domain/dates'
import type { LookupResult } from './lookup'

export interface ScannedCode {
  code: string
  /** How many times it was scanned this session. */
  count: number
  /** The lookup's answer; undefined while waiting or when lookups are off. */
  result?: LookupResult
}

/** The placeholder name for a barcode that hasn't been named yet. */
export function placeholderName(code: string): string {
  return `Barcode ${code}`
}

export function rowFromScan(scan: ScannedCode, today: IsoDate): Record<string, unknown> {
  const found = scan.result?.status === 'found' ? scan.result : undefined
  if (!found) {
    return {
      name: placeholderName(scan.code),
      count: scan.count,
      date: today,
      status: 'delivered',
      confidence: 'low',
      cat: 'household',
      sub: 'Other',
      note:
        scan.result?.status === 'not_found'
          ? 'Not found online. Give it a name and a shelf.'
          : 'Not looked up. Give it a name and a shelf.',
    }
  }
  return {
    name: found.name,
    ...(found.brand !== undefined ? { brand: found.brand } : {}),
    ...(found.quantity !== undefined ? { size: found.quantity } : {}),
    count: scan.count,
    date: today,
    status: 'delivered',
    confidence: found.category.sure ? 'high' : 'low',
    cat: found.category.category,
    sub: found.category.group,
    ...(found.category.sure ? {} : { note: "I'm not sure which shelf this goes on." }),
  }
}
