// The Done step's "Where everything went": what was saved, grouped by shelf ("Shelf › Subcategory"),
// in the order the shelves first appear. Pure, so it is unit tested (testing/done.test.ts).

import type { Category, Group, Item } from '../../domain/item'
import { CATEGORY_LABELS } from '../shelf-view'

/** One item saved by Add N to my shelves, with what Undo all needs to put things back. */
export interface SavedAddition {
  id: string
  name: string
  brand: string
  unit: string
  category: Category
  group: Group
  /** How many were bought: the "+N". */
  count: number
  /** The item as it was before, when this topped up an item already on the shelves. */
  before?: Item
}

export interface DoneGroup {
  shelf: string
  items: SavedAddition[]
}

export function shelfLabel(category: Category, group: Group): string {
  return `${CATEGORY_LABELS[category]} › ${group}`
}

export function doneGroups(saved: readonly SavedAddition[]): DoneGroup[] {
  const groups = new Map<string, SavedAddition[]>()
  for (const item of saved) {
    const shelf = shelfLabel(item.category, item.group)
    groups.set(shelf, [...(groups.get(shelf) ?? []), item])
  }
  return [...groups].map(([shelf, items]) => ({ shelf, items }))
}

/** "6 items on your shelves" (web: "6 Items on Your Shelves"). */
export function doneTitle(count: number, wide: boolean): string {
  const items = count === 1 ? 'item' : 'items'
  return wide
    ? `${count} ${items === 'item' ? 'Item' : 'Items'} on Your Shelves`
    : `${count} ${items} on your shelves`
}

/**
 * The line under the title: gifts and returns left off ("1 marked as gift or return, so I left it
 * off."), led by "From 2 orders." when the number of orders is known (then "1 was marked..."),
 * and any saves that failed.
 */
export function doneNote(leftOff: number, failed: number, orders?: number): string {
  const parts: string[] = []
  const fromOrders = orders !== undefined && orders > 0
  if (fromOrders) parts.push(`From ${orders} order${orders === 1 ? '' : 's'}.`)
  if (leftOff > 0) {
    const verb = fromOrders ? (leftOff === 1 ? ' was' : ' were') : ''
    const them = leftOff === 1 ? 'it' : 'them'
    parts.push(`${leftOff}${verb} marked as gift or return, so I left ${them} off.`)
  }
  if (failed > 0) parts.push(`${failed} couldn't be added; try those again.`)
  return parts.join(' ')
}
