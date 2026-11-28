// Scan receipts or barcodes (design canvas "A · 2a Scan receipts or barcodes", 28 Nov 2026): one
// full-screen camera screen, in the phone app (import-methods.ts switches Scan on there).
// - The camera fills the screen (getUserMedia, the back camera), with a rounded white frame and
//   the area outside it darkened. The screen stays dark in both themes.
// - Over it: the back button, "Scan" and the Receipt | Barcode switch; the six methods in one row
//   (Scan selected); a first-time tip until "Got it" (saved in the user's prefs); and a bottom bar
//   with the last scan and how many, the shutter, and Done.
// - Privacy: each picture is a Blob in memory only, handed to FillDialog, which reads them on Done
//   and then drops them. Nothing is written to disk or IndexedDB, nothing is uploaded here, and
//   the camera stops whenever this screen closes.
// - No camera, or permission refused: a calm white card instead, with a way back. Never technical
//   error text.

import { useEffect, useRef, useState } from 'react'
import { Button, Heading, Label, Radio, RadioGroup } from 'react-aria-components'
import type { SettingsRepository } from '../../storage/settings-repository'
import { FOCUS } from '../fields'
import { MethodIcon } from './ChooseMethod'
import type { ImportMethod, WiredMethodId } from './import-methods'
import type { ScanKind } from './read-scans'

export const SCAN_TIP =
  'Lay receipts flat in good light, or point at product barcodes. Scan as many as you like, one after another.'
export const SCAN_TIP_PRIVACY =
  'Your scans are sent to Shelfie to be read. Only the items are kept.'
export const CAMERA_BLOCKED =
  "Shelfie can't use the camera. You can allow it in Settings, or fill your shelves another way."

// Dark in both themes: ink (light mode) or bg (dark mode) behind, and the light one in front.
const SCREEN = 'bg-ink text-surface dark:bg-bg dark:text-ink'
const TILE = 'bg-surface/14 dark:bg-ink/14'
const LINE = 'border-surface dark:border-ink'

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

type Camera = { state: 'starting' } | { state: 'on' } | { state: 'blocked' }

export interface ScanStepProps {
  /** The methods, phone layout (methodsFor(false, …)): shown in one row, Scan selected. */
  methods: readonly ImportMethod[]
  scans: readonly Blob[]
  kind: ScanKind
  onKindChange: (kind: ScanKind) => void
  onCapture: (picture: Blob) => void
  onDone: () => void
  /** Back to Choose a method. */
  onBack: () => void
  /** Another method from the row (a switched-on one). */
  onChoose: (id: WiredMethodId) => void
  /** Where "Got it" is saved. Without one (tests), it is remembered for this screen only. */
  settings?: SettingsRepository | undefined
  /** The camera, for tests. */
  getCamera?: () => Promise<MediaStream>
}

const backCamera = () => {
  if (!navigator.mediaDevices?.getUserMedia) return Promise.reject(new Error('No camera'))
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
}

export function ScanStep({
  methods,
  scans,
  kind,
  onKindChange,
  onCapture,
  onDone,
  onBack,
  onChoose,
  settings,
  getCamera = backCamera,
}: ScanStepProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState<Camera>({ state: 'starting' })
  // null until the saved choice is known, so the tip never flashes for someone who dismissed it.
  const [tipShown, setTipShown] = useState<boolean | null>(settings ? null : true)
  const [thumbnail, setThumbnail] = useState<string | null>(null)

  // Start the back camera; stop every track when the screen closes.
  useEffect(() => {
    let stream: MediaStream | null = null
    let closed = false
    getCamera().then(
      (opened) => {
        if (closed) {
          for (const track of opened.getTracks()) track.stop()
          return
        }
        stream = opened
        if (video.current) {
          video.current.srcObject = opened
          void video.current.play().catch(() => {})
        }
        setCamera({ state: 'on' })
      },
      () => {
        if (!closed) setCamera({ state: 'blocked' })
      },
    )
    return () => {
      closed = true
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [getCamera])

  useEffect(() => {
    if (!settings) return
    let active = true
    settings.getUserPrefs().then(
      (prefs) => {
        if (active) setTipShown(!prefs.scanTipDismissed)
      },
      () => {
        if (active) setTipShown(true)
      },
    )
    return () => {
      active = false
    }
  }, [settings])

  // The last scan's thumbnail, from memory; the URL is released when it changes or the screen closes.
  const last = scans.at(-1)
  useEffect(() => {
    if (!last) {
      setThumbnail(null)
      return
    }
    const url = URL.createObjectURL(last)
    setThumbnail(url)
    return () => URL.revokeObjectURL(url)
  }, [last])

  const gotIt = () => {
    setTipShown(false)
    void settings?.updateUserPrefs({ scanTipDismissed: true }).catch(() => {})
  }

  const takePicture = () => {
    const source = video.current
    if (!source || source.videoWidth === 0) return
    const canvas = document.createElement('canvas')
    canvas.width = source.videoWidth
    canvas.height = source.videoHeight
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    canvas.toBlob((picture) => {
      if (picture) onCapture(picture)
    }, 'image/jpeg')
  }

  return (
    <section
      aria-labelledby="scan-heading"
      className={`absolute inset-0 z-10 flex flex-col overflow-hidden safe-top safe-x safe-bottom ${SCREEN}`}
    >
      {camera.state !== 'blocked' && (
        // The camera picture: decorative for screen readers; the shutter says what it does.
        <video
          ref={video}
          muted
          playsInline
          aria-hidden="true"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      )}

      <div className="relative z-10 flex flex-none items-center gap-2.5 px-4 pt-3">
        <Button
          aria-label="Back to Fill my shelves"
          onPress={onBack}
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
        <RadioGroup
          value={kind}
          onChange={(value) => onKindChange(value as ScanKind)}
          orientation="horizontal"
          className="ml-auto"
        >
          <Label className="sr-only">What are you scanning?</Label>
          <div className={`flex gap-0.5 rounded-[13px] p-[3px] ${TILE}`}>
            {(
              [
                ['receipt', 'Receipt'],
                ['barcode', 'Barcode'],
              ] as const
            ).map(([value, label]) => (
              <Radio
                key={value}
                value={value}
                className={({ isSelected, isFocusVisible }) =>
                  `flex min-h-[44px] cursor-default items-center rounded-[10px] px-3.5 text-[15px] font-semibold ${
                    isSelected ? 'bg-surface text-ink dark:bg-ink dark:text-bg' : ''
                  } ${isFocusVisible ? 'outline-2 outline-offset-2 outline-accent' : ''}`
                }
              >
                {label}
              </Radio>
            ))}
          </div>
        </RadioGroup>
      </div>

      {/* The six methods in one row, Scan selected (the design's dark version). */}
      <ul
        aria-label="Ways to fill your shelves"
        className="relative z-10 m-0 grid flex-none list-none grid-cols-6 gap-1.5 px-4 pt-2.5"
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
                  if (!planned && !selected && method.status === 'now') onChoose(method.id)
                }}
                className={`flex min-h-[52px] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 px-0.5 text-[11px] leading-none font-semibold ${TILE} ${
                  selected ? LINE : 'border-transparent'
                } ${planned ? 'cursor-default opacity-55' : ''} ${FOCUS}`}
              >
                <MethodIcon name={method.icon} size={18} />
                <span className="max-w-full truncate">{method.short}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {camera.state === 'blocked' ? (
        <div className="flex flex-1 items-center justify-center px-6">
          <div className="flex max-w-[22rem] flex-col items-start gap-4 rounded-2xl bg-surface p-5 text-ink">
            <p className="m-0 text-base leading-snug">{CAMERA_BLOCKED}</p>
            <Button
              onPress={onBack}
              className={`inline-flex min-h-[44px] items-center rounded-xl border border-accent bg-surface px-4 font-semibold text-accent data-hovered:bg-surface-2 ${FOCUS}`}
            >
              Back to the other ways
            </Button>
          </div>
        </div>
      ) : (
        <>
          {tipShown && (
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
          )}
          {/* The frame: the camera shows through it; outside it is darkened (under the bars,
              which sit above it with z-10). */}
          <div className="relative flex min-h-0 flex-1 px-5 py-4">
            <div
              aria-hidden="true"
              className={`flex-1 rounded-3xl border-2 ${LINE} shadow-[0_0_0_100vmax] shadow-ink/55 dark:shadow-bg/55`}
            />
          </div>
        </>
      )}

      <div className="relative z-10 flex flex-none items-center justify-between gap-3 bg-linear-to-t from-ink to-transparent px-5 pt-4 pb-5 dark:from-bg">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {thumbnail && (
            <img
              src={thumbnail}
              alt=""
              className="h-14 w-12 flex-none rounded-lg border-2 border-surface object-cover dark:border-ink"
            />
          )}
          <p aria-live="polite" className="m-0 text-[15px] font-semibold">
            {scans.length > 0 ? `${scans.length} scanned` : ''}
          </p>
        </div>
        <Button
          aria-label="Take picture"
          isDisabled={camera.state !== 'on'}
          onPress={takePicture}
          className={`grid size-[72px] flex-none place-items-center rounded-full border-4 border-surface data-disabled:opacity-50 dark:border-ink ${FOCUS}`}
        >
          <span aria-hidden="true" className="size-14 rounded-full bg-surface dark:bg-ink" />
        </Button>
        <div className="flex flex-1 justify-end">
          <Button
            isDisabled={scans.length === 0}
            onPress={onDone}
            className={`inline-flex min-h-[48px] items-center rounded-xl bg-accent px-5 text-base font-semibold text-surface data-disabled:opacity-50 ${FOCUS}`}
          >
            Done
          </Button>
        </div>
      </div>
    </section>
  )
}
