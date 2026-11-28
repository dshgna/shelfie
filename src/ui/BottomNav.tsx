// The phone's bottom bar (home page design, 28 Nov 2026): Shelves, Shopping (with how many to
// buy), Fill shelves (opens Fill my shelves) and More (the account menu, until the account design
// arrives). Hidden from md up, where the header and the page tabs do these jobs. 44px targets,
// padded for the home bar.

import { Button } from 'react-aria-components'
import { AccountMenu } from './account/AccountMenu'

const ICON =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'
const ITEM =
  'relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

type Page = 'inventory' | 'shopping'

function ShelfIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={ICON}>
      <path d="M4 4v16M20 4v16M4 11h16M4 19h16M8 7v4M12 7v4M9 15v4M14 15v4" />
    </svg>
  )
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={ICON}>
      <path d="M3 4h2.5l2.2 11h10.6l2-8H6.4" />
      <circle cx="9.5" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={ICON}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function BottomNav({
  page,
  toBuy,
  onPage,
  onFill,
  onOpenAccount,
}: {
  page: Page
  toBuy: number
  onPage: (page: Page) => void
  onFill: () => void
  onOpenAccount: () => void
}) {
  const item = (selected: boolean) =>
    `${ITEM} ${selected ? 'text-sprout-deep' : 'text-muted hover:text-ink'}`
  return (
    <nav
      aria-label="Main"
      className="flex flex-none items-stretch gap-1 border-t border-line bg-surface px-2 pt-1.5 pb-1.5 safe-bottom md:hidden"
    >
      <Button
        aria-current={page === 'inventory' ? 'page' : undefined}
        onPress={() => onPage('inventory')}
        className={item(page === 'inventory')}
      >
        <span
          className={`grid h-7 w-12 place-items-center rounded-full ${page === 'inventory' ? 'bg-eu-20' : ''}`}
        >
          <ShelfIcon />
        </span>
        Shelves
      </Button>
      <Button
        aria-current={page === 'shopping' ? 'page' : undefined}
        onPress={() => onPage('shopping')}
        className={item(page === 'shopping')}
      >
        <span
          className={`relative grid h-7 w-12 place-items-center rounded-full ${page === 'shopping' ? 'bg-eu-20' : ''}`}
        >
          <CartIcon />
          {toBuy > 0 && (
            <span className="absolute -top-1.5 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-warn px-1 text-[11px] font-bold text-surface">
              {toBuy}
              <span className="sr-only"> to buy</span>
            </span>
          )}
        </span>
        Shopping
      </Button>
      <Button onPress={onFill} className={item(false)}>
        <span className="grid h-7 w-12 place-items-center">
          <PlusIcon />
        </span>
        Fill shelves
      </Button>
      <AccountMenu onOpenAccount={onOpenAccount} variant="nav" />
    </nav>
  )
}
