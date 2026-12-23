// Review (design canvas "B · Review", phone and web, 28 Nov 2026): the rows Shelfie read, to check
// before they go on the shelves. The jar says how sure it is; "To check · N | All · N" filters the
// rows (To check first when anything needs checking). Each row has one Edit (the inline editor,
// RowEditor), the shelf chips when Shelfie is unsure, the lifetime estimate ("Typical estimate"
// or "Edited by you" with "Use typical"), and "Gift or return", which dims the row: "Won't be
// added". Phone: a card per row, and a bottom bar with "Add N to my shelves". Web: a table (Item,
// Shelf, How long it lasts, Not used?) with the explanation, Back and Add under it.
// "Something not working? Tell us" opens a privacy-safe email draft (review-feedback.ts).

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Button,
  Checkbox,
  Label,
  Radio,
  RadioGroup,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  ToggleButton,
  type Key,
} from 'react-aria-components'
import { plusDays, type IsoDate } from '../../domain/dates'
import type { Item } from '../../domain/item'
import { containerIcon } from '../containerIcons'
import { makeRef } from '../error-report'
import {
  BUTTON,
  CATEGORY_OPTIONS,
  FOCUS,
  FOCUS_LABEL,
  Field,
  FieldSelect,
  SECONDARY,
} from '../fields'
import {
  MAX_LENGTH,
  firstGroup,
  groupOptions,
  type FormErrors,
  type FormValues,
} from '../item-form'
import { Mascot } from '../Mascot'
import { CATEGORY_LABELS } from '../shelf-view'
import { reviewFeedbackHref } from './review-feedback'
import {
  applyEdit,
  editorValues,
  estimate,
  estimateText,
  isAdded,
  matchFor,
  moveTo,
  resetLife,
  shelfChoices,
  typicalLife,
  type ReviewRow,
} from './review'

export type FocusTarget = 'name' | 'shelf'

const PRIMARY = `${BUTTON} border-accent bg-accent text-surface hover:opacity-90 data-disabled:opacity-50`

const shelfText = (shelf: { category: keyof typeof CATEGORY_LABELS; group: string }) =>
  `${CATEGORY_LABELS[shelf.category]} › ${shelf.group}`

export function dayText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1)).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

/** A row needs checking when Shelfie wasn't sure of it. */
export const needsCheck = (row: ReviewRow) => row.draft.confidence !== 'high'

const ICON =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={ICON}>
      <path d="M4 20l1-4 11-11 3 3-11 11-4 1zM14 7l3 3" />
    </svg>
  )
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={ICON}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className={ICON}>
      <rect x="3.5" y="8" width="17" height="4" rx="1" />
      <path d="M5 12v8h14v-8M12 8v12M12 8S9.5 3.5 7.5 5 9 8 12 8zm0 0s2.5-4.5 4.5-3S15 8 12 8z" />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className={ICON}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
    </svg>
  )
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" className={ICON}>
      <path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

function RowEditor({
  row,
  today,
  focus,
  onDone,
  onCancel,
}: {
  row: ReviewRow
  today: IsoDate
  focus: FocusTarget
  onDone: (row: ReviewRow) => void
  onCancel: () => void
}) {
  const [values, setValues] = useState<FormValues>(() => editorValues(row, today))
  const [errors, setErrors] = useState<FormErrors>({ fields: {}, other: [] })
  const refs = {
    name: useRef<HTMLInputElement>(null),
    count: useRef<HTMLInputElement>(null),
    packSize: useRef<HTMLInputElement>(null),
    bought: useRef<HTMLInputElement>(null),
    days: useRef<HTMLInputElement>(null),
  }
  const shelfRef = useRef<HTMLButtonElement>(null)
  const set = (patch: Partial<FormValues>) => setValues((v) => ({ ...v, ...patch }))

  useEffect(() => {
    if (focus === 'shelf') shelfRef.current?.focus()
    else refs.name.current?.focus()
    // Only when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const done = () => {
    const result = applyEdit(row, values, today)
    if (result.ok) {
      onDone(result.row)
      return
    }
    setErrors(result.errors)
    const first = (['name', 'count', 'packSize', 'bought', 'days'] as const).find(
      (field) => result.errors.fields[field] !== undefined,
    )
    if (first) refs[first].current?.focus()
  }

  // Escape closes this editor only, not the whole dialog.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onCancel()
    }
  }

  return (
    <div
      role="group"
      aria-label={`Details of ${row.draft.name}`}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-3"
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Field
          label="Name"
          value={values.name}
          onChange={(name) => set({ name })}
          error={errors.fields.name}
          inputRef={refs.name}
          maxLength={MAX_LENGTH.name}
        />
        <Field
          label="Brand"
          value={values.brand}
          onChange={(brand) => set({ brand })}
          maxLength={MAX_LENGTH.brand}
        />
        <Field
          label="Size"
          value={values.size}
          onChange={(size) => set({ size })}
          maxLength={MAX_LENGTH.size}
        />
        <Field
          label="Quantity"
          value={values.count}
          onChange={(count) => set({ count })}
          error={errors.fields.count}
          inputRef={refs.count}
          inputMode="numeric"
        />
        {row.draft.packSize !== undefined && (
          <Field
            label="Pack of"
            value={values.packSize}
            onChange={(packSize) => set({ packSize })}
            error={errors.fields.packSize}
            inputRef={refs.packSize}
            inputMode="numeric"
            description="pieces"
          />
        )}
        <Field
          label="Bought"
          type="date"
          value={values.bought}
          onChange={(bought) => set({ bought })}
          error={errors.fields.bought}
          inputRef={refs.bought}
        />
        <FieldSelect
          label="Shelf"
          value={values.category}
          options={CATEGORY_OPTIONS}
          buttonRef={shelfRef}
          onChange={(category) => set({ category, group: firstGroup(category) })}
        />
        <FieldSelect
          label="Group"
          value={values.group}
          options={groupOptions(values.category, row.draft.group).map((group) => ({
            id: group,
            label: group,
          }))}
          onChange={(group) => set({ group })}
        />
        <Field
          label="Days one lasts"
          value={values.days}
          onChange={(days) => set({ days })}
          error={errors.fields.days}
          inputRef={refs.days}
          inputMode="numeric"
          description={`Typical: about ${typicalLife(row)} days.`}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onPress={done} className={PRIMARY}>
          Done
        </Button>
        <Button onPress={onCancel} className={SECONDARY}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** The lifetime box: "Typical estimate" (cream) or "Edited by you" (teal outline, "Use typical"). */
function EstimateBox({
  row,
  today,
  onChange,
}: {
  row: ReviewRow
  today: IsoDate
  onChange: (row: ReviewRow) => void
}) {
  const stock = estimate(row, today)
  const edited = row.lifeOverride !== undefined
  const runsOut =
    stock.startedOn !== undefined && stock.left > 0
      ? plusDays(stock.startedOn, (stock.lifeDays * stock.left) / (row.draft.packSize ?? 1))
      : undefined
  return (
    <div
      className={`flex flex-col gap-0.5 rounded-xl border px-3 py-2 text-sm ${
        edited ? 'border-accent bg-surface' : 'border-chip-line bg-chip-bg'
      }`}
    >
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase ${
          edited ? 'text-accent' : 'text-warn'
        }`}
      >
        {edited ? <PencilIcon /> : <SparkIcon />}
        {edited ? 'Edited by you' : 'Typical estimate'}
      </span>
      <span className="font-semibold text-ink">Lasts about {stock.lifeDays} days</span>
      {runsOut && <span className="text-muted">reorder around {dayText(runsOut)}</span>}
      {edited && (
        <span className="flex flex-wrap items-center gap-x-1 text-muted">
          Typical: about {typicalLife(row)} days ·
          <Button
            onPress={() => onChange(resetLife(row))}
            aria-label={`Use typical estimate for ${row.draft.name}`}
            className={`inline-flex min-h-[44px] items-center font-semibold text-accent underline underline-offset-2 ${FOCUS}`}
          >
            Use typical
          </Button>
        </span>
      )}
    </div>
  )
}

/** "Gift or return": a pill on the row; on, the row dims and says "Won't be added". */
function GiftToggle({ row, onChange }: { row: ReviewRow; onChange: (row: ReviewRow) => void }) {
  const { draft } = row
  const on = draft.mark === 'return'
  const added = isAdded(row)
  return (
    <div className="flex flex-col items-start gap-1">
      <ToggleButton
        isSelected={on}
        onChange={(next) =>
          onChange({ ...row, draft: { ...draft, mark: next ? 'return' : 'mine' } })
        }
        aria-label={`Gift or return: ${draft.name}`}
        className={({ isSelected }) =>
          `inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${FOCUS} ${
            isSelected
              ? 'border-chip-line bg-chip-bg text-warn'
              : 'border-edge bg-surface text-ink data-hovered:bg-surface-2'
          }`
        }
      >
        <GiftIcon />
        <span>Gift or return</span>
      </ToggleButton>
      {!added && (
        <span aria-hidden="true" className="text-xs font-semibold text-warn">
          Won&apos;t be added
        </span>
      )}
      {/* For screen readers: what happens to this row. */}
      <span className="sr-only">
        {added
          ? 'Yours · will be added'
          : on
            ? "Gift or return · won't be added"
            : "Not ticked · won't be added"}
      </span>
    </div>
  )
}

function ShelfChoice({
  row,
  onChange,
  onEdit,
}: {
  row: ReviewRow
  onChange: (row: ReviewRow) => void
  onEdit: (focus: FocusTarget) => void
}) {
  const { draft } = row
  const unsure = draft.confidence !== 'high' || draft.alternatives.length > 0
  if (!unsure) return <p className="m-0 text-sm font-semibold text-ink">{shelfText(draft)}</p>
  const choices = shelfChoices(row)
  return (
    <RadioGroup
      value={`${draft.category}|${draft.group}`}
      onChange={(value) => {
        const shelf = choices.find((c) => `${c.category}|${c.group}` === value)
        if (shelf) onChange(moveTo(row, shelf))
      }}
      orientation="horizontal"
      className="flex flex-col gap-1.5"
    >
      <Label className="inline-flex items-center gap-1.5 text-sm font-semibold text-warn">
        <span aria-hidden="true">⚠</span>
        {draft.confidence === 'high' ? 'Which shelf?' : "Which shelf? I'm not sure."}
      </Label>
      {draft.reason && (
        <Text slot="description" className="text-sm text-muted">
          {draft.reason}
        </Text>
      )}
      <div className="flex flex-wrap gap-2">
        {choices.map((shelf) => (
          <Radio
            key={`${shelf.category}|${shelf.group}`}
            value={`${shelf.category}|${shelf.group}`}
            className={({ isSelected }) =>
              `inline-flex min-h-[44px] cursor-default items-center rounded-full border px-3.5 text-sm font-semibold ${FOCUS_LABEL} ${
                isSelected
                  ? 'border-accent bg-accent text-surface'
                  : 'border-edge bg-surface text-ink'
              }`
            }
          >
            {shelfText(shelf)}
          </Radio>
        ))}
        <Button
          onPress={() => onEdit('shelf')}
          aria-label={`Choose another shelf for ${draft.name}`}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border border-dashed border-edge bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-2 ${FOCUS}`}
        >
          + Other shelf
        </Button>
      </div>
    </RadioGroup>
  )
}

function ReviewRowView({
  row,
  items,
  today,
  wide,
  editing,
  editButtonRef,
  onChange,
  onEdit,
  onCloseEditor,
}: {
  row: ReviewRow
  items: readonly Item[]
  today: IsoDate
  wide: boolean
  editing: FocusTarget | null
  editButtonRef: (key: string, el: HTMLButtonElement | null) => void
  onChange: (row: ReviewRow) => void
  onEdit: (focus: FocusTarget) => void
  onCloseEditor: () => void
}) {
  const { draft } = row
  const match = matchFor(row, items)
  const stock = estimate(row, today)
  const editorId = `editor-${row.key}`
  const added = isAdded(row)
  const details = [
    draft.brand,
    draft.size,
    draft.packSize === undefined ? undefined : `Pack of ${draft.packSize} pieces`,
  ]
    .filter(Boolean)
    .join(' · ')
  const bought = `${draft.quantity} bought ${dayText(draft.boughtAt)} · ${estimateText(row, today).toLowerCase()}`

  // Ticked: add it. Unticking leaves a row out without calling it a gift or return.
  const include = (
    <Checkbox
      isSelected={row.include}
      onChange={(next) => onChange({ ...row, include: next })}
      aria-label={`Add ${draft.name}`}
      className={`grid size-[44px] flex-none cursor-default place-items-center rounded-xl ${FOCUS_LABEL}`}
    >
      {({ isSelected }) => (
        <span
          aria-hidden="true"
          className={`grid size-5 place-items-center rounded-md border-2 ${
            isSelected ? 'border-accent bg-accent text-surface' : 'border-edge bg-surface'
          }`}
        >
          {isSelected && (
            <svg
              viewBox="0 0 16 16"
              width="12"
              height="12"
              className="fill-none stroke-current [stroke-width:2.4] [stroke-linecap:round] [stroke-linejoin:round]"
            >
              <path d="M3 8.5l3.2 3L13 4.5" />
            </svg>
          )}
        </span>
      )}
    </Checkbox>
  )

  const edit = (
    <Button
      ref={(el) => editButtonRef(row.key, el)}
      aria-label={`Edit details of ${draft.name}`}
      aria-expanded={editing !== null}
      aria-controls={editing !== null ? editorId : undefined}
      onPress={() => (editing !== null ? onCloseEditor() : onEdit('name'))}
      className={
        wide
          ? `${SECONDARY} flex-none`
          : `grid size-[44px] flex-none place-items-center rounded-xl border border-edge bg-surface text-ink data-hovered:bg-surface-2 ${FOCUS}`
      }
    >
      <PencilIcon />
      {wide && 'Edit'}
    </Button>
  )

  const name = (
    <div className="flex min-w-0 flex-1 flex-col">
      <span className="text-base leading-snug font-semibold text-ink">{draft.name}</span>
      {details && <span className="text-sm text-muted">{details}</span>}
      <span className="text-sm text-muted">{bought}</span>
    </div>
  )

  const icon = (
    <img
      src={containerIcon(draft.unit, stock.left <= 0)}
      alt=""
      width={28}
      height={34}
      className="h-[34px] w-7 flex-none"
    />
  )

  const tops = match && (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-sprout-deep">
      <span aria-hidden="true">+</span> Tops up {match.name}
    </span>
  )

  const editor = editing !== null && (
    <div id={editorId} className={wide ? 'col-span-5' : ''}>
      <RowEditor
        row={row}
        today={today}
        focus={editing}
        onDone={(next) => {
          onChange(next)
          onCloseEditor()
        }}
        onCancel={onCloseEditor}
      />
    </div>
  )

  if (wide) {
    return (
      <li
        className={`grid grid-cols-[minmax(0,2.4fr)_minmax(0,1.7fr)_minmax(0,1.7fr)_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 border-t border-line px-4 py-4 ${
          added ? '' : 'opacity-60'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {include}
          {icon}
          {name}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          {tops}
          <ShelfChoice row={row} onChange={onChange} onEdit={onEdit} />
        </div>
        <EstimateBox row={row} today={today} onChange={onChange} />
        <GiftToggle row={row} onChange={onChange} />
        {edit}
        {editor}
      </li>
    )
  }

  return (
    <li
      className={`flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5 ${
        added ? '' : 'opacity-60'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {icon}
        {name}
        {edit}
      </div>
      {tops}
      <ShelfChoice row={row} onChange={onChange} onEdit={onEdit} />
      <EstimateBox row={row} today={today} onChange={onChange} />
      {editor}
      <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <span className="flex items-center gap-1 text-sm text-muted">
          {include}
          Not used?
        </span>
        <GiftToggle row={row} onChange={onChange} />
      </div>
    </li>
  )
}

/** "Something not working? Tell us": a mailto: draft; hidden while no support address is set. */
export function TellUs({ href }: { href: string | null }) {
  if (href === null) return null
  return (
    <p className="m-0 flex flex-wrap items-center justify-center gap-x-1 text-sm text-muted">
      Something not working?
      <a
        href={href}
        className={`inline-flex min-h-[44px] items-center gap-1 font-semibold text-muted underline underline-offset-2 ${FOCUS}`}
      >
        <MailIcon />
        Tell us
      </a>
    </p>
  )
}

export function ReviewStep({
  rows,
  items,
  today,
  wide,
  method,
  saving,
  onRows,
  onAdd,
  onBack,
}: {
  rows: ReviewRow[]
  items: readonly Item[]
  today: IsoDate
  wide: boolean
  /** The import method's short name, for Tell us: Scan, Paste and so on. */
  method: string
  saving: boolean
  onRows: (rows: ReviewRow[]) => void
  onAdd: () => void
  onBack: () => void
}) {
  // Only one editor is open at a time.
  const [editing, setEditing] = useState<{ key: string; focus: FocusTarget } | null>(null)
  const editButtons = useRef(new Map<string, HTMLButtonElement>())
  const returnFocusTo = useRef<string | null>(null)
  const toCheck = rows.filter(needsCheck).length
  const [tab, setTab] = useState<'check' | 'all'>(() => (toCheck > 0 ? 'check' : 'all'))
  const [ref] = useState(() => makeRef())
  const [now] = useState(() => new Date())

  useEffect(() => {
    if (editing === null && returnFocusTo.current !== null) {
      editButtons.current.get(returnFocusTo.current)?.focus()
      returnFocusTo.current = null
    }
  }, [editing])

  const closeEditor = () => {
    returnFocusTo.current = editing?.key ?? null
    setEditing(null)
  }
  const change = (next: ReviewRow) => {
    onRows(rows.map((r) => (r.key === next.key ? next : r)))
  }

  const adding = rows.filter(isAdded).length
  const sure = rows.length - toCheck
  const bubble =
    toCheck > 0
      ? `I'm sure about ${sure}. Please check ${toCheck}.`
      : `Found ${rows.length} item${rows.length === 1 ? '' : 's'}.`
  const tellUs = reviewFeedbackHref({ ref, method, found: rows.length, toCheck, now })

  const list = (shown: readonly ReviewRow[]) => (
    <ul className={`m-0 flex list-none flex-col p-0 ${wide ? '' : 'gap-3'}`}>
      {shown.map((row) => (
        <ReviewRowView
          key={row.key}
          row={row}
          items={items}
          today={today}
          wide={wide}
          editing={editing?.key === row.key ? editing.focus : null}
          editButtonRef={(key, el) => {
            if (el) editButtons.current.set(key, el)
            else editButtons.current.delete(key)
          }}
          onChange={change}
          onEdit={(focus) => setEditing({ key: row.key, focus })}
          onCloseEditor={closeEditor}
        />
      ))}
    </ul>
  )

  const tabs = (
    <TabList
      aria-label="Rows to show"
      className="flex flex-none gap-0.5 rounded-[13px] bg-ink/6 p-[3px]"
    >
      {(
        [
          ['check', `To check · ${toCheck}`],
          ['all', `All · ${rows.length}`],
        ] as const
      ).map(([id, label]) => (
        <Tab
          key={id}
          id={id}
          className={({ isSelected }) =>
            `flex min-h-[44px] flex-1 cursor-default items-center justify-center rounded-[10px] px-4 text-[15px] whitespace-nowrap ${FOCUS} ${
              isSelected
                ? 'bg-surface font-bold text-ink shadow-sm shadow-ink/20'
                : 'font-medium text-muted'
            }`
          }
        >
          {label}
        </Tab>
      ))}
    </TabList>
  )

  const panels = (
    <>
      <TabPanel id="check">{list(rows.filter(needsCheck))}</TabPanel>
      <TabPanel id="all">{list(rows)}</TabPanel>
    </>
  )

  const backButton = (
    <Button
      onPress={onBack}
      aria-label="Back"
      className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-edge bg-surface px-4 font-semibold text-ink data-hovered:bg-surface-2 ${FOCUS}`}
    >
      <BackIcon />
      Back
    </Button>
  )
  const addButton = (
    <Button
      isDisabled={adding === 0 || saving || editing !== null}
      onPress={onAdd}
      className={`${PRIMARY} min-h-[52px] ${wide ? '' : 'flex-1'}`}
    >
      {adding === 0 ? 'Nothing to add' : `Add ${adding} to my shelves`}
    </Button>
  )

  return (
    <Tabs
      selectedKey={tab}
      onSelectionChange={(key: Key) => setTab(key as 'check' | 'all')}
      className="flex flex-col gap-4"
    >
      <div className="flex items-end gap-2.5">
        <Mascot mood="happy" gauge={80} onLedge className="w-[58px] flex-none" />
        <p className="m-0 mb-3 rounded-[16px_16px_16px_4px] border border-ink/15 bg-surface px-3.5 py-2.5 text-[15px] leading-snug font-medium text-ink">
          {bubble}
        </p>
      </div>

      {wide ? (
        <>
          <section className="flex flex-col rounded-3xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3">
              <h3
                tabIndex={-1}
                data-step-heading
                className="m-0 font-display text-2xl font-semibold outline-none"
              >
                Review {rows.length} Item{rows.length === 1 ? '' : 's'}
              </h3>
              {tabs}
            </div>
            <div
              aria-hidden="true"
              className="grid grid-cols-[minmax(0,2.4fr)_minmax(0,1.7fr)_minmax(0,1.7fr)_minmax(0,1fr)_auto] gap-x-5 px-4 pb-2 text-xs font-semibold tracking-wide text-muted uppercase"
            >
              <span>Item</span>
              <span>Shelf</span>
              <span>How long it lasts</span>
              <span>Not used?</span>
              <span aria-hidden="true" />
            </div>
            {panels}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-4">
              <p className="m-0 max-w-[60ch] text-sm text-muted">
                Everything goes on your shelves unless you mark it as a gift or return. Estimates
                are typical for each product; edit any that don&apos;t fit you.
              </p>
              <div className="flex items-center gap-2">
                {backButton}
                {addButton}
              </div>
            </div>
            {editing !== null && (
              <p className="m-0 px-4 pb-4 text-sm text-muted">Finish editing to add your items.</p>
            )}
          </section>
          <TellUs href={tellUs} />
        </>
      ) : (
        <>
          {tabs}
          {panels}
          {/* Always in view at the bottom: Tell us, then Add. Back is in the phone header. */}
          <div className="sticky bottom-0 -mb-4 flex flex-col gap-1 bg-bg pt-1 pb-3">
            <TellUs href={tellUs} />
            <div className="flex gap-2">{addButton}</div>
            {editing !== null && (
              <p className="m-0 text-sm text-muted">Finish editing to add your items.</p>
            )}
          </div>
        </>
      )}
    </Tabs>
  )
}
