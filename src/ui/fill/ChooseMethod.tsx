// Choose a method: the first step of Fill my shelves, one card per method (import-methods.ts). The
// jar asks the question in a speech bubble, and choosing an available method opens it directly.
// - Phone (below 768px; design thread, 28 Nov 2026): jar 74px, 17px bubble text, six cards in 2
//   columns whose equal rows fill the screen; one tap opens a method. A planned method is greyed
//   out, says Planned, is aria-disabled (still reachable, so screen readers hear that it exists
//   and isn't available yet) and does nothing when pressed.
// - Web (768px and up): method buttons in a white panel (two columns, three from 1024px).
// Rows never shrink below their content, so a short window scrolls instead.

import { useId } from 'react'
import { Mascot } from '../Mascot'
import { PlanLabel } from '../PlanLabel'
import { JarBubble, MethodIcon, TILE } from './ImportLayout'

export { MethodIcon }
import type { ImportMethod, WiredMethodId } from './import-methods'

export const QUESTION = 'How do you want to fill your shelves?'

const STROKE =
  'fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

function MethodCard({
  method,
  onChoose,
}: {
  method: ImportMethod
  onChoose: (id: WiredMethodId) => void
}) {
  const descriptionId = useId()
  const planned = method.status === 'planned'
  const choose = () => {
    if (method.status === 'now') onChoose(method.id)
  }
  // The button holds only the name and the Planned label, so its accessible name is its own text
  // ("Paste or upload orders, Planned"); the line under it is its description. Its ::after
  // stretches over the whole card, so the card is the tap target, with the focus ring around it.
  return (
    <div
      className={`relative flex min-w-0 flex-col justify-center gap-1.5 rounded-2xl border border-line bg-surface p-3.5 ${
        planned ? '' : 'hover:bg-surface-2'
      }`}
    >
      <span
        aria-hidden="true"
        className={`grid size-10 flex-none place-items-center rounded-xl ${
          planned ? 'bg-surface-2 text-muted' : 'bg-eu-20 text-accent'
        }`}
      >
        <MethodIcon name={method.icon} />
      </span>
      <button
        type="button"
        data-method-card
        aria-disabled={planned || undefined}
        aria-describedby={descriptionId}
        onClick={planned ? undefined : choose}
        className={`text-left text-[15px] leading-tight font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent ${
          planned ? 'cursor-default text-muted' : 'cursor-pointer text-ink'
        }`}
      >
        {method.name}
        {planned && (
          <>
            <span className="sr-only">,</span>
            <span className="absolute top-3.5 right-3.5">
              <PlanLabel now={false} />
            </span>
          </>
        )}
      </button>
      <p id={descriptionId} className="m-0 text-[13px] leading-snug text-muted">
        {method.line}
        {planned && <span className="sr-only"> Planned, not available yet.</span>}
      </p>
    </div>
  )
}

/** Choose a method on the phone: one tap opens the method. */
export function ChooseMethod({
  methods,
  onChoose,
}: {
  /** The methods for this layout (methodsFor in import-methods.ts). */
  methods: readonly ImportMethod[]
  onChoose: (id: WiredMethodId) => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-none items-end gap-2.5">
        <Mascot mood="happy" gauge={80} onLedge className="w-[74px] flex-none" />
        <p className="m-0 mb-3 min-w-0 flex-1 rounded-[16px_16px_16px_4px] border border-ink/15 bg-surface px-3.5 py-2.5 text-[17px] leading-snug font-semibold text-ink">
          {QUESTION}
        </p>
      </div>
      <div className="grid flex-1 grid-cols-2 grid-rows-[repeat(3,minmax(min-content,1fr))] gap-2.5">
        {methods.map((method) => (
          <MethodCard key={method.id} method={method} onChoose={onChoose} />
        ))}
      </div>
    </div>
  )
}

/** Choose a method on the web: clicking an available card opens that method. */
export function ChooseMethodsWeb({
  methods,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  onChoose: (id: WiredMethodId) => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <JarBubble title={QUESTION} />
      <section className="flex min-h-0 flex-1 flex-col rounded-[18px] border border-ink/15 bg-surface p-[18px]">
        <div
          role="group"
          aria-label="Ways to fill your shelves"
          className="grid flex-1 auto-rows-[minmax(150px,1fr)] grid-cols-2 gap-3 lg:grid-cols-3"
        >
          {methods.map((method) =>
            method.phoneOnly ? (
              <PhoneOnlyCard key={method.id} method={method} />
            ) : (
              <WebMethodCard key={method.id} method={method} onChoose={onChoose} />
            ),
          )}
        </div>
      </section>
    </div>
  )
}

const CARD = 'relative min-h-[132px] min-w-0 rounded-2xl border-2 px-6 py-[22px]'

/** An available method opens on tap; a planned one stays disabled and says Planned. */
function WebMethodCard({
  method,
  onChoose,
}: {
  method: ImportMethod
  onChoose: (id: WiredMethodId) => void
}) {
  const descriptionId = useId()
  const planned = method.status === 'planned'
  return (
    <div
      className={`${CARD} flex flex-col justify-center gap-2.5 border-ink/12 bg-surface ${
        planned ? '' : 'hover:bg-surface-2'
      }`}
    >
      <span
        aria-hidden="true"
        className={`${TILE} size-14 rounded-[14px] ${planned ? 'opacity-60' : ''}`}
      >
        <MethodIcon name={method.icon} size={26} />
      </span>
      {planned && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[18px] right-[18px] z-10"
        >
          <PlanLabel now={false} />
        </span>
      )}
      <button
        type="button"
        data-method-card
        disabled={planned}
        aria-describedby={descriptionId}
        onClick={() => {
          if (!planned) onChoose(method.id)
        }}
        className={`flex min-h-[44px] items-center text-left text-[19px] leading-[1.2] font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent ${
          planned ? 'cursor-default text-muted' : 'cursor-pointer text-ink'
        }`}
      >
        {method.name}
        {!planned && (
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            aria-hidden="true"
            className={`absolute top-[18px] right-[18px] ${STROKE} text-accent`}
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
      <p id={descriptionId} className="m-0 text-[15px] leading-[1.4] text-muted">
        {method.line}
        {planned && <span className="sr-only"> Planned, not available yet.</span>}
      </p>
    </div>
  )
}

/** Scan, on the web: a dashed card pointing to the phone app, not a selectable method. */
function PhoneOnlyCard({ method }: { method: ImportMethod }) {
  return (
    <div data-phone-only className={`${CARD} border-dashed border-ink/15 bg-surface`}>
      <span className="absolute top-[18px] right-[18px]">
        <PlanLabel now={false} />
      </span>
      <span aria-hidden="true" className={`${TILE} size-14 rounded-[14px]`}>
        <MethodIcon name={method.icon} size={26} />
      </span>
      <p className="m-0 text-[19px] leading-[1.2] font-semibold text-ink">
        {method.name}
        <span className="sr-only">, Planned</span>
      </p>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">{method.webLine ?? method.line}</p>
    </div>
  )
}
