// What the ai-import function reads from a screenshot, and how it becomes rows for Review. The
// function reports only name, brand, size and count: shelves are picked here, on the device, from
// the name (suggestShelves in src/domain), so nothing about the person's shelves is ever sent.
// The rows use the order reader's raw shape (src/ui/fill/read-orders.ts), so normRow cleans them
// and Review, Done and adding work on them unchanged.

import type { IsoDate } from '../../domain/dates'
import { FALLBACK_SHELF } from '../../domain/import-rows'
import { suggestShelves } from '../../domain/shelf-suggest'

export interface ImportItem {
  name: string
  brand: string
  size: string
  count: number
}

/** Each item as a raw row: the suggested shelf, or the fallback shelf flagged for Review. */
export function rowsFromItems(
  items: readonly ImportItem[],
  today: IsoDate,
): Record<string, unknown>[] {
  return items.map((item) => {
    const [first, second] = suggestShelves(item.name)
    const shelf = first ?? FALLBACK_SHELF
    return {
      name: item.name,
      brand: item.brand,
      size: item.size,
      count: item.count,
      date: today,
      status: 'delivered',
      cat: shelf.category,
      sub: shelf.group,
      confidence: first ? 'high' : 'low',
      ...(first ? {} : { note: "I'm not sure which shelf this goes on." }),
      ...(second ? { alts: [{ cat: second.category, sub: second.group }] } : {}),
    }
  })
}
