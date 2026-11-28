import { Button } from 'react-aria-components'
import type { IsoDate } from '../domain/dates'
import type { Item } from '../domain/item'
import { needsRestock } from '../domain/status'
import { containerIcon } from './containerIcons'
import { StatusChip } from './StatusChip'
import { statusLabel } from './status-label'

interface ItemRowProps {
  item: Item
  today: IsoDate
  onOpen: (item: Item) => void
  /** A label above the card, such as the routine step it is on. */
  eyebrow?: string
}

/**
 * One item card (home page design, 28 Nov 2026): an optional label above (its step or group), its
 * little jar, name, brand and one status chip. The whole card opens it in the item editor, which
 * is where the stock is changed (no more and fewer buttons on the card).
 */
export function ItemRow({ item, today, onOpen, eyebrow }: ItemRowProps) {
  const low = needsRestock(item, today)
  return (
    <li
      data-item-id={item.id}
      className="relative flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-surface p-3.5 hover:bg-surface-2"
    >
      {eyebrow && <p className="m-0 text-xs font-semibold text-muted">{eyebrow}</p>}
      <div className="flex items-center gap-3.5">
        <img
          src={containerIcon(item.unit, low)}
          alt=""
          width={40}
          height={48}
          className="h-12 w-10 flex-none"
        />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          {/* The button's ::after stretches over the card, so the whole card opens the item. */}
          <Button
            aria-label={`Open ${item.name} to edit`}
            onPress={() => onOpen(item)}
            className="max-w-full min-w-0 text-left text-base leading-tight font-semibold text-ink outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
          >
            <span className="block truncate">{item.name}</span>
          </Button>
          {item.brand && (
            <span className="max-w-full truncate text-sm text-muted">{item.brand}</span>
          )}
          <span className="relative">
            <StatusChip label={statusLabel(item, today)} />
          </span>
        </div>
      </div>
    </li>
  )
}
