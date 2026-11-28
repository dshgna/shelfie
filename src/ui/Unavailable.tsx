// The one error screen, from the design canvas's "Error Screens" page (28 Nov 2026). It shows when
// the build has no Supabase settings (App, kind "settings") and when anything throws while drawing
// (ErrorBoundary, kind "crash"). The sleepy jar, one sentence, a way to send us the details, and a
// short reference. Never technical text on the screen: the details (error-report.ts) are only in
// the email the person chooses to send, or on their clipboard, and the full error goes only to the
// console, next to the reference.

import { useEffect, useRef, useState } from 'react'
import { Button } from 'react-aria-components'
import { FOCUS } from './auth/styles'
import { makeRef, reportFor, SUPPORT_EMAIL, type ProblemKind } from './error-report'
import { Leaves } from './Leaves'
import { Mascot } from './Mascot'
import { recentSteps } from './steps'

export const UNAVAILABLE_MESSAGE = "Shelfie can't start right now. Please try again later."
export const COPIED_FOR_MS = 2000

const ICON =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={ICON}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={ICON}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
    </svg>
  )
}

/**
 * The teal-outline button (the outline of the Generate password and Copy pills, PasswordTools.tsx,
 * at the main button's 52px): full width on the phone, at least 280px on the web. 52px is a
 * minimum, so very large text wraps inside it instead of spilling out.
 */
const EMAIL_BUTTON = `inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-accent bg-surface px-4 py-2 text-base leading-tight font-semibold text-accent hover:bg-surface-2 md:w-auto md:min-w-[280px] md:self-center ${FOCUS}`

const COPY_LINK = `inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 text-base font-semibold text-accent underline underline-offset-2 ${FOCUS}`

export interface UnavailableProps {
  /** "settings": the build has no Supabase settings. "crash": something threw while drawing. */
  kind?: ProblemKind
  error?: unknown
  /** React's componentStack for the crash, from ErrorBoundary.componentDidCatch. */
  componentStack?: string | null | undefined
  /** Writes text to the clipboard. The app passes navigator.clipboard.writeText. */
  writeClipboard?: (text: string) => Promise<void>
  /** The support address; SUPPORT_EMAIL unless a test gives one. Empty hides the email button. */
  supportEmail?: string
}

const browserClipboard = (text: string) => navigator.clipboard.writeText(text)

export function Unavailable({
  kind = 'settings',
  error,
  componentStack,
  writeClipboard = browserClipboard,
  supportEmail = SUPPORT_EMAIL,
}: UnavailableProps) {
  // One reference per error, made when the screen first shows.
  const [ref] = useState(() => makeRef())
  const [now] = useState(() => new Date())
  const [note, setNote] = useState('')
  const { details, href } = reportFor(
    { ref, kind, error, componentStack, steps: recentSteps(), now },
    supportEmail,
  )

  // For the owner: the full error, stack included, next to the reference the person sees. Once
  // per reference, even when React runs effects twice in development.
  const logged = useRef('')
  useEffect(() => {
    if (logged.current === ref) return
    logged.current = ref
    console.error(`[Shelfie] Ref ${ref}`, error ?? 'This build is missing its settings')
  }, [ref, error])

  useEffect(() => {
    if (note === '') return
    const timer = setTimeout(() => setNote(''), COPIED_FOR_MS)
    return () => clearTimeout(timer)
  }, [note])

  const copy = async () => {
    try {
      await writeClipboard(details)
      setNote('Copied')
    } catch {
      setNote("Couldn't copy. Use Email us the details.")
    }
  }

  // Centred in the window; with very large text it scrolls in its own region (my-auto keeps the
  // top reachable, where justify-center would push it above the window).
  return (
    <div className="relative flex h-dvh flex-col safe-top safe-x safe-bottom">
      <Leaves corners="both" />
      <main data-scroll-region className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto my-auto flex w-full max-w-[calc(342px+3rem)] flex-col items-center gap-5 px-6 py-10 text-center md:max-w-[calc(30rem+3rem)]">
          <Mascot mood="sleepy" gauge={50} onLedge className="w-[120px] flex-none" />
          <h1 className="m-0 font-display text-2xl leading-snug font-semibold break-words">
            {UNAVAILABLE_MESSAGE}
          </h1>
          {supportEmail !== '' && (
            <>
              <a href={href} className={EMAIL_BUTTON}>
                <MailIcon />
                Email us the details
              </a>
              <p className="m-0 max-w-[26ch] text-[calc(13rem/15)] leading-snug text-muted">
                Opens your email app with details of the problem. Nothing about your shelves is
                included, and nothing is sent until you press Send.
              </p>
            </>
          )}
          <div className="flex flex-col items-center">
            <Button onPress={() => void copy()} className={COPY_LINK}>
              <CopyIcon />
              Copy the details instead
            </Button>
            {/* Empty, it takes no height, so nothing moves until there is something to say. */}
            <span role="status" className="text-sm font-semibold text-sprout-deep">
              {note}
            </span>
          </div>
          <p className="m-0 font-mono text-[calc(12rem/15)] text-muted">Ref {ref}</p>
        </div>
      </main>
    </div>
  )
}
