// Choose a method: the first step of Fill my shelves, from the design canvas's "Fill My Shelves"
// screen (web, 28 Nov 2026) and the design thread (phone). The jar asks the question in a speech
// bubble, then one card per method (import-methods.ts).
// - Phone: jar 74px, 17px bubble text, six cards in 2 columns whose equal rows fill the screen.
// - Web: the cards in a white panel that fills the window, 3 per row, the panel 32px from the bottom.
// A planned method is greyed out (muted text and line colours), says Planned, is aria-disabled
// (still reachable, so screen readers hear that it exists and isn't available yet) and does
// nothing when pressed. Rows never shrink below their content, so a short window scrolls instead.

import { useId } from 'react'
import { Mascot } from '../Mascot'
import { PlanLabel } from '../PlanLabel'
import type { ImportMethod, MethodIcon as MethodIconName, WiredMethodId } from './import-methods'

export const QUESTION = 'How do you want to fill your shelves?'

const STROKE =
  'fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

/** A method's line icon (also on the scan screen's method row). */
export function MethodIcon({ name, size = 24 }: { name: MethodIconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={STROKE}>
      {name === 'copy' && (
        <>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
        </>
      )}
      {name === 'image' && (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <circle cx="9" cy="10" r="1.8" />
          <path d="M20.5 16l-5-5-8.5 8.5" />
        </>
      )}
      {name === 'pencil' && <path d="M4 20l1-4 11-11 3 3-11 11-4 1zM14 7l3 3" />}
      {name === 'mail' && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
        </>
      )}
      {name === 'store' && (
        <>
          <path d="M4 9l1.5-4.5h13L20 9M4 9h16v1.5a2.7 2.7 0 01-5.3 0 2.7 2.7 0 01-5.4 0 2.7 2.7 0 01-5.3 0z" />
          <path d="M5.5 12v7.5h13V12M10 19.5v-4.5h4v4.5" />
        </>
      )}
      {name === 'camera' && (
        <>
          <path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
          <circle cx="12" cy="13" r="3.5" />
        </>
      )}
    </svg>
  )
}

function MethodCard({
  method,
  wide,
  onChoose,
}: {
  method: ImportMethod
  wide: boolean
  onChoose: (id: WiredMethodId) => void
}) {
  const descriptionId = useId()
  const planned = method.status === 'planned'
  const line = wide ? (method.webLine ?? method.line) : method.line
  const choose = () => {
    if (method.status === 'now') onChoose(method.id)
  }
  // On the web, Scan (phone only) is a card, not a button: it can never be pressed there.
  if (wide && method.phoneOnly) {
    return (
      <div
        data-phone-only
        className="relative flex min-w-0 flex-col justify-center gap-2 rounded-2xl border border-line bg-surface p-6"
      >
        <span
          aria-hidden="true"
          className="grid size-14 flex-none place-items-center rounded-xl bg-surface-2 text-muted"
        >
          <MethodIcon name={method.icon} />
        </span>
        <p className="m-0 text-[19px] leading-snug font-semibold text-muted">
          {method.name}
          <span className="sr-only">,</span>
          <span className="absolute top-6 right-6">
            <PlanLabel now={false} />
          </span>
        </p>
        <p className="m-0 text-[15px] leading-normal text-muted">{line}</p>
      </div>
    )
  }
  // The button holds only the name and the Planned label, so its accessible name is its own text
  // ("Paste or upload orders, Planned"); the line under it is its description. Its ::after
  // stretches over the whole card, so the card is the tap target, with the focus ring around it.
  return (
    <div
      className={`relative flex min-w-0 flex-col justify-center rounded-2xl border border-line bg-surface ${
        wide ? 'gap-2 p-6' : 'gap-1.5 p-3.5'
      } ${planned ? '' : 'hover:bg-surface-2'}`}
    >
      <span
        aria-hidden="true"
        className={`grid flex-none place-items-center rounded-xl ${wide ? 'size-14' : 'size-10'} ${
          planned ? 'bg-surface-2 text-muted' : 'bg-eu-20 text-accent'
        }`}
      >
        <MethodIcon name={method.icon} />
      </span>
      <button
        type="button"
        aria-disabled={planned || undefined}
        aria-describedby={descriptionId}
        onClick={planned ? undefined : choose}
        className={`text-left font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent ${
          wide ? 'text-[19px] leading-snug' : 'text-[15px] leading-tight'
        } ${planned ? 'cursor-default text-muted' : 'cursor-pointer text-ink'}`}
      >
        {method.name}
        {planned && (
          <>
            <span className="sr-only">,</span>
            <span className={`absolute ${wide ? 'top-6 right-6' : 'top-3.5 right-3.5'}`}>
              <PlanLabel now={false} />
            </span>
          </>
        )}
      </button>
      <p
        id={descriptionId}
        className={`m-0 text-muted ${wide ? 'text-[15px] leading-normal' : 'text-[13px] leading-snug'}`}
      >
        {line}
        {planned && <span className="sr-only"> Planned, not available yet.</span>}
      </p>
    </div>
  )
}

export function ChooseMethod({
  wide,
  methods,
  onChoose,
}: {
  wide: boolean
  /** The methods for this layout (methodsFor in import-methods.ts). */
  methods: readonly ImportMethod[]
  onChoose: (id: WiredMethodId) => void
}) {
  return (
    <div className={`flex min-h-0 flex-1 flex-col ${wide ? 'gap-4' : 'gap-3'}`}>
      <div className="flex flex-none items-end gap-2.5">
        <Mascot
          mood="happy"
          gauge={80}
          onLedge
          className={`flex-none ${wide ? 'w-[60px]' : 'w-[74px]'}`}
        />
        <p
          className={`m-0 mb-3 rounded-[16px_16px_16px_4px] border border-ink/15 bg-surface px-3.5 py-2.5 leading-snug font-medium text-ink ${
            wide ? 'text-[15px]' : 'text-[17px]'
          }`}
        >
          {QUESTION}
        </p>
      </div>
      <div
        className={
          wide
            ? 'grid flex-1 grid-cols-3 grid-rows-[repeat(2,minmax(min-content,1fr))] gap-3 rounded-3xl border border-line bg-surface p-4'
            : 'grid flex-1 grid-cols-2 grid-rows-[repeat(3,minmax(min-content,1fr))] gap-2.5'
        }
      >
        {methods.map((method) => (
          <MethodCard key={method.id} method={method} wide={wide} onChoose={onChoose} />
        ))}
      </div>
    </div>
  )
}
