// Add each item, web (design 2d, 8 Dec 2026): What is it?, Brand, Size and How many, the shelf
// chips (Shelfie's suggestion from the name, the likeliest other shelf, and "Other shelf", which
// opens the Shelf and Group lists), "+ Add item", the "Added so far" list (each with ×), and
// "Review N items", which sends the list through Review like any other import (add-items.ts).
// The title and instructions are in the jar's bubble; the form keeps a hidden heading.

import { useRef, useState, type RefObject } from 'react'
import {
  Button,
  FieldError,
  Group,
  Input,
  Label,
  NumberField,
  Radio,
  RadioGroup,
  TextField,
} from 'react-aria-components'
import type { Shelf } from '../../domain/import-rows'
import { suggestShelves } from '../../domain/shelf-suggest'
import { containerIcon } from '../containerIcons'
import { CATEGORY_OPTIONS, FOCUS, FOCUS_LABEL, FieldSelect } from '../fields'
import { MAX_LENGTH, firstGroup, groupOptions } from '../item-form'
import {
  MAX_HOW_MANY,
  MIN_HOW_MANY,
  UNSURE_SHELF,
  clampHowMany,
  detailLine,
  shelfLabel,
  type AddedItem,
} from './add-items'
import {
  Icon,
  ImportScreen,
  JarBubble,
  MainAction,
  MethodRow,
  PANEL,
  SECONDARY_LG,
} from './ImportLayout'
import type { ImportMethod, ImportMethodId } from './import-methods'

export const ADD_TITLE = 'Add each item.'
export const ADD_LINE = 'I suggest a shelf from the name. Tap another to change it.'
export const NAME_NEEDED = 'Give it a name.'

const FIELD_LABEL = 'text-sm leading-none font-semibold text-ink'
const FIELD_INPUT = `h-12 w-full min-w-0 rounded-xl border border-edge bg-surface px-3.5 text-[max(1rem,16px)] text-ink data-invalid:border-danger ${FOCUS}`

const keyOf = (shelf: Shelf) => `${shelf.category}|${shelf.group}`
const same = (a: Shelf, b: Shelf) => keyOf(a) === keyOf(b)

function TextInput({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  error,
  inputRef,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  maxLength: number
  error?: string
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  return (
    <TextField
      value={value}
      onChange={onChange}
      maxLength={maxLength}
      isInvalid={error !== undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <Label className={FIELD_LABEL}>{label}</Label>
      <Input ref={inputRef} placeholder={placeholder} className={FIELD_INPUT} />
      <FieldError className="text-sm font-semibold text-danger">{error}</FieldError>
    </TextField>
  )
}

export function AddItemsScreen({
  methods,
  headingRef,
  items,
  onItems,
  onReview,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  headingRef: RefObject<HTMLHeadingElement | null>
  items: readonly AddedItem[]
  onItems: (items: AddedItem[]) => void
  onReview: () => void
  onChoose: (id: ImportMethodId) => void
}) {
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [size, setSize] = useState('')
  const [count, setCount] = useState(MIN_HOW_MANY)
  /** The shelf the person chose (a chip or Other shelf); null follows the suggestion. */
  const [picked, setPicked] = useState<Shelf | null>(null)
  const [otherOpen, setOtherOpen] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [announcement, setAnnouncement] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const shelfRef = useRef<HTMLButtonElement>(null)
  const listHeading = useRef<HTMLHeadingElement>(null)
  const nextKey = useRef(items.length)

  const suggested = suggestShelves(name)
  const fallback = suggested[0] ?? (name.trim() === '' ? undefined : UNSURE_SHELF)
  const shelf = picked ?? fallback
  const chips = [...suggested]
  if (fallback && !chips.some((chip) => same(chip, fallback))) chips.push(fallback)
  if (picked && !chips.some((chip) => same(chip, picked))) chips.push(picked)

  const add = () => {
    if (name.trim() === '') {
      setError(NAME_NEEDED)
      nameRef.current?.focus()
      return
    }
    const item: AddedItem = {
      key: `added-${nextKey.current++}`,
      name: name.trim(),
      brand,
      size,
      count,
      shelf: shelf ?? UNSURE_SHELF,
      sure: picked !== null || suggested.length > 0,
    }
    const next = [...items, item]
    onItems(next)
    setAnnouncement(`Added ${item.name}. ${next.length} so far.`)
    setName('')
    setBrand('')
    setSize('')
    setCount(MIN_HOW_MANY)
    setPicked(null)
    setOtherOpen(false)
    setError(undefined)
    nameRef.current?.focus()
  }

  const remove = (key: string) => {
    const removed = items.find((item) => item.key === key)
    const next = items.filter((item) => item.key !== key)
    onItems(next)
    setAnnouncement(removed ? `Removed ${removed.name}. ${next.length} so far.` : '')
    if (next.length > 0) listHeading.current?.focus()
    else nameRef.current?.focus()
  }

  const openOther = () => {
    setOtherOpen(true)
    if (!picked && shelf) setPicked(shelf)
    // After the lists render.
    requestAnimationFrame(() => shelfRef.current?.focus())
  }

  const current = picked ?? shelf ?? { category: 'kitchen' as const, group: firstGroup('kitchen') }

  return (
    <ImportScreen
      bubble={<JarBubble title={ADD_TITLE} lines={ADD_LINE} headingRef={headingRef} />}
      row={<MethodRow methods={methods} current="add" onChoose={onChoose} />}
    >
      <section aria-labelledby="add-item-heading" className={`${PANEL} gap-3.5`}>
        <h3 id="add-item-heading" className="sr-only">
          Add an item
        </h3>
        <div className="grid grid-cols-[2fr_1.2fr_1fr_auto] items-start gap-3">
          <TextInput
            label="What is it?"
            value={name}
            onChange={(value) => {
              setName(value)
              if (error && value.trim() !== '') setError(undefined)
            }}
            placeholder="e.g. Gel Cleanser"
            maxLength={MAX_LENGTH.name}
            error={error}
            inputRef={nameRef}
          />
          <TextInput
            label="Brand"
            value={brand}
            onChange={setBrand}
            placeholder="Optional"
            maxLength={MAX_LENGTH.brand}
          />
          <TextInput
            label="Size"
            value={size}
            onChange={setSize}
            placeholder="Optional"
            maxLength={MAX_LENGTH.size}
          />
          <NumberField
            value={count}
            onChange={(value) => setCount(clampHowMany(value))}
            minValue={MIN_HOW_MANY}
            maxValue={MAX_HOW_MANY}
            step={1}
            className="flex flex-col gap-1.5"
          >
            <Label className={FIELD_LABEL}>How many</Label>
            <Group className="inline-flex h-12 items-center rounded-xl border border-edge bg-surface data-focus-within:outline-2 data-focus-within:outline-offset-2 data-focus-within:outline-accent">
              <Button
                slot="decrement"
                aria-label="One fewer"
                className="grid size-[44px] place-items-center text-ink data-disabled:opacity-40"
              >
                <Icon name="minus" size={18} />
              </Button>
              <Input className="w-8 bg-transparent text-center text-[max(1rem,16px)] font-semibold text-ink outline-none" />
              <Button
                slot="increment"
                aria-label="One more"
                className="grid size-[44px] place-items-center text-ink data-disabled:opacity-40"
              >
                <Icon name="plus" size={18} />
              </Button>
            </Group>
          </NumberField>
        </div>

        <RadioGroup
          value={shelf ? keyOf(shelf) : null}
          onChange={(value) => {
            const chosen = chips.find((chip) => keyOf(chip) === value)
            if (chosen) setPicked(chosen)
          }}
          orientation="horizontal"
          className="flex flex-col gap-1.5"
        >
          <Label className={FIELD_LABEL}>Shelf</Label>
          <div className="flex flex-wrap gap-1.5">
            {chips.length === 0 && (
              <span className="flex min-h-[44px] items-center text-[13px] text-muted">
                Type a name and I&apos;ll suggest a shelf.
              </span>
            )}
            {chips.map((chip) => (
              <Radio
                key={keyOf(chip)}
                value={keyOf(chip)}
                className={({ isSelected }) =>
                  `inline-flex min-h-[44px] cursor-default items-center gap-[5px] rounded-full border px-3 text-[13px] leading-none font-semibold whitespace-nowrap ${
                    isSelected
                      ? 'border-accent bg-accent text-surface'
                      : 'border-edge bg-surface text-ink hover:bg-surface-2'
                  } ${FOCUS_LABEL}`
                }
              >
                {({ isSelected }) => (
                  <>
                    {isSelected && <Icon name="check" size={14} />}
                    {shelfLabel(chip)}
                  </>
                )}
              </Radio>
            ))}
            <Button
              onPress={openOther}
              aria-expanded={otherOpen}
              className={`inline-flex min-h-[44px] items-center gap-[5px] rounded-full border border-dashed border-edge bg-surface px-3 text-[13px] leading-none font-semibold whitespace-nowrap text-ink hover:bg-surface-2 ${FOCUS}`}
            >
              <Icon name="plus" size={14} />
              Other shelf
            </Button>
          </div>
        </RadioGroup>

        {otherOpen && (
          <div className="grid gap-3 md:grid-cols-2">
            <FieldSelect
              label="Choose a shelf"
              value={current.category}
              options={CATEGORY_OPTIONS}
              buttonRef={shelfRef}
              onChange={(category) => setPicked({ category, group: firstGroup(category) })}
            />
            <FieldSelect
              label="Group"
              value={current.group}
              options={groupOptions(current.category, current.group).map((group) => ({
                id: group,
                label: group,
              }))}
              onChange={(group) => setPicked({ category: current.category, group })}
            />
          </div>
        )}

        <div>
          <Button onPress={add} className={SECONDARY_LG}>
            <Icon name="plus" />
            Add item
          </Button>
        </div>
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </section>

      {items.length > 0 && (
        <section
          aria-labelledby="added-heading"
          className="flex flex-col gap-1 rounded-[18px] border border-ink/15 bg-surface px-4 py-3"
        >
          <h3
            id="added-heading"
            ref={listHeading}
            tabIndex={-1}
            className="m-0 mb-1 font-display text-[17px] leading-[1.2] font-semibold outline-none"
          >
            Added so Far ({items.length})
          </h3>
          <ul className="m-0 list-none p-0">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex min-h-[56px] items-center gap-3 border-t border-ink/15 py-1.5"
              >
                <img
                  src={containerIcon('bottle', false)}
                  alt=""
                  width={40}
                  height={40}
                  className="size-10 flex-none"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] leading-[1.25] font-semibold">{item.name}</div>
                  <div className="text-[13px] leading-[1.3] text-muted">{detailLine(item)}</div>
                </div>
                <Button
                  aria-label={`Remove ${item.name}`}
                  onPress={() => remove(item.key)}
                  className={`grid size-[44px] flex-none place-items-center rounded-[10px] text-muted hover:bg-surface-2 ${FOCUS}`}
                >
                  <Icon name="close" size={18} />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MainAction
        label={`Review ${items.length} item${items.length === 1 ? '' : 's'}`}
        onPress={onReview}
        isDisabled={items.length === 0}
        sparkle={false}
      />
    </ImportScreen>
  )
}
