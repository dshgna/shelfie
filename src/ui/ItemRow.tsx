import { Button } from 'react-aria-components'
import type { IsoDate } from '../domain/dates'
import type { Item } from '../domain/item'
import { needsRestock, stockLeft } from '../domain/status'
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
  const packShare = item.packSize === undefined ? undefined : stockLeft(item, today)
  const packLabel =
    item.packSize === undefined
      ? undefined
      : item.quantity === 1
        ? `Pack of ${item.packSize}`
        : `${item.quantity} packs of ${item.packSize}`
  return (
    <li
      data-item-id={item.id}
      className="relative flex min-w-0 flex-col gap-1.5 rounded-2xl border border-line bg-surface p-3.5 hover:bg-surface-2"
    >
      <Button
        aria-label={`Edit ${item.name}`}
        onPress={() => onOpen(item)}
        className="absolute top-1 right-1 z-10 grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          className="fill-none stroke-current [stroke-width:1.5] [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="m10.5 2.5 3 3M2 14l3.2-.7L13.5 5a2.1 2.1 0 0 0-3-3L2.7 9.8 2 14Z" />
        </svg>
      </Button>
      {eyebrow && <p className="m-0 text-xs font-semibold text-muted">{eyebrow}</p>}
      <div className="flex items-center gap-3.5">
        <span className="relative h-12 w-10 flex-none">
          <img
            src={containerIcon(item.unit, low)}
            alt=""
            width={40}
            height={48}
            className="h-12 w-10"
          />
          {packShare !== undefined && (
            <svg aria-hidden="true" viewBox="0 0 40 48" className="absolute inset-0 h-12 w-10">
              <rect
                x="14"
                y="26.5"
                width="12"
                height="5"
                rx="2.5"
                className="fill-current text-line"
              />
              <rect
                x="14"
                y="26.5"
                width={12 * packShare}
                height="5"
                rx="2.5"
                className={`fill-current ${low ? 'text-danger' : 'text-accent'}`}
              />
            </svg>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          {/* The button's ::after stretches over the card, so the whole card opens the item. */}
          <Button
            aria-label={`Open ${item.name} to edit`}
            onPress={() => onOpen(item)}
            className="max-w-full min-w-0 text-left text-base leading-tight font-semibold text-ink outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent"
          >
            <span className="block truncate">{item.name}</span>
          </Button>
          {packLabel && <span className="max-w-full truncate text-sm text-muted">{packLabel}</span>}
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
