// The frame of the sign-in screens, from prototype-create-account-sign-in.html.
// - Wide (1024px and up): the brand panel on the left (wordmark, jar, headline, subhead, four
//   benefits, privacy line; copy exactly as the design) and a card on the right.
// - Narrow: the phone layout, one column. Create account and Sign in share one entry page (the jar,
//   the wordmark and two tabs: PhoneEntry); the other screens have a bar with a back button and a
//   title, and the jar saying one line (PhoneBar).
// The layout is chosen in JavaScript (useWide), so each width renders only its own headings and
// controls and the keyboard order always follows what is on screen.

import { useEffect, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { Button } from 'react-aria-components'
import { LogoJar } from '../Header'
import { Leaves } from '../Leaves'
import { Mascot } from '../Mascot'
import { FOCUS } from './styles'

export const WIDE_QUERY = '(min-width: 1024px)'

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const query = window.matchMedia(WIDE_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function isWide(): boolean {
  return (
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(WIDE_QUERY).matches
  )
}

/** True at 1024px and wider: the web entry page with the brand panel. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, isWide, () => false)
}

/** Moves focus to the element once, after it mounts, when `enabled`. */
export function useFocusOnMount(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    if (enabled) ref.current?.focus()
    // Only on mount: later renders must not pull focus back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

function Wordmark({ size }: { size: 'phone' | 'web' }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoJar className={size === 'web' ? 'size-11' : 'size-9'} />
      <span
        className={`font-display leading-none font-semibold ${size === 'web' ? 'text-[30px]' : 'text-[26px]'}`}
      >
        Shelfie
      </span>
    </div>
  )
}

const HEADLINE = 'Stop keeping the bathroom cabinet in your head.'

const BENEFITS = [
  'Fill your shelves from your orders',
  "Know what's running low",
  'Swap to greener products',
  'Restock on time',
]

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      className="flex-none fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16 9.8" />
    </svg>
  )
}

export function LockIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className="flex-none fill-none stroke-current [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </svg>
  )
}

function BrandPanel() {
  return (
    <section
      aria-label="About Shelfie"
      className="flex flex-col gap-[clamp(0.75rem,2.6dvh,1.25rem)]"
    >
      <Wordmark size="web" />
      <Mascot mood="happy" gauge={80} onLedge className="w-[clamp(96px,calc(25dvh-50px),150px)]" />
      <h1 className="m-0 max-w-[16ch] font-display text-[44px] leading-[1.1] font-semibold">
        {HEADLINE}
      </h1>
      <p className="m-0 max-w-[34rem] text-[19px] leading-normal text-muted">
        Shelfie remembers what you have, what's running low and manages your shopping for you.
      </p>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {BENEFITS.map((benefit) => (
          <li key={benefit} className="flex items-center gap-2.5 text-base font-medium text-ink">
            <span className="flex text-sprout-deep">
              <CheckIcon />
            </span>
            {benefit}
          </li>
        ))}
      </ul>
      <p className="m-0 flex max-w-[34rem] gap-2 text-sm text-muted">
        <span className="text-accent">
          <LockIcon />
        </span>
        Your items live on your device. If you sync, they're encrypted first, so our server can't
        read them.
      </p>
    </section>
  )
}

/**
 * The phone entry page's shell (Create account, Sign in), the one element that owns its height
 * (owner, 28 Nov 2026): a column of exactly the window's height (100vh where dvh isn't
 * supported), with the notch and home bar padding inside it, so nothing adds the insets a second
 * time. --fit-h is the height left between them, and PhoneEntry sizes everything from it. It
 * cannot bounce or drift sideways; content taller than the window (very large text, the keyboard
 * open) overflows it and the page scrolls normally.
 */
const ENTRY_SHELL =
  'h-dvh supports-[not(height:100dvh)]:h-screen safe-top safe-bottom overflow-x-clip overscroll-none [--fit-h:calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] supports-[not(height:100dvh)]:[--fit-h:calc(100vh-env(safe-area-inset-top)-env(safe-area-inset-bottom))]'

export function AuthLayout({
  wide,
  leaves = 'default',
  scroll = 'regions',
  children,
}: {
  wide: boolean
  /** 'both': leaves in both corners on the phone too (the phone entry page). */
  leaves?: 'default' | 'both'
  /**
   * Phone only. 'page': at least the window's height, and the page scrolls normally when the
   * content can't fit (the entry page, which sizes itself to fit). 'regions': exactly the window's
   * height, and the screen scrolls inside its own region under a bar that stays put (PhoneBar).
   */
  scroll?: 'page' | 'regions'
  children: ReactNode
}) {
  if (wide) {
    return (
      <div className="relative min-h-dvh safe-top safe-x safe-bottom">
        <Leaves />
        <div className="mx-auto grid min-h-dvh max-w-[72rem] grid-cols-[minmax(0,1fr)_480px] items-center gap-14 px-8 pt-[clamp(1rem,4dvh,1.75rem)] pb-[clamp(1rem,5dvh,2.5rem)]">
          <BrandPanel />
          <main className="flex flex-col gap-[18px] rounded-3xl border border-ink/15 bg-surface p-6 shadow-xl shadow-ink/10">
            {children}
          </main>
        </div>
      </div>
    )
  }
  return (
    <div className={`relative flex flex-col safe-x ${scroll === 'page' ? ENTRY_SHELL : 'h-dvh'}`}>
      <Leaves corners={leaves} />
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  )
}

/**
 * Phone Create account and Sign in (the iOS and Android design, also used on narrow web windows):
 * the happy jar and the Shelfie wordmark centred, a visually hidden page heading, and the two tabs
 * and their form. (The design's footer line was dropped by the owner, 28 Nov 2026.)
 *
 * Fitting the window, CSS only (owner, 28 Nov 2026), sized from --fit-h: the height left between
 * the notch and the home bar (ENTRY_SHELL). Centred vertically when there is room. As it gets
 * shorter the top padding goes first, the gaps tighten (here and in the form), then the jar
 * shrinks smoothly to 56px, and the wordmark a little to 28px. Inputs and buttons never shrink.
 * When it still can't fit (landscape, very large text, the keyboard open) the page scrolls.
 */
export function PhoneEntry({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center">
      <div className="flex w-full min-w-0 flex-col items-center gap-[clamp(0.375rem,calc(var(--fit-h)*0.022),1.25rem)] px-6 pt-[clamp(0.25rem,calc((var(--fit-h)-640px)*0.6),6rem)] pb-[clamp(0.25rem,calc(var(--fit-h)*0.1-54px),30px)]">
        <Mascot
          mood="happy"
          gauge={80}
          onLedge
          className="w-[clamp(56px,calc(var(--fit-h)*0.3-80px),124px)] flex-none"
        />
        <p className="m-0 font-display text-[clamp(28px,calc(var(--fit-h)*0.063),48px)] leading-none font-semibold tracking-tight text-ink">
          Shelfie
        </p>
        <h1 className="sr-only">{heading}</h1>
        <div className="mx-auto w-full max-w-[342px] min-w-0">{children}</div>
      </div>
    </div>
  )
}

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

/** The jar with a speech bubble, as on the phone screens. */
function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-none items-end gap-2.5">
      <Mascot mood="happy" gauge={80} className="w-[58px] flex-none" />
      <p className="m-0 mb-3.5 min-w-0 rounded-[16px_16px_16px_4px] border border-ink/15 bg-surface px-3.5 py-2.5 text-[15px] leading-snug font-medium break-words text-ink">
        {children}
      </p>
    </div>
  )
}

/** Phone screens after the first: back button and title, then the jar saying one line. */
export function PhoneBar({
  title,
  backLabel,
  onBack,
  bubble,
  headingRef,
  children,
}: {
  title: string
  backLabel: string
  onBack: () => void
  bubble: ReactNode
  headingRef?: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}) {
  return (
    <>
      <div className="flex-none safe-top">
        <div className="mx-auto flex max-w-md items-center gap-2.5 px-4 pt-3.5 pb-2">
          <Button
            aria-label={backLabel}
            onPress={onBack}
            className={`grid size-[44px] flex-none place-items-center rounded-xl border border-edge bg-surface text-ink data-hovered:bg-surface-2 ${FOCUS}`}
          >
            <BackIcon />
          </Button>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="m-0 flex-1 font-display text-[22px] leading-tight font-semibold outline-none"
          >
            {title}
          </h1>
        </div>
      </div>
      <div data-scroll-region className="relative min-h-0 flex-1 overflow-y-auto safe-bottom">
        <div className="mx-auto flex max-w-md min-w-0 flex-col gap-4 px-4 pt-6 pb-6">
          <Bubble>{bubble}</Bubble>
          {children}
        </div>
      </div>
    </>
  )
}

/** The web card's title, with an optional line under it. */
export function CardTitle({
  title,
  intro,
  headingRef,
}: {
  title: string
  intro?: ReactNode
  headingRef?: RefObject<HTMLHeadingElement | null>
}) {
  return (
    <>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="m-0 font-display text-[26px] leading-[1.15] font-semibold outline-none"
      >
        {title}
      </h2>
      {intro && <p className="m-0 -mt-2 text-[15px] text-muted">{intro}</p>}
    </>
  )
}

/**
 * The form's error summary: empty until a submit fails, then the problem in plain words. A polite
 * live region (not an alert), focused on a failed submit so keyboard and screen reader users land
 * on it.
 */
export function FormProblem({
  message,
  problemRef,
}: {
  message: string | undefined
  problemRef: RefObject<HTMLDivElement | null>
}) {
  return (
    <div
      ref={problemRef}
      tabIndex={-1}
      aria-live="polite"
      className={
        message
          ? `rounded-xl border border-danger bg-surface px-3.5 py-3 text-[15px] font-semibold text-danger ${FOCUS}`
          : 'sr-only'
      }
    >
      {message}
    </div>
  )
}
