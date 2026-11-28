import { useId } from 'react'
import type { IsoDate } from '../domain/dates'
import type { Group, Item } from '../domain/item'
import { ROUTINE_STEPS, type Routine } from '../domain/routine'
import { ItemRow } from './ItemRow'
import type { CategoryShelves } from './shelf-view'

export interface RoutineOptions {
  /** The routine for every item, from routineFor (the counts ignore filters, as in the prototype). */
  routine: Routine
  /** Search or a filter is on: steps with no matching item are left out. */
  filtersActive: boolean
  /** The section tab shows skincare at all. */
  visible: boolean
}

interface ShelvesProps {
  categories: readonly CategoryShelves[]
  /** True when there are no items at all, not just none that match. */
  empty: boolean
  today: IsoDate
  onOpen: (item: Item) => void
  routine: RoutineOptions
}

/** Cards: one column on the phone, two from md, four from lg (home page design, 28 Nov 2026). */
const GRID = 'm-0 grid list-none grid-cols-1 gap-2.5 p-0 md:grid-cols-2 lg:grid-cols-4'

/** "Step 4 · Essence" as "Step 4, Essence". */
const stepName = (group: Group) => group.replace(' · ', ', ')

/** The web's line under Skincare Routine: how many steps, and which one is missing. */
export function routineSummary(covered: number, total: number, missing: readonly Group[]): string {
  if (covered === total) return `All ${total} steps stocked. Glow mode on!`
  const stocked = `${covered} of ${total} steps stocked.`
  if (missing.length === 1 && missing[0] !== undefined) {
    return `${stocked} ${stepName(missing[0])}, is missing.`
  }
  return `${stocked} ${missing.length} steps are missing.`
}

/**
 * The skincare routine, in place of the plain Skincare category: each step in order with its
 * items (each labelled with its step), then skincare items on no step. An empty step has no card
 * (the 28 Nov design names it in the line under the heading instead). Ported from the
 * prototype's routineHtml.
 */
function RoutineSection({
  options,
  shown,
  today,
  onOpen,
}: {
  options: RoutineOptions
  /** The skincare items that match search and filters, in the order to show them. */
  shown: readonly Item[]
  today: IsoDate
  onOpen: ShelvesProps['onOpen']
}) {
  const headingId = useId()
  const { routine } = options
  const total = ROUTINE_STEPS.length
  const order = new Map(shown.map((item, index) => [item.id, index]))
  const visibleOf = (items: readonly Item[]) =>
    items
      .filter((item) => order.has(item.id))
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  const missing = routine.steps.filter((step) => step.items.length === 0).map((step) => step.group)

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 md:justify-start">
        <h2 id={headingId} className="m-0 font-display text-xl font-semibold md:text-[24px]">
          <span className="md:hidden">Skincare routine</span>
          <span className="hidden md:inline">Skincare Routine</span>
        </h2>
        <p className="m-0 text-sm text-muted md:hidden">
          {routine.covered} of {total} steps
        </p>
        <p className="m-0 hidden text-[15px] text-muted md:block">
          {routineSummary(routine.covered, total, missing)}
        </p>
      </div>
      <ul className={GRID}>
        {routine.steps.flatMap((step) =>
          visibleOf(step.items).map((item) => (
            <ItemRow key={item.id} item={item} today={today} onOpen={onOpen} eyebrow={step.group} />
          )),
        )}
        {visibleOf(routine.extras).map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            today={today}
            onOpen={onOpen}
            eyebrow={item.group || 'Other'}
          />
        ))}
      </ul>
    </section>
  )
}

/**
 * A category: its heading, then every item in one grid, each card labelled with its group (the
 * 28 Nov design: "sub-groups are labels on each card, so cards flow with no gaps").
 */
function CategorySection({
  category,
  today,
  onOpen,
}: {
  category: CategoryShelves
  today: IsoDate
  onOpen: ShelvesProps['onOpen']
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="m-0 font-display text-xl font-semibold md:text-[24px]">
        {category.label}
      </h2>
      <ul className={GRID}>
        {category.shelves.flatMap((shelf) =>
          shelf.items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              today={today}
              onOpen={onOpen}
              eyebrow={shelf.group}
            />
          )),
        )}
      </ul>
    </section>
  )
}

/** Items grouped by category, then by shelf. Headings sit on the page: no wooden ledges. */
export function Shelves({ categories, empty, today, onOpen, routine }: ShelvesProps) {
  if (empty) {
    return (
      <p className="text-muted">
        A blank shelf! Use Fill my shelves to add what you bought and Shelfie will sort it onto your
        shelves.
      </p>
    )
  }
  const skincare = categories.find((category) => category.category === 'skincare')
  // Unfiltered, the routine shows even with no skincare items, so its gaps can be filled.
  const showRoutine = routine.visible && (skincare !== undefined || !routine.filtersActive)
  if (categories.length === 0 && !showRoutine) {
    return <p className="text-muted">Nothing matches those filters. Try loosening them a little.</p>
  }
  const shownSkincare = skincare?.shelves.flatMap((shelf) => shelf.items) ?? []
  return (
    <div className="flex flex-col gap-6">
      {showRoutine && (
        <RoutineSection options={routine} shown={shownSkincare} today={today} onOpen={onOpen} />
      )}
      {categories
        .filter((category) => category.category !== 'skincare')
        .map((category) => (
          <CategorySection
            key={category.category}
            category={category}
            today={today}
            onOpen={onOpen}
          />
        ))}
    </div>
  )
}
