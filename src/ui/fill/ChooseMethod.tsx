// Choose a method: the first step of Fill my shelves, one card per method (import-methods.ts). The
// jar asks the question in a speech bubble.
// - Phone (below 768px; design thread, 28 Nov 2026): jar 74px, 17px bubble text, six cards in 2
//   columns whose equal rows fill the screen; one tap opens a method. A planned method is greyed
//   out, says Planned, is aria-disabled (still reachable, so screen readers hear that it exists
//   and isn't available yet) and does nothing when pressed.
// - Web (768px and up; design, 8 Dec 2026): ChooseMethodsWeb, tick boxes in a white panel (two
//   columns, three from 1024px), and a bottom bar with what's ticked and Continue.
// Rows never shrink below their content, so a short window scrolls instead.

import { useId } from 'react'
import { Button, Checkbox, CheckboxGroup } from 'react-aria-components'
import { FOCUS, FOCUS_LABEL } from '../fields'
import { Mascot } from '../Mascot'
import { PlanLabel } from '../PlanLabel'
import { JarBubble, MethodIcon, TILE } from './ImportLayout'

export { MethodIcon }
import {
  selectedSummary,
  type ImportMethod,
  type ImportMethodId,
  type WiredMethodId,
} from './import-methods'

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

/**
 * Choose a method on the web (from 768px; design, 8 Dec 2026): tick boxes. Planned methods can't
 * be ticked and say Planned; Scan is a dashed card for the phone app (no QR code yet). The bottom
 * bar says what's ticked, and Continue runs them in order.
 */
export function ChooseMethodsWeb({
  methods,
  ticked,
  onTicked,
  onContinue,
}: {
  methods: readonly ImportMethod[]
  ticked: ReadonlySet<ImportMethodId>
  onTicked: (ticked: Set<ImportMethodId>) => void
  onContinue: () => void
}) {
  const names = methods.filter((method) => ticked.has(method.id)).map((method) => method.name)
  const summary = selectedSummary(names)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <JarBubble title={QUESTION} lines="Select all that apply." />
      <section className="flex min-h-0 flex-1 flex-col gap-3.5 rounded-[18px] border border-ink/15 bg-surface p-[18px]">
        <CheckboxGroup
          aria-label="Ways to fill your shelves"
          value={[...ticked]}
          onChange={(value) => onTicked(new Set(value as ImportMethodId[]))}
          className="grid flex-1 auto-rows-[minmax(150px,1fr)] grid-cols-2 gap-3 lg:grid-cols-3"
        >
          {methods.map((method) =>
            method.phoneOnly ? (
              <PhoneOnlyCard key={method.id} method={method} />
            ) : (
              <TickCard key={method.id} method={method} />
            ),
          )}
        </CheckboxGroup>
        <div className="flex flex-none flex-wrap items-center gap-4 pt-1">
          <p
            aria-live="polite"
            className="m-0 mr-auto text-[15px] leading-[1.4] font-medium text-muted"
          >
            <b className="font-semibold text-ink">{summary.count}</b>
            {summary.rest && ` ${summary.rest}`}
          </p>
          <Button
            onPress={onContinue}
            isDisabled={ticked.size === 0}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-[22px] text-base font-semibold text-surface hover:opacity-90 data-disabled:opacity-50 ${FOCUS}`}
          >
            Continue
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              aria-hidden="true"
              className={`${STROKE} [stroke-width:2.4]`}
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Button>
        </div>
      </section>
    </div>
  )
}

const CARD =
  'relative flex min-h-[132px] min-w-0 flex-col justify-center gap-2.5 rounded-2xl border-2 px-6 py-[22px]'

/** A method as a tick box card. A planned one can't be ticked and says Planned instead. */
function TickCard({ method }: { method: ImportMethod }) {
  const descriptionId = useId()
  const planned = method.status === 'planned'
  return (
    <Checkbox
      value={method.id}
      isDisabled={planned}
      aria-label={planned ? `${method.name}, Planned` : method.name}
      aria-describedby={descriptionId}
      className={({ isSelected }) =>
        `${CARD} ${
          isSelected ? 'border-accent bg-accent/5' : 'border-ink/12 bg-surface'
        } ${planned ? 'cursor-default' : 'cursor-pointer hover:bg-surface-2'} ${FOCUS_LABEL}`
      }
    >
      {({ isSelected }) => (
        <>
          <span className="absolute top-[18px] right-[18px]">
            {planned ? (
              <PlanLabel now={false} />
            ) : (
              <span
                aria-hidden="true"
                className={`grid size-[26px] place-items-center rounded-lg border-2 ${
                  isSelected ? 'border-accent bg-accent text-surface' : 'border-edge bg-surface'
                }`}
              >
                {isSelected && (
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    className={`${STROKE} [stroke-width:3]`}
                  >
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
            )}
          </span>
          <span
            aria-hidden="true"
            className={`${TILE} size-14 rounded-[14px] ${planned ? 'opacity-60' : ''}`}
          >
            <MethodIcon name={method.icon} size={26} />
          </span>
          <b
            className={`text-[19px] leading-[1.2] font-semibold ${planned ? 'text-muted' : 'text-ink'}`}
          >
            {method.name}
          </b>
          <span id={descriptionId} className="text-[15px] leading-[1.4] text-muted">
            {method.line}
            {planned && <span className="sr-only"> Planned, not available yet.</span>}
          </span>
        </>
      )}
    </Checkbox>
  )
}

/** Scan, on the web: a dashed card pointing to the phone app. Not a tick box. */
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
