// Reading scans (receipt or barcode pictures) into item rows. FOR NOW THIS IS A MOCK: it never
// sends anything anywhere and returns the same invented rows as readOrders (read-orders.ts),
// whatever was scanned, in the same ReadOrdersReply shape, so Review works on them unchanged.
//
// Step 7 replaces it for receipts with a call to the AI import edge function: the pictures are
// sent only when the person presses Done on the scan screen, each time, and only the items found
// are kept. For barcodes, native ML Kit barcode reading in the phone app replaces it. Barcodes are
// not decoded yet: a barcode scan is just a picture handed to readScans.
//
// The pictures stay in memory only (Blobs held by FillDialog): never written to disk or
// IndexedDB, never uploaded, and dropped when the dialog closes or after Review.

import { startOfToday } from '../../domain/dates'
import { exampleRows, type ReadOrdersReply } from './read-orders'

export type ScanKind = 'receipt' | 'barcode'

/** The items found in the scanned pictures. Mock: no fetch, no network. */
export async function readScans(images: readonly Blob[], kind: ScanKind): Promise<ReadOrdersReply> {
  void images
  void kind
  return { rows: exampleRows(startOfToday(new Date())) }
}
