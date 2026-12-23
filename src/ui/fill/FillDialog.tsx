// "Fill my shelves": Choose a method, the import screens, Review and Done, in one dialog. Ported
// from the prototype's fill flow and the design canvas's Fill screens (28 Nov 2026; web Choose and
// import screens 8 Dec 2026). Reading uses the mock in read-orders.ts (no AI, no network) for
// orders; Scan reads barcodes on the phone and looks names up only when the person opted in
// (src/lib/barcode). Scans, pasted text, PDFs, typed items and review rows live in this
// component's state only, so closing the dialog discards them. Adding saves through
// ItemRepository, each row as an item (new or topped up) with a purchase record.
//
// Phone (below 768px): one tap opens a method screen. Web (768px and up): methods are ticked, and
// Continue runs them in order (runOrder) through their screens into one Review; Add each item runs
// last, from Done's "Next: Add each item". Review is in ReviewStep.tsx, Done in DoneStep.tsx, the
// camera in ScanStep.tsx, and import screens in PasteScreen.tsx, AddItemsScreen.tsx and
// PlannedScreens.tsx.

import { useEffect, useRef, useState } from 'react'
import {
  Button,
  Dialog,
  Heading,
  Label,
  Modal,
  ModalOverlay,
  Radio,
  RadioGroup,
  Text,
  TextArea,
  TextField,
} from 'react-aria-components'
import type { IsoDate } from '../../domain/dates'
import type { Item } from '../../domain/item'
import type { ItemRepository } from '../../storage/repository'
import type { SettingsRepository } from '../../storage/settings-repository'
import { useWide } from '../auth/AuthLayout'
import { BUTTON, FOCUS, FOCUS_LABEL } from '../fields'
import { LogoJar } from '../Header'
import { Leaves } from '../Leaves'
import { PlanLabel } from '../PlanLabel'
import { recordStep } from '../steps'
import { AddItemsScreen } from './AddItemsScreen'
import { rawRow, type AddedItem } from './add-items'
import { ChooseMethod, ChooseMethodsWeb } from './ChooseMethod'
import { doneNote, type SavedAddition } from './done'
import { DoneStep } from './DoneStep'
import {
  currentMethodOverrides,
  methodsFor,
  runOrder,
  type ImportMethodId,
  type WiredMethodId,
} from './import-methods'
import { PasteScreen, type PdfFile } from './PasteScreen'
import { EmailScreen, StoreScreen } from './PlannedScreens'
import { prepareScreenshot as browserPrepare, type Prepare } from '../../lib/ai-import/images'
import { readScreenshotWithApp } from '../../lib/ai-import/client'
import type { ReadScreenshot } from '../../lib/ai-import/read'
import { useScreenshots } from './screenshots'
import { PhoneScreenshotsScreen, WebScreenshotsScreen } from './ScreenshotsScreens'
import { useWebLayout } from './web-layout'
import { readOrders } from './read-orders'
import { additionsFor, rowsFromReply, type ReviewRow } from './review'
import { createAppLookup } from '../../lib/barcode/client'
import type { LookupResult } from '../../lib/barcode/lookup'
import { rowFromScan, type ScannedCode } from '../../lib/barcode/rows'
import { scannerForBuild, type BarcodeScannerService } from '../../lib/scanner'
import { createMemoryBarcodeCache, type BarcodeCacheStore } from '../../storage/barcode-cache'
import type { ProductLinkReader } from '../../lib/product-link/reader'
import { createAppProductLinkReader } from '../../lib/product-link/client'
import { ReviewStep } from './ReviewStep'
import { ScanStep } from './ScanStep'

type Step = 'choose' | 'scan' | 'orders' | 'import' | 'review' | 'done'
type Method = 'paste' | 'each'

const PRIMARY = `${BUTTON} border-accent bg-accent text-surface hover:opacity-90 data-disabled:opacity-50`

/** The import options, with the landing page's names. Only the first two work now. */
const OPTIONS: readonly { id: string; name: string; detail: string; now: boolean }[] = [
  {
    id: 'paste',
    name: 'Paste text or screenshots',
    detail: "From your shop's order page or app",
    now: true,
  },
  { id: 'each', name: 'Add each item', detail: 'Type items in one at a time', now: true },
  {
    id: 'camera',
    name: 'Scan with your camera',
    detail: 'Point at a receipt or a product barcode',
    now: false,
  },
  {
    id: 'upload',
    name: 'Upload an export',
    detail: 'CSV or PDF order history from the shop',
    now: false,
  },
  {
    id: 'email',
    name: 'Receipt emails',
    detail: 'Needs a Gmail or Outlook connection in Claude',
    now: false,
  },
  {
    id: 'browser',
    name: 'Claude opens the shop for me',
    detail: 'Needs a paid plan with browser control',
    now: false,
  },
]

/**
 * A step's main button, kept in view at the bottom of the dialog's scrolling body while a long
 * list scrolls under it (small screens). The page colour hides what scrolls behind it.
 */
const STICKY_ACTIONS = 'sticky bottom-0 -mb-4 flex flex-col items-start gap-2 bg-bg py-3'

function Steps({ step }: { step: Step }) {
  const steps: readonly [Step, string][] = [
    ['orders', 'Orders'],
    ['review', 'Review'],
    ['done', 'Done'],
  ]
  // Choose a method, Scan and the import screens are part of step 1 (Orders).
  const at = steps.findIndex(
    ([key]) =>
      key === (step === 'choose' || step === 'scan' || step === 'import' ? 'orders' : step),
  )
  return (
    <ol aria-label="Steps" className="m-0 flex list-none items-center gap-2 p-0 text-sm">
      {steps.map(([key, label], index) => (
        <li
          key={key}
          aria-current={index === at ? 'step' : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 last:flex-none"
        >
          <span
            aria-hidden="true"
            className={`grid size-[26px] flex-none place-items-center rounded-full border text-xs font-semibold md:size-6 md:font-bold ${
              index === at
                ? 'border-2 border-accent bg-accent/12 text-accent'
                : index < at
                  ? 'border-accent bg-accent text-surface'
                  : 'border-edge bg-surface text-muted'
            }`}
          >
            {index < at ? '✓' : index + 1}
          </span>
          <span
            className={
              index === at ? 'font-semibold text-ink md:font-bold' : 'text-muted md:font-medium'
            }
          >
            {label}
          </span>
          {index < at && <span className="sr-only"> (done)</span>}
          {index < steps.length - 1 && (
            <span
              aria-hidden="true"
              className="h-px min-w-3 flex-1 bg-line md:h-0.5 md:rounded-full md:bg-ink/15"
            />
          )}
        </li>
      ))}
    </ol>
  )
}

// ---------------------------------------------------------------------------------------------
// Orders

function OrdersStep({
  onRead,
  onAddEach,
}: {
  onRead: (text: string) => void
  onAddEach: () => void
}) {
  const [method, setMethod] = useState<Method>('paste')
  const [text, setText] = useState('')

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted">
        Tell me how your orders get in, then add them. I&apos;ll put everything on the right shelf.
      </p>
      <RadioGroup
        value={method}
        onChange={(value) => setMethod(value as Method)}
        className="flex flex-col gap-2"
      >
        <Label className="font-display text-lg font-semibold">How Should Orders Get In?</Label>
        {OPTIONS.map((option) => (
          <Radio
            key={option.id}
            value={option.id}
            isDisabled={!option.now}
            className={({ isSelected, isDisabled }) =>
              `group flex min-h-[44px] cursor-default items-center gap-3 rounded-xl border p-3 ${FOCUS_LABEL} ${
                isSelected ? 'border-accent bg-surface-2' : 'border-line bg-surface'
              } ${isDisabled ? 'text-muted' : ''}`
            }
          >
            {({ isSelected }) => (
              <>
                <span
                  aria-hidden="true"
                  className={`grid size-5 flex-none place-items-center rounded-full border-2 ${
                    isSelected ? 'border-accent' : 'border-edge'
                  }`}
                >
                  {isSelected && <span className="size-2.5 rounded-full bg-accent" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{option.name}</span>
                  <span className="text-sm text-muted">{option.detail}</span>
                </span>
                <PlanLabel now={option.now} />
              </>
            )}
          </Radio>
        ))}
      </RadioGroup>

      {method === 'paste' ? (
        <section aria-labelledby="fill-orders-heading" className="flex flex-col gap-3">
          <h3 id="fill-orders-heading" className="font-display text-lg font-semibold">
            Your Orders
          </h3>
          <TextField value={text} onChange={setText} className="flex flex-col gap-1">
            <Label className="text-sm font-semibold">Order text</Label>
            <TextArea
              rows={6}
              maxLength={40000}
              placeholder="Paste order text here, from your shop's order page or app."
              className={`w-full rounded-xl border border-edge bg-surface p-3 text-[max(1rem,16px)] text-ink ${FOCUS}`}
            />
            <Text slot="description" className="text-sm text-muted">
              Screenshots are planned.
            </Text>
          </TextField>
          <div className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
            <p className="font-semibold">Nothing leaves your device yet.</p>
            <p className="text-muted">
              For now Shelfie reads example orders on this device. Later, reading an order will send
              its text to Claude, and only when you press Read my orders, each time. Shelfie keeps
              the items it finds, not the text.
            </p>
          </div>
        </section>
      ) : null}
      {/* Directly in the step (not in the section), so it can stay in view over the whole step. */}
      {method === 'paste' ? (
        <div className={STICKY_ACTIONS}>
          <Button isDisabled={text.trim() === ''} onPress={() => onRead(text)} className={PRIMARY}>
            Read my orders
          </Button>
        </div>
      ) : (
        <div className={STICKY_ACTIONS}>
          <Button onPress={onAddEach} className={PRIMARY}>
            Add an item
          </Button>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// The dialog

interface FillDialogProps {
  repository: ItemRepository
  /** The user's preferences (the scan tip's "Got it"). */
  settings?: SettingsRepository | undefined
  items: readonly Item[]
  householdId: string
  today: IsoDate
  onClose: () => void
  /** Methods switched on (Scan in the phone app; import-methods.ts). */
  nowMethods?: ReadonlySet<WiredMethodId>
  /** The barcode scanner: the phone's camera in the app, none on the web (lib/scanner). */
  scanner?: BarcodeScannerService | null
  /** The device's barcode lookup cache (the account's database in the app). */
  barcodeCache?: BarcodeCacheStore | undefined
  /** Looks one barcode up; the app's queued lookup unless a test gives one. */
  lookup?: (code: string) => Promise<LookupResult>
  /** Upload screenshots: prepares a chosen file (the browser's canvas unless a test gives one). */
  prepareScreenshot?: Prepare
  /** Upload screenshots: reads one picture (the ai-import function unless a test gives one). */
  readScreenshot?: ReadScreenshot
  /** Test seam for the device-first product reader. */
  productLinkReader?: ProductLinkReader
}

/** The import method's short name, for Review's Tell us (Scan, Paste and so on). */
const METHOD_SHORT: Record<WiredMethodId, string> = {
  scan: 'Scan',
  paste: 'Paste',
  screenshots: 'Screenshot',
  add: 'Add item',
}

export function FillDialog({
  repository,
  settings,
  items,
  householdId,
  today,
  onClose,
  nowMethods: requestedMethods = currentMethodOverrides(),
  scanner: givenScanner,
  barcodeCache,
  lookup: givenLookup,
  prepareScreenshot = browserPrepare,
  readScreenshot = readScreenshotWithApp,
  productLinkReader: givenProductLinkReader,
}: FillDialogProps) {
  const wide = useWide()
  const web = useWebLayout()
  const [scanner] = useState(() => (givenScanner === undefined ? scannerForBuild() : givenScanner))
  const [productLinkReader] = useState(
    () => givenProductLinkReader ?? createAppProductLinkReader(settings),
  )
  const [lookup] = useState(
    () =>
      givenLookup ??
      createAppLookup({ settings, cache: barcodeCache ?? createMemoryBarcodeCache() }),
  )
  // Scan is on only where there is a scanner that says the device can scan.
  const [scanSupported, setScanSupported] = useState(false)
  useEffect(() => {
    let active = true
    void scanner
      ?.isSupported()
      .then((supported) => {
        if (active) setScanSupported(supported)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [scanner])
  const nowMethods = new Set(
    [...requestedMethods].filter((id) => id !== 'scan' || (scanner !== null && scanSupported)),
  )
  // Choose a method comes first, for everyone (first run and the Fill my shelves button).
  const [step, setStep] = useState<Step>('choose')
  // The error screen's "Last steps" (steps.ts).
  useEffect(() => {
    if (step === 'review') recordStep('Review')
    if (step === 'scan') recordStep('Scan')
  }, [step])
  const [method, setMethod] = useState<WiredMethodId>('paste')
  // The web flow: what's ticked on Choose a method, the screen open now, the ticked screens still
  // to come, whether Add each item waits on Done, and the raw rows read so far (one Review).
  const [ticked, setTicked] = useState<Set<ImportMethodId>>(new Set())
  const [screen, setScreen] = useState<ImportMethodId>('paste')
  const [queue, setQueue] = useState<ImportMethodId[]>([])
  const [addNext, setAddNext] = useState(false)
  const [collected, setCollected] = useState<unknown[]>([])
  const [pasteText, setPasteText] = useState('')
  const [pdfs, setPdfs] = useState<PdfFile[]>([])
  const [added, setAdded] = useState<AddedItem[]>([])
  const screenHeading = useRef<HTMLHeadingElement>(null)
  // Scans: pictures in memory only, dropped after reading and when the dialog closes.
  const [rows, setRows] = useState<ReviewRow[]>([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<SavedAddition[]>([])
  const [note, setNote] = useState('')
  const [undoing, setUndoing] = useState(false)
  const [error, setError] = useState('')
  const stepHeading = useRef<HTMLHeadingElement>(null)

  // Move focus to the new step's heading, so keyboard and screen reader users start at the top.
  useEffect(() => {
    if (step === 'review') {
      document.querySelector<HTMLElement>('[data-step-heading]')?.focus()
      stepHeading.current?.focus()
    }
    if (step === 'done') stepHeading.current?.focus()
  }, [step])
  useEffect(() => {
    if (step === 'import') screenHeading.current?.focus()
  }, [step, screen])

  const toReview = (found: ReviewRow[], empty: string) => {
    if (found.length === 0) {
      setError(empty)
      return
    }
    setRows(found)
    setStep('review')
  }

  const read = async (text: string) => {
    setError('')
    try {
      toReview(
        rowsFromReply(await readOrders(text), today),
        "I couldn't find any items in that text.",
      )
    } catch (cause) {
      console.error('Shelfie: could not read the orders', cause)
      setError("Couldn't read that. Try again.")
    }
  }

  // Scanned barcodes become rows for Review, in the reader's raw shape (lib/barcode/rows.ts).
  const reviewScans = (scanned: readonly ScannedCode[]) => {
    setError('')
    toReview(
      rowsFromReply({ rows: scanned.map((scan) => rowFromScan(scan, today)) }, today),
      "I couldn't find any barcodes in those scans.",
    )
  }

  const add = async () => {
    setSaving(true)
    const before = new Map(items.map((item) => [item.id, item]))
    const { additions, skipped } = additionsFor(rows, items, householdId, today, {
      item: () => crypto.randomUUID(),
      purchase: () => crypto.randomUUID(),
    })
    const done: SavedAddition[] = []
    for (const addition of additions) {
      try {
        await repository.putWithPurchase(addition.item, addition.purchase)
        const previous = addition.topsUp !== undefined ? before.get(addition.item.id) : undefined
        done.push({
          id: addition.item.id,
          name: addition.item.name,
          brand: addition.item.brand,
          unit: addition.item.unit,
          category: addition.item.category,
          group: addition.item.group,
          count: addition.purchase.quantity,
          ...(previous ? { before: previous } : {}),
        })
      } catch (cause) {
        console.error('Shelfie: could not add an item', cause)
      }
    }
    const failed = additions.length - done.length + skipped.length
    const leftOff = rows.filter((row) => row.draft.mark === 'return').length
    setSaved(done)
    setNote(doneNote(leftOff, failed))
    setSaving(false)
    setStep('done')
  }

  // Undo all: new items come off the shelves, topped-up ones go back to what they were; then the
  // same rows are back in Review to change and add again.
  const undoAll = async () => {
    setUndoing(true)
    for (const item of saved) {
      try {
        if (item.before) await repository.put(item.before)
        else await repository.remove(item.id)
      } catch (cause) {
        console.error('Shelfie: could not undo an item', cause)
      }
    }
    setSaved([])
    setUndoing(false)
    setStep('review')
  }

  const fillMore = () => {
    setRows([])
    setSaved([])
    setNote('')
    setError('')
    setCollected([])
    setQueue([])
    setAddNext(false)
    setPasteText('')
    setPdfs([])
    setAdded([])
    shots.clear()
    setStep('choose')
  }

  // ----- The web flow -----

  const openScreen = (id: ImportMethodId) => {
    setScreen(id)
    if (id === 'scan' || id === 'paste' || id === 'screenshots' || id === 'add') setMethod(id)
    setError('')
    setStep('import')
  }

  /** Continue on Choose a method: the ticked methods in order, Add each item last (on Done). */
  const startTicked = () => {
    const order = runOrder(ticked)
    const imports = order.filter((id) => id !== 'add')
    const [first, ...rest] = imports
    setCollected([])
    setAddNext(order.includes('add') && first !== undefined)
    setQueue(rest)
    openScreen(first ?? 'add')
  }

  /** One screen's rows are in: on to the next ticked screen, or to Review with all of them. */
  const finishScreen = (found: readonly unknown[]) => {
    const all = [...collected, ...found]
    const [next, ...rest] = queue
    if (next !== undefined) {
      setCollected(all)
      setQueue(rest)
      openScreen(next)
      return
    }
    setCollected([])
    toReview(rowsFromReply({ rows: all }, today), "I couldn't find any items to review.")
  }

  const readPasted = async () => {
    setError('')
    try {
      const reply = await readOrders(pasteText)
      if (reply.rows.length === 0) {
        setError("I couldn't find any items in that text.")
        return
      }
      finishScreen(reply.rows)
    } catch (cause) {
      console.error('Shelfie: could not read the orders', cause)
      setError("Couldn't read that. Try again.")
    }
  }

  const reviewAdded = () => {
    setError('')
    finishScreen(added.map((item) => rawRow(item, today)))
    setAdded([])
  }

  // Upload screenshots: the pictures, read one at a time; their items go on like any screen's.
  const finishLatest = useRef(finishScreen)
  finishLatest.current = finishScreen
  const shots = useScreenshots({
    prepare: prepareScreenshot,
    readOne: readScreenshot,
    today,
    onRows: (found) => finishLatest.current(found),
  })

  /** Done's "Next: Add each item", when it was ticked with other methods. */
  const nextAdd = () => {
    setAddNext(false)
    setRows([])
    setSaved([])
    setNote('')
    setQueue([])
    setCollected([])
    openScreen('add')
  }

  const choose = (id: WiredMethodId) => {
    setMethod(id)
    setError('')
    if (id === 'scan') setStep('scan')
    else if (id === 'paste') setStep('orders')
    else if (id === 'screenshots') openScreen('screenshots')
    else openScreen('add')
  }

  /** The phone's method row: another switched-on method (planned ones can't be pressed). */
  const choosePhone = (id: ImportMethodId) => {
    if (id === 'scan' || id === 'paste' || id === 'screenshots' || id === 'add') choose(id)
  }

  const phoneMethods = methodsFor(false, nowMethods)
  const webMethods = methodsFor(true, nowMethods)
  // Phone: the bar says where you are, with a back button (Review back to the method, Done to the
  // shelves). Web: the "Shelfie / Fill My Shelves" header on every step.
  // The phone's import screens (Upload screenshots) have the bar too, back to Choose a method.
  const phoneTitle =
    step === 'review'
      ? `Review ${rows.length} item${rows.length === 1 ? '' : 's'}`
      : step === 'done'
        ? 'All done'
        : step === 'import' && !web
          ? 'Fill my shelves'
          : null
  const back = () => {
    if (step === 'review') {
      if (method === 'screenshots') openScreen('screenshots')
      else if (method === 'add') openScreen('add')
      else setStep(method === 'scan' ? 'scan' : method === 'paste' ? 'orders' : 'choose')
    } else if (step === 'import') setStep('choose')
    else onClose()
  }

  // One full-window screen on every width (the design fills the window both ways), with the
  // leaves of the Create account screen. The page background is on the overlay, so the leaves
  // (behind everything, fixed) show through.
  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      isDismissable
      className="fixed inset-0 z-20 flex bg-bg"
    >
      <Modal className="flex h-dvh w-full min-w-0 flex-col">
        <Dialog className="relative flex min-h-0 flex-1 flex-col safe-top safe-x safe-bottom outline-none">
          <Leaves corners="both" />
          <Heading slot="title" className="sr-only">
            Fill my shelves
          </Heading>
          <div className="flex flex-none flex-col gap-3 px-4 pt-3 md:gap-4 md:px-[5vw] md:pt-6">
            {phoneTitle !== null && (!wide || (step === 'import' && !web)) ? (
              <div className="flex items-center gap-2.5">
                <Button
                  onPress={back}
                  aria-label={
                    step === 'review'
                      ? 'Back'
                      : step === 'import'
                        ? 'Back to Choose a method'
                        : 'Back to my shelves'
                  }
                  className={`grid size-[44px] flex-none place-items-center rounded-xl border border-edge bg-surface text-ink hover:bg-surface-2 ${FOCUS}`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    aria-hidden="true"
                    className="fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
                  >
                    <path d="M15 5l-7 7 7 7" />
                  </svg>
                </Button>
                {step === 'review' ? (
                  <h2
                    ref={stepHeading}
                    tabIndex={-1}
                    className="m-0 font-display text-[22px] leading-tight font-semibold outline-none"
                  >
                    {phoneTitle}
                  </h2>
                ) : (
                  <p className="m-0 font-display text-[22px] leading-tight font-semibold">
                    {phoneTitle}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <LogoJar className="size-8 md:size-10" />
                <p
                  aria-hidden="true"
                  className="m-0 flex min-w-0 items-center gap-2.5 font-display text-[22px] leading-tight font-semibold md:gap-3.5 md:text-[26px]"
                >
                  <span className="hidden md:inline">Shelfie</span>
                  <span className="hidden font-sans text-sm font-normal text-muted md:inline">
                    /
                  </span>
                  <span>Fill My Shelves</span>
                </p>
                {/* 36px on the web (design, 8 Dec 2026), drawn inside a 44px target. */}
                <Button
                  onPress={onClose}
                  aria-label="Close Fill my shelves"
                  className={`group ml-auto grid size-[44px] flex-none place-items-center rounded-xl md:-mr-1 ${FOCUS}`}
                >
                  <span className="grid size-[44px] place-items-center rounded-xl border border-edge bg-surface text-ink group-hover:bg-surface-2 md:size-[36px] md:rounded-[10px]">
                    <svg
                      viewBox="0 0 16 16"
                      width="16"
                      height="16"
                      aria-hidden="true"
                      className="fill-none stroke-current [stroke-width:2] [stroke-linecap:round]"
                    >
                      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                    </svg>
                  </span>
                </Button>
              </div>
            )}
            <Steps step={step} />
          </div>
          <div
            data-scroll-region
            className={`relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-4 md:px-[5vw] md:pt-4 ${
              step === 'choose' || step === 'done' || step === 'import' ? 'md:pb-8' : ''
            }`}
          >
            {error && (
              <p role="alert" className="m-0 mb-3 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            {step === 'choose' &&
              (web ? (
                <ChooseMethodsWeb
                  methods={webMethods}
                  ticked={ticked}
                  onTicked={setTicked}
                  onContinue={startTicked}
                />
              ) : (
                <ChooseMethod methods={phoneMethods} onChoose={choose} />
              ))}
            {step === 'import' && screen === 'paste' && (
              <PasteScreen
                methods={webMethods}
                headingRef={screenHeading}
                text={pasteText}
                pdfs={pdfs}
                onText={setPasteText}
                onPdfs={setPdfs}
                onRead={() => void readPasted()}
                onChoose={openScreen}
              />
            )}
            {step === 'import' && screen === 'add' && (
              <AddItemsScreen
                methods={web ? webMethods : phoneMethods}
                web={web}
                headingRef={screenHeading}
                today={today}
                items={added}
                onItems={setAdded}
                onReview={reviewAdded}
                onChoose={web ? openScreen : choosePhone}
                reader={productLinkReader}
              />
            )}
            {step === 'import' &&
              screen === 'screenshots' &&
              (web ? (
                <WebScreenshotsScreen
                  methods={webMethods}
                  headingRef={screenHeading}
                  shots={shots}
                  onChoose={openScreen}
                />
              ) : (
                <PhoneScreenshotsScreen
                  methods={phoneMethods}
                  headingRef={screenHeading}
                  shots={shots}
                  onChoose={choosePhone}
                />
              ))}
            {step === 'import' && screen === 'email' && (
              <EmailScreen methods={webMethods} headingRef={screenHeading} onChoose={openScreen} />
            )}
            {step === 'import' && screen === 'store' && (
              <StoreScreen methods={webMethods} headingRef={screenHeading} onChoose={openScreen} />
            )}
            {step === 'orders' && (
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
                <OrdersStep
                  onRead={(text) => void read(text)}
                  onAddEach={() => openScreen('add')}
                />
              </div>
            )}
            {step === 'review' && (
              <div
                className={`mx-auto flex w-full flex-col ${wide ? 'max-w-[72rem]' : 'max-w-2xl'}`}
              >
                <ReviewStep
                  key={rows.map((row) => row.key).join()}
                  rows={rows}
                  items={items}
                  today={today}
                  wide={wide}
                  method={METHOD_SHORT[method]}
                  saving={saving}
                  onRows={setRows}
                  onAdd={() => void add()}
                />
              </div>
            )}
            {step === 'done' && (
              <div
                className={`mx-auto flex min-h-0 w-full flex-1 flex-col ${wide ? 'max-w-[72rem]' : 'max-w-2xl'}`}
              >
                <DoneStep
                  saved={saved}
                  note={note}
                  wide={wide}
                  headingRef={stepHeading}
                  onSeeShelves={onClose}
                  onFillMore={fillMore}
                  onUndoAll={() => void undoAll()}
                  undoing={undoing}
                  {...(addNext ? { next: { label: 'Next: Add each item', onPress: nextAdd } } : {})}
                />
              </div>
            )}
          </div>
          {step === 'scan' && scanner && (
            <ScanStep
              methods={phoneMethods}
              scanner={scanner}
              lookup={lookup}
              settings={settings}
              onDone={reviewScans}
              onBack={() => setStep('choose')}
              onChoose={choose}
            />
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
