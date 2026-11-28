// First run (owner, 28 Nov 2026): when the app starts with a signed-in account whose shelves are
// empty, Fill my shelves is the first thing they see. The check runs once, as soon as the items
// have loaded (useItems' `loaded`); after that only the person opens or closes it, so closing it,
// or emptying the shelves later in the same session, never reopens it. The next app start or
// sign-in checks again.

import { useEffect, useState } from 'react'

/** null while the items are still loading; then whether Fill my shelves opens by itself. */
export function firstRunOpens(loaded: boolean, itemCount: number): boolean | null {
  return loaded ? itemCount === 0 : null
}

/**
 * Whether Fill my shelves is open, and a setter. Before the first load it is closed (the caller
 * shows Loading); on the first render after loading it is already open on empty shelves, so the
 * empty Shelves screen never flashes first.
 */
export function useFirstRunFill(
  loaded: boolean,
  itemCount: number,
): [open: boolean, setOpen: (open: boolean) => void] {
  // null: the first-run check hasn't been decided yet.
  const [open, setOpen] = useState<boolean | null>(null)
  const decided = open ?? firstRunOpens(loaded, itemCount)
  useEffect(() => {
    if (open === null && decided !== null) setOpen(decided)
  }, [open, decided])
  return [decided ?? false, setOpen]
}
