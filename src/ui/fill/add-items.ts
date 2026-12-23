// "Add each item" in Fill my shelves (design 2d): completed link reads go into an "Added so far"
// list, while typed drafts go straight through Review. Each one becomes a raw row in the reader's
// reply shape (read-orders.ts), so normRow cleans it and Review, Done and adding work unchanged.
// Nothing is saved until the person adds the rows from Review.

import type { IsoDate } from '../../domain/dates'
import { FALLBACK_SHELF, type Shelf } from '../../domain/import-rows'
import { CATEGORY_LABELS } from '../shelf-view'

/** Fewest and most of one item, as the Quantity stepper allows. */
export const MIN_HOW_MANY = 1
export const MAX_HOW_MANY = 99

export interface AddedItem {
  /** Stable within the list, for React keys. */
  key: string
  name: string
  brand: string
  size: string
  count: number
  packSize?: number
  boughtAt: IsoDate
  shelf: Shelf
  /** The cleaned shop page that should open from Shop now. */
  link?: string
  /** Shelfie suggested the shelf from the name, or the person picked it: no need to check it. */
  sure: boolean
}

/** "Step 3 · Toner" is "Toner"; groups without a step number are unchanged. */
export function shortGroup(group: string): string {
  return group.replace(/^Step \d+ · /, '')
}

/** "Skincare › Toner", as the shelf chips and the list show a shelf. */
export function shelfLabel(shelf: Shelf): string {
  return `${CATEGORY_LABELS[shelf.category]} › ${shortGroup(shelf.group)}`
}

/** The list's second line: "Fernleaf · 200 ml · ×2 · Skincare › Toner", skipping blanks. */
export function detailLine(item: AddedItem): string {
  return [
    item.brand.trim(),
    item.size.trim(),
    item.packSize === undefined ? `×${item.count}` : `${item.count} packs of ${item.packSize}`,
    shelfLabel(item.shelf),
  ]
    .filter((part) => part !== '')
    .join(' · ')
}

/** The shelf an item goes on when the name suggests none and the person picked none. */
export const UNSURE_SHELF: Shelf = { ...FALLBACK_SHELF }

/** One added item as a raw row for rowsFromReply. An unsure shelf is flagged for Review. */
export function rawRow(item: AddedItem, today: IsoDate): Record<string, unknown> {
  return {
    name: item.name.trim(),
    brand: item.brand.trim(),
    size: item.size.trim(),
    count: item.count,
    ...(item.packSize !== undefined ? { packSize: item.packSize } : {}),
    date: item.boughtAt || today,
    status: 'delivered',
    ...(item.link ? { link: item.link } : {}),
    cat: item.shelf.category,
    sub: item.shelf.group,
    confidence: item.sure ? 'high' : 'low',
    ...(item.sure ? {} : { note: "I'm not sure which shelf this goes on." }),
  }
}

/** Keeps Quantity between 1 and 99, whole. */
export function clampHowMany(value: number): number {
  if (!Number.isFinite(value)) return MIN_HOW_MANY
  return Math.min(MAX_HOW_MANY, Math.max(MIN_HOW_MANY, Math.round(value)))
}
