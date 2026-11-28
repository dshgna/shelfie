// "Up Next" beside the summary on the web (home page design, 28 Nov 2026): the items that need
// you soonest, each with its one status chip. Expired and out of stock come first, then the rest
// that need restocking or using up. Hidden when nothing needs attention.

import type { IsoDate } from '../domain/dates'
import type { Item } from '../domain/item'
import { needsExpiry, needsRestock } from '../domain/status'
import { StatusChip } from './StatusChip'
import { statusLabel } from './status-label'

export const UP_NEXT_COUNT = 3

/** The items for Up Next: those needing attention, the most urgent (tone 'bad') first. */
export function upNext(items: readonly Item[], today: IsoDate, count = UP_NEXT_COUNT): Item[] {
  return items
    .filter((item) => needsRestock(item, today) || needsExpiry(item, today))
    .map((item) => ({ item, label: statusLabel(item, today) }))
    .sort(
      (a, b) =>
        Number(b.label.tone === 'bad') - Number(a.label.tone === 'bad') ||
        a.item.name.localeCompare(b.item.name),
    )
    .slice(0, count)
    .map(({ item }) => item)
}

export function UpNext({ items, today }: { items: readonly Item[]; today: IsoDate }) {
  const next = upNext(items, today)
  if (next.length === 0) return null
  return (
    <section
      aria-labelledby="up-next-heading"
      className="hidden flex-col rounded-3xl border border-line bg-surface px-5 py-4 lg:flex"
    >
      <h2
        id="up-next-heading"
        className="m-0 border-b border-line pb-2.5 font-display text-xl font-semibold"
      >
        Up Next
      </h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {next.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0"
          >
            <span className="min-w-0 truncate font-semibold text-ink">{item.name}</span>
            <StatusChip label={statusLabel(item, today)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
