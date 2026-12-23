import { useId } from 'react'
import { Button } from 'react-aria-components'
import { Mascot, type Mood } from './Mascot'
import { FILL_BUTTON_PHONE_ID, MainActions } from './MainActions'
import type { ShowFilter } from './filter-state'

// The summary card (home page design, 28 Nov 2026; first ported from the prototype's
// renderStats). Phone: the jar and its line, then Fill my shelves and Shop now inside the card,
// then the chips. Web: a bigger jar, the line in title case and a sentence under the count (the
// main actions are in the header). The chips still narrow the shelves (to restock, expiring).
// The design also shows "ethical picks": left out, because no ratings source has been chosen
// (design rules).

const LABEL: Record<Mood, string> = {
  sleepy: 'Nothing to do',
  party: 'Restocked',
  worried: 'Running low',
  happy: 'Well stocked',
}

/** The web's title case (design: "Running Low"). */
const WEB_LABEL: Record<Mood, string> = {
  sleepy: 'Nothing to Do',
  party: 'Restocked',
  worried: 'Running Low',
  happy: 'Well Stocked',
}

const CHIP =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-chip-line bg-chip-bg py-0 pr-3 pl-2.5 font-semibold whitespace-nowrap text-warn hover:underline hover:underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

export function EmptyWelcome({ onFill }: { onFill: () => void }) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="hidden min-h-[220px] items-center gap-8 rounded-3xl border border-line bg-surface px-6 py-6 md:flex md:px-10 md:py-7 lg:col-span-2"
    >
      <div
        role="img"
        aria-label="Shelfie, smiling"
        className="flex w-[170px] flex-none justify-center"
      >
        <Mascot mood="happy" gauge={100} onLedge className="w-full" />
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2
          id={headingId}
          className="m-0 font-display text-3xl leading-tight font-semibold md:text-[34px]"
        >
          Your shelves are empty
        </h2>
        <p className="m-0 text-base text-muted md:text-lg">
          Add your first items to get started. It only takes a couple of minutes.
        </p>
        <Button
          onPress={onFill}
          className="mt-1 inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-6 text-lg font-semibold text-surface hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            aria-hidden="true"
            className="fill-none stroke-current [stroke-width:2] [stroke-linecap:round]"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Fill my shelves
        </Button>
      </div>
    </section>
  )
}

interface StatsHeaderProps {
  total: number
  restock: number
  expiring: number
  attention: number
  onShow: (show: ShowFilter) => void
  /** The main actions, shown inside the card on the phone. */
  onFill: () => void
  onShopNow: () => void
}

export function StatsHeader({
  total,
  restock,
  expiring,
  attention,
  onShow,
  onFill,
  onShopNow,
}: StatsHeaderProps) {
  const mood: Mood = total === 0 ? 'sleepy' : restock > 0 ? 'worried' : 'happy'
  const pctOk = total ? Math.round(((total - attention) / total) * 100) : 100
  const gauge = mood === 'worried' ? Math.max(8, pctOk) : pctOk
  const label = LABEL[mood]

  return (
    <section
      aria-label="Summary"
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-[20px] border border-line bg-surface px-3.5 py-3 md:gap-x-5 md:rounded-3xl md:px-6 md:py-5"
    >
      <Button
        aria-label={`Shelfie says: ${label}. Show everything`}
        onPress={() => onShow('all')}
        className="w-[60px] rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:row-span-2 md:w-[150px]"
      >
        <Mascot mood={mood} gauge={gauge} onLedge />
      </Button>
      <div className="flex min-w-0 flex-col gap-0.5 md:self-end">
        <p className="font-display text-xl leading-tight font-semibold md:text-[34px]">
          <span className="md:hidden">{label}</span>
          <span className="hidden md:inline">{WEB_LABEL[mood]}</span>
        </p>
        <p className="text-sm text-muted md:text-[15px]">
          {total} items tracked
          {attention > 0 && (
            <span className="hidden md:inline">. A few things need you this week.</span>
          )}
        </p>
      </div>
      <div className="col-span-2 flex md:hidden">
        <MainActions onFill={onFill} onShopNow={onShopNow} fillId={FILL_BUTTON_PHONE_ID} />
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 md:col-start-2 md:self-start">
        <Button className={CHIP} onPress={() => onShow('restock')}>
          <svg viewBox="0 0 22 8" width="22" height="8" aria-hidden="true" className="flex-none">
            <rect className="fill-wood-45" width="22" height="8" rx="4" />
            <rect className="fill-coral" width="4" height="8" rx="4" />
          </svg>
          {restock} to restock
        </Button>
        <Button className={CHIP} onPress={() => onShow('expiring')}>
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            aria-hidden="true"
            className="flex-none fill-none stroke-current [stroke-width:2.2] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {expiring} expiring
        </Button>
      </div>
    </section>
  )
}
