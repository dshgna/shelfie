// Scan barcodes (design 2a, owner's spec 28 Nov 2026): one full-screen camera screen in the phone
// app. Barcodes are read on the phone (@capacitor-mlkit/barcode-scanning, src/lib/scanner); no
// camera image is ever saved or sent.
// 1. The first time, before the camera: "Look up product names online?" (CLAUDE.md rule 7: a
//    lookup sends the barcode number, so it is opt-in, default off). The answer is saved in the
//    user's prefs and can be changed in Account settings.
// 2. The camera permission, asked once when Scan opens. Refused: a calm screen with Open Settings
//    and Add items another way. Never a loop of prompts.
// 3. The camera behind the page (the scanner's transparent web view), and over it: back, "Scan",
//    the Receipt | Barcode switch (Receipt is Planned), the method row in its dark version, a
//    first-time tip ("?" brings it back), and a bottom bar with the last scan, how many, the
//    shutter (disabled: barcodes are read automatically; it is for receipts) and Done.
// The same barcode is ignored for 2 seconds after it is read; scanned again later it adds 1 to
// its row. Lookups (when on) run one at a time and never hold up scanning. The scanner is stopped
// on back, Done, unmount and any error.

import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useEffect, useRef, useState } from 'react'
import { Button, Heading, Label, Radio, RadioGroup } from 'react-aria-components'
import type { BarcodeLookupChoice } from '../../domain/user'
import type { LookupResult } from '../../lib/barcode/lookup'
import { placeholderName, type ScannedCode } from '../../lib/barcode/rows'
import { normaliseBarcode } from '../../lib/barcode/validate'
import type { BarcodeScannerService } from '../../lib/scanner'
import type { SettingsRepository } from '../../storage/settings-repository'
import { containerIcon } from '../containerIcons'
import { FOCUS } from '../fields'
import { PlanLabel } from '../PlanLabel'
import { MethodIcon } from './ChooseMethod'
import type { ImportMethod, WiredMethodId } from './import-methods'

export const SCAN_TIP =
  'Lay receipts flat in good light, or point at product barcodes. Scan as many as you like, one after another.'
/** Replaces the design's line (scans aren't sent to be read: barcodes are read on the phone). */
export const SCAN_TIP_PRIVACY =
  'Barcodes are read on your phone. If you turn on online lookup, only the barcode number is sent, through Shelfie, to Open Food Facts to find the product name.'
export const LOOKUP_QUESTION = 'Look up product names online?'
export const LOOKUP_EXPLAINED =
  'Barcodes are read on your phone. If you say yes, only the barcode number is sent, through Shelfie, to Open Food Facts (a free, open database) to find the product name. Nothing else about you or your shelves is sent.'
export const CAMERA_NEEDED = 'Shelfie needs the camera to scan barcodes.'
export const LOOKUP_FAILED = "Couldn't look this one up. You can name it in Review."
/** How long the same barcode is ignored after it is read. */
export const REPEAT_IGNORE_MS = 2000

// Dark in both themes: ink (light mode) or bg (dark mode) behind, and the light one in front.
const SCREEN = 'text-surface dark:text-ink'
const DARK_BACK = 'bg-ink dark:bg-bg'
const TILE = 'bg-surface/14 dark:bg-ink/14'
const LINE = 'border-surface dark:border-ink'
const PILL = `inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-base font-semibold ${FOCUS}`

function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      className="fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

type Phase = 'starting' | 'ask' | 'denied' | 'scanning'

export interface ScanStepProps {
  /** The methods, phone layout: shown in one row, Scan selected. */
  methods: readonly ImportMethod[]
  scanner: BarcodeScannerService
  /** Looks one barcode up (queued, one at a time); used only when the person said yes. */
  lookup: (code: string) => Promise<LookupResult>
  settings?: SettingsRepository | undefined
  /** The camera is behind the page (the phone app): the screen is transparent while scanning. */
  cameraBehind?: boolean
  onDone: (scans: ScannedCode[]) => void
  /** Back to Choose a method. */
  onBack: () => void
  /** Another switched-on method from the row. */
  onChoose: (id: WiredMethodId) => void
  /** Clock, for tests. */
  now?: () => number
}

export function ScanStep({
  methods,
  scanner,
  lookup,
  settings,
  cameraBehind = Capacitor.isNativePlatform(),
  onDone,
  onBack,
  onChoose,
  now = Date.now,
}: ScanStepProps) {
  const [phase, setPhase] = useState<Phase>('starting')
  const [choice, setChoice] = useState<BarcodeLookupChoice>('off')
  const [tipShown, setTipShown] = useState(false)
  const [scans, setScans] = useState<ScannedCode[]>([])
  const [lastCode, setLastCode] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const lastRead = useRef(new Map<string, number>())
  const seen = useRef(new Set<string>())
  const choiceRef = useRef<BarcodeLookupChoice>('off')
  const alive = useRef(true)

  const stop = () => {
    void scanner.stop().catch(() => {})
  }

  const onRead = (raw: string, format: string) => {
    const code = normaliseBarcode(raw, format)
    if (code === null) return
    const time = now()
    const previous = lastRead.current.get(code)
    lastRead.current.set(code, time)
    if (previous !== undefined && time - previous < REPEAT_IGNORE_MS) return
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    }
    const isNew = !seen.current.has(code)
    seen.current.add(code)
    setScans((current) =>
      isNew
        ? [...current, { code, count: 1 }]
        : current.map((scan) => (scan.code === code ? { ...scan, count: scan.count + 1 } : scan)),
    )
    setLastCode(code)
    // Look a new code up (when on), without holding up scanning.
    if (isNew && choiceRef.current === 'on') {
      void lookup(code).then((result) => {
        if (!alive.current) return
        setScans((current) =>
          current.map((scan) => (scan.code === code ? { ...scan, result } : scan)),
        )
      })
    }
  }

  const openCamera = async (cancelled: () => boolean = () => false) => {
    try {
      let permission = await scanner.checkPermission()
      if (permission === 'prompt') permission = await scanner.requestPermission()
      if (cancelled()) return
      if (permission !== 'granted') {
        setPhase('denied')
        return
      }
      setPhase('scanning')
      await scanner.start((barcode) => onRead(barcode.value, barcode.format))
      if (cancelled() || !alive.current) stop()
    } catch {
      stop()
      if (!cancelled()) setPhase('denied')
    }
  }

  // Ask the question first (only once), then the camera.
  useEffect(() => {
    alive.current = true
    let cancelled = false
    void (async () => {
      const prefs = settings ? await settings.getUserPrefs().catch(() => null) : null
      if (cancelled) return
      setTipShown(prefs ? !prefs.scanTipDismissed : true)
      const saved = prefs?.barcodeLookup ?? 'ask'
      setChoice(saved)
      choiceRef.current = saved
      if (saved === 'ask') setPhase('ask')
      else await openCamera(() => cancelled)
    })()
    return () => {
      cancelled = true
      alive.current = false
      stop()
    }
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const answer = async (on: boolean) => {
    const next: BarcodeLookupChoice = on ? 'on' : 'off'
    setChoice(next)
    choiceRef.current = next
    await settings?.updateUserPrefs({ barcodeLookup: next }).catch(() => {})
    await openCamera()
  }

  // "Scanned Gel Cleanser, 2 scanned", whenever the count or a name changes.
  const total = scans.reduce((sum, scan) => sum + scan.count, 0)
  const last = scans.find((scan) => scan.code === lastCode)
  const lastName =
    last?.result?.status === 'found' ? last.result.name : last ? placeholderName(last.code) : ''
  useEffect(() => {
    if (lastName) setAnnouncement(`Scanned ${lastName}, ${total} scanned`)
  }, [lastName, total])

  const lastLine = !last
    ? ''
    : choice === 'on' && last.result === undefined
      ? 'Looking up...'
      : last.result?.status === 'error'
        ? LOOKUP_FAILED
        : lastName

  const gotIt = () => {
    setTipShown(false)
    void settings?.updateUserPrefs({ scanTipDismissed: true }).catch(() => {})
  }

  const leave = (then: () => void) => {
    stop()
    then()
  }

  // Transparent over the camera while scanning in the phone app; dark otherwise.
  const transparent = cameraBehind && phase === 'scanning'

  return (
    <section
      aria-labelledby="scan-heading"
      className={`barcode-scanner-modal absolute inset-0 z-10 flex flex-col overflow-x-hidden overflow-y-auto safe-top safe-x safe-bottom ${SCREEN} ${transparent ? '' : DARK_BACK}`}
    >
      <div className="relative z-10 flex flex-none flex-wrap items-center gap-2 px-4 pt-3">
        <Button
          aria-label="Back to Fill my shelves"
          onPress={() => leave(onBack)}
          className={`grid size-[44px] flex-none place-items-center rounded-xl ${TILE} ${FOCUS}`}
        >
          <BackIcon />
        </Button>
        <Heading
          id="scan-heading"
          level={2}
          className="m-0 font-display text-[22px] leading-none font-semibold"
        >
          Scan
        </Heading>
        <RadioGroup value="barcode" orientation="horizontal" className="ml-auto min-w-0">
          <Label className="sr-only">What are you scanning?</Label>
          <div className={`flex gap-0.5 rounded-[13px] p-[3px] ${TILE}`}>
            <Radio
              value="receipt"
              isDisabled
              aria-label="Receipt, Planned"
              className="flex min-h-[44px] cursor-default items-center gap-1 rounded-[10px] px-2 text-sm font-semibold opacity-70"
            >
              Receipt
              <PlanLabel now={false} />
            </Radio>
            <Radio
              value="barcode"
              className={({ isFocusVisible }) =>
                `flex min-h-[44px] cursor-default items-center rounded-[10px] bg-surface px-3 text-sm font-semibold text-ink dark:bg-ink dark:text-bg ${
                  isFocusVisible ? 'outline-2 outline-offset-2 outline-accent' : ''
                }`
              }
            >
              Barcode
            </Radio>
          </div>
        </RadioGroup>
      </div>

      {/* The six methods in one row, Scan selected (the design's dark version). */}
      <ul
        aria-label="Ways to fill your shelves"
        className="relative z-10 m-0 grid flex-none list-none grid-cols-6 gap-1 px-4 pt-2.5"
      >
        {methods.map((method) => {
          const selected = method.id === 'scan'
          const planned = method.status === 'planned'
          return (
            <li key={method.id} className="min-w-0">
              <button
                type="button"
                aria-disabled={planned || undefined}
                aria-current={selected ? 'true' : undefined}
                aria-label={planned ? `${method.name}, Planned` : method.name}
                onClick={() => {
                  if (!planned && !selected && method.status === 'now') {
                    leave(() => onChoose(method.id))
                  }
                }}
                className={`flex h-16 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 px-0.5 ${TILE} ${
                  selected ? LINE : 'border-transparent'
                } ${planned ? 'cursor-default opacity-55' : ''} ${FOCUS}`}
              >
                <MethodIcon name={method.icon} size={18} />
                <span className="max-w-full truncate text-[11px] leading-none font-semibold">
                  {method.short}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {phase === 'ask' && (
        <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-4">
          <div className="flex max-w-[24rem] flex-col gap-3 rounded-2xl bg-surface p-5 text-ink">
            <h3 className="m-0 font-display text-xl font-semibold">{LOOKUP_QUESTION}</h3>
            <p className="m-0 text-[15px] leading-snug">{LOOKUP_EXPLAINED}</p>
            <div className="flex flex-col gap-2">
              <Button
                onPress={() => void answer(true)}
                className={`${PILL} bg-accent text-surface`}
              >
                Yes, look up barcodes
              </Button>
              <Button
                onPress={() => void answer(false)}
                className={`${PILL} border border-edge bg-surface text-ink`}
              >
                No, I&apos;ll type names
              </Button>
            </div>
          </div>
        </div>
      )}

      {phase === 'denied' && (
        <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-4">
          <div className="flex max-w-[22rem] flex-col items-stretch gap-3 rounded-2xl bg-surface p-5 text-ink">
            <p className="m-0 text-base leading-snug">{CAMERA_NEEDED}</p>
            <Button
              onPress={() => void scanner.openSettings().catch(() => {})}
              className={`${PILL} bg-accent text-surface`}
            >
              Open Settings
            </Button>
            <Button
              onPress={() => leave(onBack)}
              className={`${PILL} border border-accent bg-surface text-accent`}
            >
              Add items another way
            </Button>
          </div>
        </div>
      )}

      {(phase === 'scanning' || phase === 'starting') && (
        <>
          {tipShown ? (
            <div className="relative z-10 mx-4 mt-2.5 flex flex-none items-start gap-3 rounded-2xl bg-surface p-3.5 text-ink shadow-lg shadow-ink/20">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="m-0 text-[15px] leading-snug">{SCAN_TIP}</p>
                <p className="m-0 text-[13px] leading-snug text-muted">{SCAN_TIP_PRIVACY}</p>
              </div>
              <Button
                onPress={gotIt}
                className={`inline-flex min-h-[44px] flex-none items-center rounded-full border border-accent bg-surface px-3.5 text-sm font-semibold text-accent data-hovered:bg-surface-2 ${FOCUS}`}
              >
                Got it
              </Button>
            </div>
          ) : (
            <div className="relative z-10 flex flex-none justify-end px-4 pt-2">
              <Button
                aria-label="Show the scanning tip"
                onPress={() => setTipShown(true)}
                className={`grid size-[44px] place-items-center rounded-full text-lg font-bold ${TILE} ${FOCUS}`}
              >
                ?
              </Button>
            </div>
          )}
          {/* The frame: the camera shows through it; outside it is darkened. */}
          <div className="relative flex min-h-[8rem] flex-1 px-5 py-4">
            <div
              aria-hidden="true"
              className={`flex-1 rounded-3xl border-2 ${LINE} shadow-[0_0_0_100vmax] shadow-ink/55 dark:shadow-bg/55`}
            />
          </div>
        </>
      )}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="relative z-10 flex flex-none items-center justify-between gap-3 bg-linear-to-t from-ink to-transparent px-5 pt-4 pb-5 dark:from-bg">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {last && (
            <>
              <img
                src={containerIcon('bottle', false)}
                alt=""
                width={28}
                height={34}
                className="h-[34px] w-7 flex-none rounded-md bg-surface p-0.5"
              />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-[13px] font-semibold">{lastLine}</span>
                <span className="text-[13px]">{total} scanned</span>
              </span>
            </>
          )}
        </div>
        <Button
          aria-label="Take picture (for receipts, planned)"
          isDisabled
          className="grid size-[72px] flex-none place-items-center rounded-full border-4 border-surface opacity-50 dark:border-ink"
        >
          <span aria-hidden="true" className="size-14 rounded-full bg-surface dark:bg-ink" />
        </Button>
        <div className="flex flex-1 justify-end">
          <Button
            isDisabled={scans.length === 0}
            onPress={() => leave(() => onDone(scans))}
            className={`inline-flex min-h-[48px] items-center rounded-xl bg-accent px-5 text-base font-semibold text-surface data-disabled:opacity-50 ${FOCUS}`}
          >
            Done
          </Button>
        </div>
      </div>
    </section>
  )
}
