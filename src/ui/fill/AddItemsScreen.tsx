// Add each item (design update, 23 Dec 2026): Read link, the fields, shelf choices, Added so far,
// and Review. The phone and web share the same local draft list and send it through Review.

import { useId, useRef, useState, type RefObject } from 'react'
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
import type { IsoDate } from '../../domain/dates'
import {
  mockProductLinkReader,
  cleanProductLink,
  type ProductLinkReader,
} from '../../lib/product-link/reader'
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
  MethodIcon,
  PhoneMethodRow,
  PANEL,
  PrivacyNote,
  PRIMARY_LG,
  SECONDARY_LG,
} from './ImportLayout'
import type { ImportMethod, ImportMethodId } from './import-methods'

export const ADD_TITLE = 'Add each item.'
export const ADD_LINE =
  "Have a product link? Paste it and I'll fill in the details. I suggest a shelf from the name; tap another to change it."
export const LINK_PRIVACY =
  'Shelfie reads the link on this device first. If you turn on online lookup, only that link is sent to Shelfie. Shelfie keeps only the item details.'
export const PRODUCT_LINK_INVALID =
  "That doesn't look like a link. Paste the full address, starting with http:// or https://"
export const PRODUCT_LINK_UNREADABLE = "Couldn't read that page. Type the details instead."
export const PRODUCT_LINK_LIST =
  "That page shows a list, not one product. Paste the product's own page."
export const PRODUCT_LINK_SIGN_IN =
  "That page needs you to sign in, so Shelfie can't read it. Paste the product's public page."
export const PRODUCT_LINK_OFFLINE =
  "You're offline. Type the details, or try the link again when you're back online."
export const PRODUCT_LINK_ONLINE_OFF =
  'Turn on “Look up links online” in Account settings to read this page.'
export const PRODUCT_LINK_ASK_TEXT = 'The page text will be sent to Shelfie for this one read.'
export const PRODUCT_LINK_ASK_FAILED = "I couldn't find a name in that link. Type it in."
export const PRODUCT_LINK_DUPLICATE = "You've already added this item. Change the quantity instead."
export const NAME_NEEDED = 'Type a name, or paste a link above.'
export const NAME_TOO_LONG = 'Keep the name under 150 characters.'
export const SIZE_UNREADABLE = 'Use a size like 250 ml, 100 g or 3 x 433 ml.'
export const SIZE_MISSING_WARNING = "Found the name but not the size. Fill in what's missing."
export const BRAND_MISSING_WARNING = "Shelfie couldn't find the brand. Fill it in if you know it."
export const BOUGHT_IN_FUTURE = "Bought can't be in the future."
export const SHELF_NEEDED = 'Choose a shelf, or type a new one.'
export const REVIEW_NEEDS_ITEMS = 'Add at least one item to review.'
export const ADD_FAILED = "Couldn't save this item. Try again."

const ADD_NAME_LIMIT = MAX_LENGTH.name
const SIZE_PATTERN =
  /^(?:\d+(?:[.,]\d+)?\s*(?:fl\s?oz|ml|l|mg|g|kg|oz|lb|ct|count|capsules?|tablets?|pieces?|packs?)|\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:fl\s?oz|ml|l|mg|g|kg|oz|lb|ct|count|capsules?|tablets?|pieces?|packs?))$/i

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
  warning,
  success,
  inputRef,
  type = 'text',
  max,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  maxLength: number
  error?: string
  warning?: string
  success?: string
  inputRef?: RefObject<HTMLInputElement | null>
  type?: 'text' | 'date'
  max?: string
}) {
  const messageId = useId()
  const message = error ?? warning
  return (
    <TextField
      value={value}
      onChange={onChange}
      maxLength={maxLength}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      className="flex min-w-0 flex-col gap-1.5"
    >
      <Label className={FIELD_LABEL}>{label}</Label>
      <Input
        ref={inputRef}
        type={type}
        max={max}
        placeholder={placeholder}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={message ? messageId : undefined}
        className={FIELD_INPUT}
      />
      {error && (
        <FieldError id={messageId} className="text-sm font-semibold text-danger">
          {error}
        </FieldError>
      )}
      {!error && warning && (
        <p id={messageId} role="status" className="m-0 text-sm font-semibold text-warn">
          {warning}
        </p>
      )}
      {!message && success && (
        <span className="inline-flex min-h-8 w-fit items-center rounded-full border border-eu bg-eu-20 px-3 text-sm font-semibold text-sprout-deep">
          {success}
        </span>
      )}
    </TextField>
  )
}

export function AddItemsScreen({
  methods,
  web,
  headingRef,
  today,
  items,
  onItems,
  onReview,
  onChoose,
  reader = mockProductLinkReader,
}: {
  methods: readonly ImportMethod[]
  web: boolean
  headingRef: RefObject<HTMLHeadingElement | null>
  today: IsoDate
  items: readonly AddedItem[]
  onItems: (items: AddedItem[]) => void
  onReview: (items: AddedItem[]) => void
  onChoose: (id: ImportMethodId) => void
  reader?: ProductLinkReader
}) {
  const [productLink, setProductLink] = useState('')
  const [filledFrom, setFilledFrom] = useState<string | undefined>()
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [size, setSize] = useState('')
  const [boughtAt, setBoughtAt] = useState(today)
  const [count, setCount] = useState(MIN_HOW_MANY)
  const [countEdited, setCountEdited] = useState(false)
  const [packSize, setPackSize] = useState('')
  const [customShelf, setCustomShelf] = useState('')
  /** The shelf the person chose (a chip or the editor); null follows the suggestion. */
  const [picked, setPicked] = useState<Shelf | null>(null)
  const [shelfEditorOpen, setShelfEditorOpen] = useState(false)
  const [errors, setErrors] = useState<
    Partial<
      Record<'link' | 'name' | 'size' | 'packSize' | 'bought' | 'shelf' | 'review' | 'save', string>
    >
  >({})
  const [sizeWarning, setSizeWarning] = useState<string | undefined>()
  const [brandWarning, setBrandWarning] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [pageText, setPageText] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const linkRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const sizeRef = useRef<HTMLInputElement>(null)
  const packSizeRef = useRef<HTMLInputElement>(null)
  const boughtRef = useRef<HTMLInputElement>(null)
  const customShelfRef = useRef<HTMLInputElement>(null)
  const shelfRef = useRef<HTMLButtonElement>(null)
  const listHeading = useRef<HTMLHeadingElement>(null)
  const nextKey = useRef(items.length)

  const suggested = suggestShelves(name)
  const fallback = suggested[0] ?? (name.trim() === '' ? undefined : UNSURE_SHELF)
  const shelf = picked ?? fallback
  const chips = [...suggested]
  if (fallback && !chips.some((chip) => same(chip, fallback))) chips.push(fallback)
  if (picked && !chips.some((chip) => same(chip, picked))) chips.push(picked)

  const setFieldError = (
    field: 'link' | 'name' | 'size' | 'packSize' | 'bought' | 'shelf' | 'review' | 'save',
    message: string | undefined,
  ) => {
    setErrors((current) => {
      const next = { ...current }
      if (message === undefined) delete next[field]
      else next[field] = message
      return next
    })
  }

  const resetDraft = () => {
    setProductLink('')
    setFilledFrom(undefined)
    setName('')
    setBrand('')
    setSize('')
    setBoughtAt(today)
    setCount(MIN_HOW_MANY)
    setCountEdited(false)
    setPackSize('')
    setPicked(null)
    setShelfEditorOpen(false)
    setCustomShelf('')
    setSizeWarning(undefined)
    setBrandWarning(undefined)
    setPageText('')
    setErrors({})
  }

  const stageItem = (item: AddedItem): boolean => {
    const next = [...items, item]
    try {
      onItems(next)
    } catch {
      console.error('Shelfie: could not add the item to the review list')
      setFieldError('save', ADD_FAILED)
      return false
    }
    setAnnouncement(`Added ${item.name}. ${next.length} so far.`)
    resetDraft()
    nameRef.current?.focus()
    return true
  }

  const makeItem = (
    values: Pick<AddedItem, 'name' | 'brand' | 'size' | 'count' | 'shelf' | 'sure'> &
      Partial<Pick<AddedItem, 'packSize'>> & { link?: string },
  ): AddedItem => ({
    key: `added-${nextKey.current++}`,
    name: values.name.trim(),
    brand: values.brand,
    size: values.size,
    count: values.count,
    ...(values.packSize !== undefined ? { packSize: values.packSize } : {}),
    boughtAt,
    shelf: values.shelf,
    sure: values.sure,
    ...(values.link ? { link: values.link } : {}),
  })

  const readLink = async () => {
    const url = cleanProductLink(productLink)
    if (!url) {
      setFieldError('link', PRODUCT_LINK_INVALID)
      linkRef.current?.focus()
      return
    }
    setProductLink(url)
    setFieldError('link', undefined)
    setReading(true)
    try {
      const result = await reader.read(url)
      if (result.status === 'needs-ai') {
        if (result.details) {
          if (name.trim() === '') setName(result.details.name)
          if (brand.trim() === '') setBrand(result.details.brand)
          if (size.trim() === '') setSize(result.details.size)
          if (!countEdited && result.details.count !== undefined) {
            setCount(clampHowMany(result.details.count))
          }
          setFilledFrom(result.details.shop)
          setProductLink(result.details.link ?? url)
        }
        if (result.pageText.trim() === '') setFieldError('link', PRODUCT_LINK_ASK_FAILED)
        else setPageText(result.pageText)
        return
      }
      if (result.status !== 'found' && result.status !== 'partial') {
        const messages = {
          unreadable: PRODUCT_LINK_UNREADABLE,
          list: PRODUCT_LINK_LIST,
          'sign-in': PRODUCT_LINK_SIGN_IN,
          offline: PRODUCT_LINK_OFFLINE,
          'online-off': PRODUCT_LINK_ONLINE_OFF,
          unavailable: PRODUCT_LINK_UNREADABLE,
        }
        setFieldError('link', messages[result.status])
        linkRef.current?.focus()
        return
      }
      const details = result.details
      const duplicate = items.some(
        (item) =>
          item.name.trim().toLowerCase() === details.name.trim().toLowerCase() &&
          item.brand.trim().toLowerCase() === details.brand.trim().toLowerCase() &&
          item.size.trim().toLowerCase() === details.size.trim().toLowerCase() &&
          item.packSize === undefined,
      )
      if (duplicate) {
        setFieldError('link', PRODUCT_LINK_DUPLICATE)
        linkRef.current?.focus()
        return
      }
      const nextName = name.trim() === '' ? details.name : name
      const nextBrand = brand.trim() === '' ? details.brand : brand
      const nextSize = size.trim() === '' ? details.size : size
      const nextCount =
        !countEdited && details.count !== undefined ? clampHowMany(details.count) : count
      const nextLink = details.link ?? url
      const nextSuggestions = suggestShelves(nextName)
      const nextShelf = picked ?? nextSuggestions[0] ?? UNSURE_SHELF
      const canStage =
        result.status === 'found' &&
        nextName.trim() !== '' &&
        nextName.length <= ADD_NAME_LIMIT &&
        nextBrand.trim() !== '' &&
        nextSize.trim() !== '' &&
        SIZE_PATTERN.test(nextSize.trim()) &&
        (!shelfEditorOpen || picked !== null) &&
        (web || boughtAt <= today)
      if (canStage) {
        stageItem(
          makeItem({
            name: nextName,
            brand: nextBrand,
            size: nextSize,
            count: nextCount,
            shelf: nextShelf,
            sure: picked !== null || nextSuggestions.length > 0,
            link: nextLink,
          }),
        )
        return
      }
      if (name.trim() === '') setName(details.name)
      if (brand.trim() === '') setBrand(details.brand)
      if (size.trim() === '') setSize(details.size)
      if (!countEdited && details.count !== undefined) setCount(nextCount)
      setProductLink(nextLink)
      setFilledFrom(details.shop)
      setPageText('')
      setSizeWarning(result.status === 'partial' ? SIZE_MISSING_WARNING : undefined)
      setBrandWarning(nextBrand.trim() === '' ? BRAND_MISSING_WARNING : undefined)
      setFieldError('name', undefined)
      setFieldError('size', undefined)
    } catch {
      console.error('Shelfie: product link reader failed')
      setFieldError('link', PRODUCT_LINK_UNREADABLE)
      linkRef.current?.focus()
    } finally {
      setReading(false)
    }
  }

  const askShelfie = async () => {
    if (!pageText || !reader.ask) {
      setFieldError('link', PRODUCT_LINK_ASK_FAILED)
      return
    }
    setReading(true)
    setFieldError('link', undefined)
    try {
      const result = await reader.ask(pageText)
      if (result.status !== 'found' && result.status !== 'partial') {
        setFieldError('link', PRODUCT_LINK_ASK_FAILED)
        return
      }
      const details = result.details
      const nextName = name.trim() === '' ? details.name : name
      const nextBrand = brand.trim() === '' ? details.brand : brand
      const nextSize = size.trim() === '' ? details.size : size
      const nextCount =
        !countEdited && details.count !== undefined ? clampHowMany(details.count) : count
      const nextSuggestions = suggestShelves(nextName)
      const nextShelf = picked ?? nextSuggestions[0] ?? UNSURE_SHELF
      const nextLink = cleanProductLink(productLink) ?? undefined
      const canStage =
        result.status === 'found' &&
        nextName.trim() !== '' &&
        nextName.length <= ADD_NAME_LIMIT &&
        nextBrand.trim() !== '' &&
        nextSize.trim() !== '' &&
        SIZE_PATTERN.test(nextSize.trim()) &&
        (!shelfEditorOpen || picked !== null) &&
        (web || boughtAt <= today)
      if (canStage) {
        stageItem(
          makeItem({
            name: nextName,
            brand: nextBrand,
            size: nextSize,
            count: nextCount,
            shelf: nextShelf,
            sure: picked !== null || nextSuggestions.length > 0,
            ...(nextLink ? { link: nextLink } : {}),
          }),
        )
        return
      }
      if (name.trim() === '') setName(details.name)
      if (brand.trim() === '') setBrand(details.brand)
      if (size.trim() === '') setSize(details.size)
      if (!countEdited && details.count !== undefined) setCount(nextCount)
      setFilledFrom(details.shop)
      setSizeWarning(result.status === 'partial' ? SIZE_MISSING_WARNING : undefined)
      setBrandWarning(nextBrand.trim() === '' ? BRAND_MISSING_WARNING : undefined)
      setPageText('')
    } catch (error) {
      console.error('Shelfie: product page text reader failed', error)
      setFieldError('link', PRODUCT_LINK_ASK_FAILED)
    } finally {
      setReading(false)
    }
  }

  const validateDraft = (): AddedItem | undefined => {
    const nextErrors: typeof errors = {}
    if (errors.link) nextErrors.link = errors.link
    if (productLink.trim() !== '' && !cleanProductLink(productLink)) {
      nextErrors.link = PRODUCT_LINK_INVALID
    }
    if (name.trim() === '') nextErrors.name = NAME_NEEDED
    else if (name.length > ADD_NAME_LIMIT) nextErrors.name = NAME_TOO_LONG
    const parsedPackSize = packSize.trim() === '' ? undefined : Number(packSize)
    if (
      packSize.trim() !== '' &&
      (parsedPackSize === undefined ||
        !Number.isSafeInteger(parsedPackSize) ||
        parsedPackSize < 1 ||
        !Number.isSafeInteger(count * parsedPackSize))
    ) {
      nextErrors.packSize = 'Pack of must be a whole number, 1 or more.'
    }
    if (size.trim() !== '' && !SIZE_PATTERN.test(size.trim())) {
      nextErrors.size = SIZE_UNREADABLE
    }
    if (!web && boughtAt > today) nextErrors.bought = BOUGHT_IN_FUTURE
    if (shelfEditorOpen && picked === null) nextErrors.shelf = SHELF_NEEDED
    setErrors(nextErrors)
    const first = [
      ['link', linkRef],
      ['name', nameRef],
      ['size', sizeRef],
      ['packSize', packSizeRef],
      ['bought', boughtRef],
      ['shelf', customShelfRef],
    ] as const
    const focusField = first.find(([field]) => nextErrors[field] !== undefined)
    if (focusField) {
      focusField[1].current?.focus()
      return undefined
    }
    return makeItem({
      name,
      brand,
      size,
      count,
      ...(parsedPackSize !== undefined && nextErrors.packSize === undefined
        ? { packSize: parsedPackSize }
        : {}),
      shelf: shelf ?? UNSURE_SHELF,
      sure: picked !== null || suggested.length > 0,
      ...(cleanProductLink(productLink) ? { link: cleanProductLink(productLink) } : {}),
    })
  }

  const review = () => {
    const hasDraft =
      name.trim() !== '' ||
      brand.trim() !== '' ||
      size.trim() !== '' ||
      productLink.trim() !== '' ||
      boughtAt !== today ||
      countEdited ||
      packSize.trim() !== '' ||
      picked !== null ||
      shelfEditorOpen
    const draft = hasDraft ? validateDraft() : undefined
    if (hasDraft && !draft) return
    const toReview = draft ? [...items, draft] : [...items]
    if (toReview.length === 0) {
      setFieldError('review', REVIEW_NEEDS_ITEMS)
      nameRef.current?.focus()
      return
    }
    setFieldError('review', undefined)
    if (draft) {
      try {
        onItems(toReview)
      } catch {
        console.error('Shelfie: could not add the item to the review list')
        setFieldError('save', ADD_FAILED)
        return
      }
    }
    onReview(toReview)
  }

  const remove = (key: string) => {
    const removed = items.find((item) => item.key === key)
    const next = items.filter((item) => item.key !== key)
    onItems(next)
    setAnnouncement(removed ? `Removed ${removed.name}. ${next.length} so far.` : '')
    if (next.length > 0) listHeading.current?.focus()
    else nameRef.current?.focus()
  }

  const editShelf = () => {
    const currentShelf = picked ?? shelf
    setShelfEditorOpen((open) => !open)
    setPicked(picked ?? (suggested.length > 0 ? (currentShelf ?? null) : null))
    setCustomShelf('')
    if (!shelfEditorOpen) {
      requestAnimationFrame(() => shelfRef.current?.focus())
    }
  }

  const current = picked ?? shelf ?? { category: 'kitchen' as const, group: firstGroup('kitchen') }
  const privacy = <PrivacyNote>{LINK_PRIVACY}</PrivacyNote>
  const reviewCount = items.length + (name.trim() !== '' ? 1 : 0)
  const linkField = (
    <div className="flex flex-col gap-2">
      <TextInput
        label="Product link (optional)"
        value={productLink}
        onChange={(value) => {
          setProductLink(value)
          setFilledFrom(undefined)
          setSizeWarning(undefined)
          setBrandWarning(undefined)
          setPageText('')
          if (value.trim() === '' || cleanProductLink(value)) setFieldError('link', undefined)
        }}
        placeholder="https://"
        maxLength={2048}
        error={errors.link}
        success={filledFrom && !sizeWarning ? `Filled in from ${filledFrom}` : undefined}
        inputRef={linkRef}
      />
      <div className="flex">
        <Button onPress={() => void readLink()} isDisabled={reading} className={PRIMARY_LG}>
          Read link
        </Button>
      </div>
      {pageText && (
        <div className="flex flex-col items-start gap-2">
          <p className="m-0 text-sm text-muted">{PRODUCT_LINK_ASK_TEXT}</p>
          <Button onPress={() => void askShelfie()} isDisabled={reading} className={SECONDARY_LG}>
            Ask Shelfie to read this page
          </Button>
        </div>
      )}
      {!web && privacy}
    </div>
  )

  const form = (
    <>
      <section
        aria-labelledby={!web ? 'add-item-heading' : undefined}
        aria-label={web ? 'Add an item' : undefined}
        className={`${PANEL} gap-3.5`}
      >
        {!web && (
          <h2
            id="add-item-heading"
            ref={headingRef}
            tabIndex={-1}
            className="m-0 font-display text-xl font-semibold outline-none"
          >
            Add an item
          </h2>
        )}
        {linkField}
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[2fr_1.2fr_1fr_auto_auto]">
          <TextInput
            label="Name"
            value={name}
            onChange={(value) => {
              setName(value)
              if (errors.name === NAME_NEEDED && value.trim() !== '') {
                setFieldError('name', undefined)
              } else if (errors.name === NAME_TOO_LONG && value.length <= ADD_NAME_LIMIT) {
                setFieldError('name', undefined)
              }
            }}
            placeholder="e.g. Gel Cleanser"
            maxLength={ADD_NAME_LIMIT + 1}
            error={errors.name}
            inputRef={nameRef}
          />
          <TextInput
            label="Brand"
            value={brand}
            onChange={(value) => {
              setBrand(value)
              if (value.trim() !== '') setBrandWarning(undefined)
            }}
            placeholder="Optional"
            maxLength={MAX_LENGTH.brand}
            warning={brandWarning}
          />
          <TextInput
            label="Size"
            value={size}
            onChange={(value) => {
              setSize(value)
              const valid = value.trim() === '' || SIZE_PATTERN.test(value.trim())
              if (errors.size && valid) setFieldError('size', undefined)
              if (sizeWarning && value.trim() !== '' && SIZE_PATTERN.test(value.trim())) {
                setSizeWarning(undefined)
              }
            }}
            placeholder="Optional"
            maxLength={MAX_LENGTH.size}
            error={errors.size}
            warning={sizeWarning}
            inputRef={sizeRef}
          />
          <div className="grid grid-cols-2 items-start gap-3 md:contents">
            <NumberField
              value={count}
              onChange={(value) => {
                setCount(clampHowMany(value))
                setCountEdited(true)
              }}
              minValue={MIN_HOW_MANY}
              maxValue={MAX_HOW_MANY}
              step={1}
              className="flex flex-col gap-1.5"
            >
              <Label className={FIELD_LABEL}>Quantity</Label>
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
            <TextField
              value={packSize}
              onChange={(value) => {
                setPackSize(value)
                const parsed = Number(value)
                if (value.trim() === '' || (Number.isSafeInteger(parsed) && parsed > 0)) {
                  setFieldError('packSize', undefined)
                }
              }}
              isInvalid={errors.packSize !== undefined}
              validationBehavior="aria"
              className="flex min-w-0 flex-col gap-1.5"
            >
              <Label className={FIELD_LABEL}>Pack of</Label>
              <Group className="flex h-12 min-w-0 items-center rounded-xl border border-edge bg-surface px-3 data-focus-within:outline-2 data-focus-within:outline-offset-2 data-focus-within:outline-accent">
                <Input
                  ref={packSizeRef}
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  aria-invalid={errors.packSize !== undefined || undefined}
                  className="h-full min-w-0 flex-1 bg-transparent text-[max(1rem,16px)] text-ink outline-none"
                />
                <span className="ml-1 text-sm text-muted">pieces</span>
              </Group>
              <FieldError className="text-sm font-semibold text-danger">
                {errors.packSize}
              </FieldError>
              <p className="m-0 text-sm text-muted">
                2 packs of 9 = 18 rolls. Leave Pack of empty for single items.
              </p>
            </TextField>
          </div>
          {!web && (
            <TextInput
              label="Bought"
              value={boughtAt}
              onChange={(value) => {
                setBoughtAt(value)
                if (errors.bought && value <= today) setFieldError('bought', undefined)
              }}
              placeholder=""
              maxLength={10}
              type="date"
              max={today}
              error={errors.bought}
              inputRef={boughtRef}
            />
          )}
        </div>

        <RadioGroup
          value={picked ? keyOf(picked) : shelfEditorOpen ? null : shelf ? keyOf(shelf) : null}
          onChange={(value) => {
            const chosen = chips.find((chip) => keyOf(chip) === value)
            if (chosen) {
              setPicked(chosen)
              setCustomShelf('')
              setFieldError('shelf', undefined)
            }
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
              <span key={keyOf(chip)} className="inline-flex items-center gap-1">
                <Radio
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
                {shelf && same(chip, shelf) && (
                  <Button
                    onPress={editShelf}
                    aria-label="Edit shelf"
                    aria-expanded={shelfEditorOpen}
                    className={`grid size-[44px] flex-none place-items-center rounded-xl border border-edge bg-surface text-ink hover:bg-surface-2 ${FOCUS}`}
                  >
                    <MethodIcon name="pencil" size={18} />
                  </Button>
                )}
              </span>
            ))}
          </div>
        </RadioGroup>

        {shelfEditorOpen && (
          <div className="grid gap-3 md:grid-cols-2">
            <FieldSelect
              label="Choose a shelf"
              value={current.category}
              options={CATEGORY_OPTIONS}
              buttonRef={shelfRef}
              onChange={(category) => {
                const next = { category, group: firstGroup(category) }
                setPicked(next)
                setCustomShelf('')
                setFieldError('shelf', undefined)
              }}
            />
            <FieldSelect
              label="Group"
              value={current.group}
              options={groupOptions(current.category, current.group).map((group) => ({
                id: group,
                label: group,
              }))}
              onChange={(group) => {
                setPicked({ category: current.category, group })
                setCustomShelf('')
                setFieldError('shelf', undefined)
              }}
            />
            <TextInput
              label="Other shelf"
              value={customShelf}
              onChange={(value) => {
                setCustomShelf(value)
                if (value.trim() !== '') {
                  setPicked({ category: current.category, group: value.trim() })
                  setFieldError('shelf', undefined)
                } else {
                  setPicked(null)
                }
              }}
              placeholder="e.g. Bathroom › Shaving"
              maxLength={60}
              error={errors.shelf}
              inputRef={customShelfRef}
            />
          </div>
        )}

        {errors.save && (
          <p
            id="add-item-save-error"
            role="alert"
            className="m-0 text-sm font-semibold text-danger"
          >
            {errors.save}
          </p>
        )}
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
            Added so {web ? 'Far' : 'far'} ({items.length})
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

      <div className="flex flex-col items-end gap-1">
        <MainAction
          label={`Review ${reviewCount} item${reviewCount === 1 ? '' : 's'}`}
          onPress={review}
          sparkle={false}
        />
        {errors.review && (
          <p
            id="add-item-review-error"
            role="alert"
            className="m-0 text-sm font-semibold text-danger"
          >
            {errors.review}
          </p>
        )}
      </div>
    </>
  )

  if (!web) {
    return (
      <div className="flex w-full flex-col gap-3">
        <PhoneMethodRow methods={methods} current="add" onChoose={onChoose} />
        {form}
      </div>
    )
  }

  return (
    <ImportScreen
      bubble={
        <JarBubble title={ADD_TITLE} lines={ADD_LINE} note={LINK_PRIVACY} headingRef={headingRef} />
      }
      row={<MethodRow methods={methods} current="add" onChoose={onChoose} />}
    >
      {form}
    </ImportScreen>
  )
}
