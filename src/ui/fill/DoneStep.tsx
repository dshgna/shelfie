// Done (design canvas "C · Done", phone and web, 28 Nov 2026): the party jar with confetti (none
// with reduced motion), "N items on your shelves", a note about anything left off, and "Where
// everything went", grouped by shelf. Phone: See my shelves, then Fill more and Undo all side by
// side. Web: the jar, title, note and buttons on the left, Where Everything Went on the right in
// two columns. (The design's "Get greener suggestions" card is not built yet.) When Add each item
// was ticked with other methods on the web, "Next: Add each item" comes first (8 Dec 2026).

import type { RefObject } from 'react'
import { Button } from 'react-aria-components'
import { containerIcon } from '../containerIcons'
import { BUTTON, FOCUS, SECONDARY } from '../fields'
import { Mascot } from '../Mascot'
import { doneGroups, doneTitle, type SavedAddition } from './done'

const PRIMARY = `${BUTTON} border-accent bg-accent text-surface hover:opacity-90 data-disabled:opacity-50`

const ICON =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

/** Paper confetti in the palette's colours, still (no animation), hidden with reduced motion. */
const CONFETTI: readonly [string, number, number, number][] = [
  ['bg-coral/60', 8, 4, -24],
  ['bg-yellow', 26, 22, 18],
  ['bg-accent', 40, 12, -12],
  ['bg-coral', 62, 6, 30],
  ['bg-yellow/70', 76, 26, -20],
  ['bg-sprout', 88, 14, 12],
  ['bg-wood', 18, 40, 40],
  ['bg-accent/70', 70, 44, -36],
]

function PartyJar({ wide }: { wide: boolean }) {
  return (
    <div className={`relative mx-auto ${wide ? 'w-[285px]' : 'w-[200px]'}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
        {CONFETTI.map(([colour, left, top, turn]) => (
          <span
            key={`${left}-${top}`}
            className={`absolute h-1.5 w-3 rounded-[2px] ${colour}`}
            style={{ left: `${left}%`, top: `${top}%`, transform: `rotate(${turn}deg)` }}
          />
        ))}
      </div>
      <Mascot
        mood="party"
        gauge={90}
        onLedge
        className={`relative mx-auto ${wide ? 'w-[150px]' : 'w-[104px]'}`}
      />
    </div>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={ICON}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={ICON}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 010 12h-3" />
    </svg>
  )
}

function WhereEverythingWent({ saved, wide }: { saved: readonly SavedAddition[]; wide: boolean }) {
  const groups = doneGroups(saved)
  return (
    <section aria-labelledby="where-heading" className="flex min-h-0 flex-col gap-3">
      <h4
        id="where-heading"
        className={wide ? 'm-0 font-display text-[22px] font-semibold' : 'sr-only'}
      >
        {wide ? 'Where Everything Went' : 'Where everything went'}
      </h4>
      <div className={wide ? 'grid grid-cols-2 gap-x-8 gap-y-5' : 'flex flex-col gap-4'}>
        {groups.map((group) => (
          <div key={group.shelf} className="flex flex-col gap-2">
            <h5 className="m-0 text-[15px] font-bold text-ink">{group.shelf}</h5>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <img
                    src={containerIcon(item.unit, false)}
                    alt=""
                    width={24}
                    height={30}
                    className="h-[30px] w-6 flex-none"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold text-ink">{item.name}</span>
                    <span className="text-sm text-muted">
                      {item.before ? 'topped up' : item.brand}
                    </span>
                  </span>
                  <span className="font-bold text-sprout-deep">+{item.count}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export function DoneStep({
  saved,
  note,
  wide,
  headingRef,
  onSeeShelves,
  onFillMore,
  onUndoAll,
  undoing,
  next,
}: {
  saved: readonly SavedAddition[]
  note: string
  wide: boolean
  headingRef: RefObject<HTMLHeadingElement | null>
  onSeeShelves: () => void
  onFillMore: () => void
  onUndoAll: () => void
  undoing: boolean
  /** A ticked method still to do ("Next: Add each item"): it becomes the main button. */
  next?: { label: string; onPress: () => void }
}) {
  const title = doneTitle(saved.length, wide)
  const heading = (
    <h3
      ref={headingRef}
      tabIndex={-1}
      className={`m-0 text-center font-display font-semibold outline-none ${wide ? 'text-[34px]' : 'text-[26px]'}`}
    >
      {title}
    </h3>
  )
  const noteLine = note && (
    <p role="status" className="m-0 text-center text-[15px] text-muted">
      {note}
    </p>
  )

  if (wide) {
    return (
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-10 rounded-3xl border border-line bg-surface p-8">
        <div className="flex flex-col items-center gap-4">
          <PartyJar wide />
          {heading}
          {noteLine}
          <div className="flex flex-wrap justify-center gap-2.5">
            {next && (
              <Button onPress={next.onPress} className={PRIMARY}>
                {next.label}
              </Button>
            )}
            <Button onPress={onSeeShelves} className={next ? SECONDARY : PRIMARY}>
              See my shelves
            </Button>
            <Button onPress={onFillMore} className={SECONDARY}>
              <PlusIcon />
              Fill more
            </Button>
          </div>
          {saved.length > 0 && (
            <Button
              onPress={onUndoAll}
              isDisabled={undoing}
              className={`inline-flex min-h-[44px] items-center font-semibold text-accent underline underline-offset-2 data-disabled:opacity-50 ${FOCUS}`}
            >
              Undo all {saved.length}
            </Button>
          )}
        </div>
        <WhereEverythingWent saved={saved} wide />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PartyJar wide={false} />
      {heading}
      {noteLine}
      {saved.length > 0 && (
        <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-line bg-surface p-3.5">
          <WhereEverythingWent saved={saved} wide={false} />
        </div>
      )}
      <div className="flex flex-none flex-col gap-2 pt-1">
        {next && (
          <Button onPress={next.onPress} className={`${PRIMARY} min-h-[52px] w-full`}>
            {next.label}
          </Button>
        )}
        <Button
          onPress={onSeeShelves}
          className={`${next ? SECONDARY : PRIMARY} min-h-[52px] w-full`}
        >
          See my shelves
        </Button>
        <div className="flex gap-2">
          <Button onPress={onFillMore} className={`${SECONDARY} min-h-[52px] flex-1`}>
            <PlusIcon />
            Fill more
          </Button>
          <Button
            onPress={onUndoAll}
            isDisabled={undoing || saved.length === 0}
            className={`${SECONDARY} min-h-[52px] flex-1`}
          >
            <UndoIcon />
            Undo all
          </Button>
        </div>
      </div>
    </div>
  )
}
