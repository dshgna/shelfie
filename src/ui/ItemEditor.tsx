// The item editor: a modal dialog to add an item (with its first purchase) or edit one. Its rules
// live in item-form.ts; this file only draws the form and saves through ItemRepository.
// React Aria's Modal moves focus into the dialog, keeps it there, closes on Escape and returns
// focus to whatever opened it.

import { useRef, useState, type RefObject } from 'react'
import { Button, Checkbox, Dialog, Form, Heading, Modal, ModalOverlay } from 'react-aria-components'
import type { IsoDate } from '../domain/dates'
import { ROOMS, type Category, type Group, type Item, type Room } from '../domain/item'
import type { ItemRepository } from '../storage/repository'
import type { SettingsRepository } from '../storage/settings-repository'
import {
  cleanProductLink,
  type ProductDetails,
  type ProductLinkReader,
} from '../lib/product-link/reader'
import { createAppProductLinkReader } from '../lib/product-link/client'
import { suggestShelves } from '../domain/shelf-suggest'
import {
  MAX_LENGTH,
  buildEdit,
  buildNew,
  firstGroup,
  groupOptions,
  newValues,
  typicalDays,
  valuesFromItem,
  type EditResult,
  type FormErrors,
  type FormField,
  type FormValues,
  type NewResult,
} from './item-form'
import { totalPieces } from '../domain/status'
import {
  BUTTON,
  CATEGORY_OPTIONS,
  DANGER,
  Field,
  FieldSelect,
  FOCUS_LABEL,
  SECONDARY,
} from './fields'
import {
  LINK_PRIVACY,
  PRODUCT_LINK_ASK_FAILED,
  PRODUCT_LINK_ASK_TEXT,
  PRODUCT_LINK_INVALID,
  PRODUCT_LINK_ONLINE_OFF,
  PRODUCT_LINK_UNREADABLE,
  SIZE_MISSING_WARNING,
} from './fill/AddItemsScreen'

// Small screens: the dialog is never taller than the window (inside the notch and home bar). Its
// fields scroll in their own region, and the buttons stay in view under them.
const OVERLAY =
  'fixed inset-0 z-20 flex items-center justify-center bg-bg/80 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]'
const PANEL = 'flex max-h-full w-full min-w-0 flex-col rounded-3xl border border-line bg-surface'
const EDITOR_OVERLAY = 'fixed inset-0 z-20 flex bg-bg'
const EDITOR_PANEL = 'flex h-dvh w-full min-w-0 flex-col bg-surface'

export type EditorTarget =
  | { kind: 'edit'; item: Item }
  | {
      kind: 'add'
      householdId: string
      /** Start on this shelf and group, as "Add a product" on a routine step does. */
      category?: Category
      group?: Group
    }

function ConfirmDelete({
  name,
  isOpen,
  onOpenChange,
  onConfirm,
}: {
  name: string
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className={OVERLAY}>
      <Modal className={`${PANEL} max-w-sm overflow-y-auto p-5 md:p-6`}>
        <Dialog role="alertdialog" className="flex flex-col gap-3 outline-none">
          {({ close }) => (
            <>
              <Heading slot="title" className="font-display text-xl font-semibold">
                Delete {name || 'this item'}?
              </Heading>
              <p className="text-muted">It comes off your shelves and the shopping list.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button autoFocus onPress={close} className={SECONDARY}>
                  Keep it
                </Button>
                <Button
                  onPress={onConfirm}
                  className={`${BUTTON} border-danger bg-danger text-surface hover:opacity-90`}
                >
                  Delete
                </Button>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

interface ItemEditorProps {
  target: EditorTarget
  repository: ItemRepository
  settings?: SettingsRepository
  reader?: ProductLinkReader
  today: IsoDate
  /** Called when the dialog closes; `savedId` is the item's id when it was just saved. */
  onClose: (savedId?: string) => void
}

/** Rendered only while open: mounting opens it, and unmounting returns focus to the trigger. */
export function ItemEditor({
  target,
  repository,
  settings,
  reader,
  today,
  onClose,
}: ItemEditorProps) {
  const editing = target.kind === 'edit' ? target.item : undefined
  const [values, setValues] = useState<FormValues>(() =>
    editing
      ? valuesFromItem(editing, today)
      : target.kind === 'add' && target.category !== undefined
        ? {
            ...newValues(target.category),
            ...(target.group !== undefined ? { group: target.group } : {}),
          }
        : newValues(),
  )
  const [errors, setErrors] = useState<FormErrors>({ fields: {}, other: [] })
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [link, setLink] = useState(editing?.link ?? '')
  const [linkError, setLinkError] = useState('')
  const [linkSuccess, setLinkSuccess] = useState('')
  const [linkWarning, setLinkWarning] = useState('')
  const [pageText, setPageText] = useState('')
  const [reading, setReading] = useState(false)
  const [countEdited, setCountEdited] = useState(false)
  const [productReader] = useState(() => reader ?? createAppProductLinkReader(settings))
  const refs: Record<FormField, RefObject<HTMLInputElement | null>> = {
    name: useRef<HTMLInputElement>(null),
    count: useRef<HTMLInputElement>(null),
    packSize: useRef<HTMLInputElement>(null),
    bought: useRef<HTMLInputElement>(null),
    days: useRef<HTMLInputElement>(null),
  }
  const linkRef = useRef<HTMLInputElement>(null)

  const set = (patch: Partial<FormValues>) => setValues((v) => ({ ...v, ...patch }))
  const typical = typicalDays(values, editing?.unit)
  const blankIsTypical = !editing || editing.reorder.kind === 'share'

  const save = async () => {
    const cleanedLink = link.trim() === '' ? undefined : cleanProductLink(link)
    if (link.trim() !== '' && !cleanedLink) {
      setLinkError(PRODUCT_LINK_INVALID)
      linkRef.current?.focus()
      return
    }
    const result: EditResult | NewResult = editing
      ? buildEdit(editing, values, today)
      : buildNew(
          values,
          { itemId: crypto.randomUUID(), purchaseId: crypto.randomUUID() },
          target.kind === 'add' ? target.householdId : '',
          today,
        )
    if (!result.ok) {
      setErrors(result.errors)
      const first = (['name', 'count', 'packSize', 'bought', 'days'] as const).find(
        (field) => result.errors.fields[field] !== undefined,
      )
      if (first) refs[first].current?.focus()
      return
    }
    const item = { ...result.item }
    if (cleanedLink) item.link = cleanedLink
    else delete item.link
    setErrors({ fields: {}, other: [] })
    setSaving(true)
    try {
      if (result.purchase) await repository.putWithPurchase(item, result.purchase)
      else await repository.put(item)
      onClose(item.id)
    } catch (error) {
      console.error('Shelfie: could not save the item', error)
      setErrors({ fields: {}, other: ["Couldn't save. Try again."] })
      setSaving(false)
    }
  }

  const fillFromDetails = (details: ProductDetails, partial: boolean) => {
    const blankName = values.name.trim() === ''
    set({
      ...(blankName ? { name: details.name } : {}),
      ...(values.brand.trim() === '' ? { brand: details.brand } : {}),
      ...(values.size.trim() === '' ? { size: details.size } : {}),
      ...(!countEdited && details.count !== undefined ? { count: String(details.count) } : {}),
      ...(blankName && suggestShelves(details.name)[0]
        ? {
            category: suggestShelves(details.name)[0]?.category ?? values.category,
            group: suggestShelves(details.name)[0]?.group ?? values.group,
          }
        : {}),
    })
    setLink(details.link ?? cleanProductLink(link) ?? link)
    setLinkSuccess(details.shop)
    setLinkWarning(partial ? SIZE_MISSING_WARNING : '')
    setLinkError('')
    setPageText('')
  }

  const readLink = async () => {
    const cleanedLink = cleanProductLink(link)
    if (!cleanedLink) {
      setLinkError(PRODUCT_LINK_INVALID)
      linkRef.current?.focus()
      return
    }
    setLink(cleanedLink)
    setLinkError('')
    setReading(true)
    try {
      const result =
        typeof navigator !== 'undefined' && !navigator.onLine
          ? { status: 'offline' as const }
          : await productReader.read(cleanedLink)
      if (result.status === 'needs-ai') {
        if (result.pageText.trim() === '') setLinkError(PRODUCT_LINK_ASK_FAILED)
        else setPageText(result.pageText)
        return
      }
      if (result.status === 'found' || result.status === 'partial') {
        fillFromDetails(result.details, result.status === 'partial')
        return
      }
      setLinkError(
        result.status === 'online-off'
          ? PRODUCT_LINK_ONLINE_OFF
          : result.status === 'offline'
            ? "You're offline. Type the details, or try the link again when you're back online."
            : result.status === 'sign-in'
              ? "That page needs you to sign in, so Shelfie can't read it. Paste the product's public page."
              : result.status === 'list'
                ? "That page shows a list, not one product. Paste the product's own page."
                : PRODUCT_LINK_UNREADABLE,
      )
    } catch (error) {
      console.error('Shelfie: product link reader failed', error)
      setLinkError(PRODUCT_LINK_UNREADABLE)
    } finally {
      setReading(false)
    }
  }

  const askShelfie = async () => {
    if (!pageText || !productReader.ask) {
      setLinkError(PRODUCT_LINK_ASK_FAILED)
      return
    }
    setReading(true)
    try {
      const result = await productReader.ask(pageText)
      if (result.status === 'found' || result.status === 'partial') {
        fillFromDetails(result.details, result.status === 'partial')
      } else {
        setLinkError(PRODUCT_LINK_ASK_FAILED)
      }
    } catch (error) {
      console.error('Shelfie: product page text reader failed', error)
      setLinkError(PRODUCT_LINK_ASK_FAILED)
    } finally {
      setReading(false)
    }
  }

  const remove = async () => {
    if (!editing) return
    try {
      await repository.remove(editing.id)
      setConfirming(false)
      onClose()
    } catch (error) {
      console.error('Shelfie: could not delete the item', error)
      setConfirming(false)
      setErrors({ fields: {}, other: ["Couldn't delete. Try again."] })
    }
  }

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      isDismissable
      className={EDITOR_OVERLAY}
    >
      <Modal className={EDITOR_PANEL}>
        <Dialog className="flex min-h-0 flex-1 flex-col safe-top safe-x safe-bottom outline-none">
          <Form
            validationBehavior="aria"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <Heading
              slot="title"
              className="flex-none px-5 pt-5 pb-3 font-display text-2xl font-semibold md:px-6 md:pt-6"
            >
              {editing ? 'Edit Item' : 'Add Item'}
            </Heading>
            <div
              data-scroll-region
              className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-1 md:px-6"
            >
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <div className="md:col-span-2">
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field
                        label="Product link (optional)"
                        value={link}
                        onChange={(value) => {
                          setLink(value)
                          setLinkSuccess('')
                          setLinkWarning('')
                          setPageText('')
                          if (cleanProductLink(value)) setLinkError('')
                        }}
                        error={linkError || undefined}
                        inputRef={linkRef}
                        maxLength={2048}
                      />
                    </div>
                    <Button
                      onPress={() => void readLink()}
                      isDisabled={reading}
                      className={SECONDARY}
                    >
                      Read link
                    </Button>
                  </div>
                  {!linkError && linkWarning && (
                    <p role="status" className="m-0 mt-1 text-sm font-semibold text-warn">
                      {linkWarning}
                    </p>
                  )}
                  {!linkError && !linkWarning && linkSuccess && (
                    <span className="mt-1 inline-flex min-h-8 w-fit items-center rounded-full border border-eu bg-eu-20 px-3 text-sm font-semibold text-sprout-deep">
                      Filled in from {linkSuccess}
                    </span>
                  )}
                  <p className="m-0 mt-1 text-sm text-muted">{LINK_PRIVACY}</p>
                  {pageText && (
                    <div className="mt-2 flex flex-col items-start gap-2">
                      <p className="m-0 text-sm text-muted">{PRODUCT_LINK_ASK_TEXT}</p>
                      <Button
                        onPress={() => void askShelfie()}
                        isDisabled={reading}
                        className={SECONDARY}
                      >
                        Ask Shelfie to read this page
                      </Button>
                    </div>
                  )}
                </div>
                <div className="md:col-span-2">
                  <Field
                    label="Name"
                    value={values.name}
                    onChange={(name) => set({ name })}
                    error={errors.fields.name}
                    inputRef={refs.name}
                    maxLength={MAX_LENGTH.name}
                    autoFocus
                  />
                </div>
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
                  label={editing ? (editing.packSize === undefined ? 'In stock' : 'Left') : 'Count'}
                  value={values.count}
                  onChange={(count) => {
                    set({ count })
                    setCountEdited(true)
                  }}
                  error={errors.fields.count}
                  inputRef={refs.count}
                  inputMode="numeric"
                  description={
                    editing?.packSize === undefined
                      ? undefined
                      : `${values.count || '0'} of ${totalPieces(editing)} ${editing.name.toLowerCase()}. Shelfie counts down from how fast a pack usually lasts. Correct the number here any time.`
                  }
                />
                {!editing && (
                  <Field
                    label="Pack of"
                    value={values.packSize}
                    onChange={(packSize) => set({ packSize })}
                    error={errors.fields.packSize}
                    inputRef={refs.packSize}
                    type="number"
                    inputMode="numeric"
                    description="pieces"
                  />
                )}
                {!editing && (
                  <Field
                    label="Bought"
                    type="date"
                    value={values.bought}
                    onChange={(bought) => set({ bought })}
                    error={errors.fields.bought}
                    inputRef={refs.bought}
                    description="Leave blank for today."
                  />
                )}
                <FieldSelect
                  label="Shelf"
                  value={values.category}
                  options={CATEGORY_OPTIONS}
                  onChange={(category: Category) => set({ category, group: firstGroup(category) })}
                />
                <FieldSelect
                  label="Group"
                  value={values.group}
                  options={groupOptions(values.category, editing?.group).map((group) => ({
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
                  description={
                    blankIsTypical
                      ? `Leave blank for the typical estimate: about ${typical} days.`
                      : 'Optional.'
                  }
                />
                <div className="md:col-span-2">
                  <Checkbox
                    isSelected={values.ecoFriendly}
                    onChange={(ecoFriendly) => set({ ecoFriendly })}
                    className={`group flex min-h-11 cursor-pointer items-center gap-3 rounded-xl ${FOCUS_LABEL}`}
                  >
                    {({ isSelected }) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={`grid size-5 flex-none place-items-center rounded border-2 ${isSelected ? 'border-accent bg-accent text-surface' : 'border-edge bg-surface'}`}
                        >
                          {isSelected && (
                            <svg
                              viewBox="0 0 16 16"
                              width="14"
                              height="14"
                              className="fill-none stroke-current [stroke-width:2.4] [stroke-linecap:round] [stroke-linejoin:round]"
                            >
                              <path d="M3 8.5l3.2 3L13 4.5" />
                            </svg>
                          )}
                        </span>
                        <span className="font-semibold">Eco-friendly</span>
                      </>
                    )}
                  </Checkbox>
                </div>
                <fieldset className="m-0 min-w-0 border-0 p-0 md:col-span-2">
                  <legend className="mb-1 text-sm font-semibold">Rooms</legend>
                  <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                    {ROOMS.map((room: Room) => (
                      <Checkbox
                        key={room}
                        isSelected={values.rooms.includes(room)}
                        onChange={(selected) =>
                          set({
                            rooms: selected
                              ? [...values.rooms, room]
                              : values.rooms.filter((current) => current !== room),
                          })
                        }
                        className={`group flex min-h-11 cursor-pointer items-center gap-3 rounded-xl ${FOCUS_LABEL}`}
                      >
                        {({ isSelected }) => (
                          <>
                            <span
                              aria-hidden="true"
                              className={`grid size-5 flex-none place-items-center rounded border-2 ${isSelected ? 'border-accent bg-accent text-surface' : 'border-edge bg-surface'}`}
                            >
                              {isSelected && (
                                <svg
                                  viewBox="0 0 16 16"
                                  width="14"
                                  height="14"
                                  className="fill-none stroke-current [stroke-width:2.4] [stroke-linecap:round] [stroke-linejoin:round]"
                                >
                                  <path d="M3 8.5l3.2 3L13 4.5" />
                                </svg>
                              )}
                            </span>
                            <span>{room}</span>
                          </>
                        )}
                      </Checkbox>
                    ))}
                  </div>
                </fieldset>
              </div>
              {errors.other.length > 0 && (
                <div role="alert" className="text-sm font-semibold text-danger">
                  {errors.other.map((message) => (
                    <p key={message}>{message}</p>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2 px-5 pt-3 pb-5 md:px-6 md:pb-6">
              <Button
                type="submit"
                isDisabled={saving}
                className={`${BUTTON} border-accent bg-accent text-surface hover:opacity-90`}
              >
                Save item
              </Button>
              <Button onPress={() => onClose()} className={SECONDARY}>
                Cancel
              </Button>
              {editing && (
                <Button onPress={() => setConfirming(true)} className={`${DANGER} ml-auto`}>
                  Delete
                </Button>
              )}
            </div>
          </Form>
          {editing && (
            <ConfirmDelete
              name={editing.name}
              isOpen={confirming}
              onOpenChange={setConfirming}
              onConfirm={() => void remove()}
            />
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
