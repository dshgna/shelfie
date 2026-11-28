// The details on the "can't start" screen (Unavailable): a short reference, and a plain text the
// person can email to us or copy. Pure functions, so they are unit tested (testing/error-report.test.ts).
//
// Privacy (CLAUDE.md, hard rules): the details hold only the reference, the app version and build,
// the platform and a short browser or OS name, the time, the kind of problem, the error's name and
// message with every email address and link removed, three component names and up to five screen
// names from steps.ts. Never item names, brands, notes, links, shelf names, the email address, the
// user id, tokens, URLs or query strings. The full error, stack included, goes only to the
// console (see Unavailable). Nothing here sends anything: mailtoHref builds a link that opens the
// person's own email app, and nothing is sent until they press Send there.

import { Capacitor } from '@capacitor/core'
import { currentBuild } from '../app-paths'

/**
 * The support address for "Email us the details" (owner, 28 Nov 2026: "use hello@homeshelfie.com
 * for now"). If it is ever set to '' the email button is hidden and only "Copy the details" shows.
 * Change it only when the owner says.
 */
export const SUPPORT_EMAIL = 'hello@homeshelfie.com'

export type ProblemKind = 'crash' | 'settings'

/** Crockford base32: digits and capitals without I, L, O or U. */
export const REF_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const REF_SHAPE = /^E-[0-9A-HJKMNP-TV-Z]{4}$/

/** mailto: links longer than this may not open in every email app. */
export const MAX_MAILTO_LENGTH = 1900
export const MAX_MESSAGE_LENGTH = 200
export const MAX_STEPS = 5

export type RandomFill = (bytes: Uint8Array<ArrayBuffer>) => void

const cryptoFill: RandomFill = (bytes) => {
  crypto.getRandomValues(bytes)
}

/** "E-" and 4 random Crockford base32 characters, for example "E-7F3K". */
export function makeRef(fill: RandomFill = cryptoFill): string {
  // 32 divides 256, so taking each byte modulo 32 is unbiased.
  const bytes = new Uint8Array(4)
  fill(bytes)
  return `E-${[...bytes].map((byte) => REF_ALPHABET.charAt(byte % 32)).join('')}`
}

const EMAIL = /[^\s@<>()"']+@[^\s@<>()"']+\.[^\s@<>()"']+/g
// A URL with a scheme (https://, file://, blob:, capacitor://, mailto:), or one starting with www.
const URL_LIKE =
  /\b(?:[a-z][a-z0-9+.-]*:\/\/|(?:blob|data|mailto|javascript):|www\.)[^\s<>"')\]]*/gi
// A query string or fragment left on a path, such as /app/?code=... or #access_token=...
const QUERY = /[?#][^\s<>"')\]]*=[^\s<>"')\]]*/g

/** The error message with every email address, link and query string replaced. */
export function scrubMessage(message: string): string {
  return message
    .replace(URL_LIKE, '[link]')
    .replace(EMAIL, '[email]')
    .replace(QUERY, '[link]')
    .replace(/\s+/g, ' ')
    .trim()
}

function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  return max <= 1 ? '' : `${text.slice(0, max - 1).trimEnd()}…`
}

/** The error's name, if it is a plain identifier (TypeError, RangeError...), else "Error". */
function errorName(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  return /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(name) ? name : 'Error'
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : ''
}

/**
 * The first three component names from React's componentStack, innermost last. Only names that
 * look like component names are kept; file paths and URLs in the stack are dropped.
 */
export function componentPath(componentStack: string | null | undefined): string {
  if (!componentStack) return ''
  const names: string[] = []
  for (const line of componentStack.split('\n')) {
    const match = /^\s*(?:at|in)\s+([A-Za-z_$][\w$.]*)/.exec(line)
    const name = match?.[1]
    if (name && /^[A-Z]/.test(name)) names.push(name)
    if (names.length === 3) break
  }
  return names.reverse().join(' > ')
}

export interface ReportEnvironment {
  version: string
  native: boolean
  /** Capacitor.getPlatform(): 'ios', 'android' or 'web'. */
  platform: string
  userAgent: string
}

/** What this app is running on, for the details. */
export function currentEnvironment(): ReportEnvironment {
  return {
    version: __APP_VERSION__,
    native: currentBuild().native,
    platform: Capacitor.getPlatform(),
    userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
  }
}

export function platformName(platform: string): string {
  if (platform === 'ios') return 'iOS'
  if (platform === 'android') return 'Android'
  return 'Web'
}

/** A short OS or browser name from the user agent, such as "iOS 26.1" or "Chrome 142 on macOS". */
export function describeUserAgent(userAgent: string, platform: string): string {
  const ua = userAgent
  const ios = /\b(?:iPhone|iPad|iPod).*? OS (\d+)(?:_(\d+))?/.exec(ua)
  const android = /\bAndroid (\d+(?:\.\d+)?)/.exec(ua)
  // In the native app the web view is the system's, so the OS is the useful part.
  if (platform === 'ios' && ios) return `iOS ${ios[1]}${ios[2] ? `.${ios[2]}` : ''}`
  if (platform === 'android' && android) return `Android ${android[1]}`

  const os = ios
    ? `iOS ${ios[1]}${ios[2] ? `.${ios[2]}` : ''}`
    : android
      ? `Android ${android[1]}`
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : ''
  const browser =
    /\bEdg\/(\d+)/.exec(ua)?.[1] !== undefined
      ? `Edge ${/\bEdg\/(\d+)/.exec(ua)?.[1]}`
      : /\bFirefox\/(\d+)/.test(ua)
        ? `Firefox ${/\bFirefox\/(\d+)/.exec(ua)?.[1]}`
        : /\b(?:Chrome|CriOS)\/(\d+)/.test(ua)
          ? `Chrome ${/\b(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1]}`
          : /\bVersion\/(\d+(?:\.\d+)?).*Safari/.test(ua)
            ? `Safari ${/\bVersion\/(\d+(?:\.\d+)?)/.exec(ua)?.[1]}`
            : ''
  if (browser && os) return `${browser} on ${os}`
  return browser || os || 'unknown'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "28 Nov 2026, 14:39 UTC". */
export function formatTime(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(now.getUTCDate())} ${MONTHS[now.getUTCMonth()]} ${now.getUTCFullYear()}, ${two(now.getUTCHours())}:${two(now.getUTCMinutes())} UTC`
}

const PROBLEM: Record<ProblemKind, string> = {
  crash: 'The page failed to draw',
  settings: 'This build is missing its settings',
}

export const DETAILS_FOOTER = 'No item names, notes, links or account details are included.'

export interface DetailsInput {
  ref: string
  kind: ProblemKind
  error?: unknown
  componentStack?: string | null | undefined
  /** Screen names from steps.ts, oldest first. */
  steps: readonly string[]
  now: Date
  env?: ReportEnvironment
  /** The longest message to include (mailtoHref lowers it to fit the link). */
  maxMessage?: number
}

/** The plain-text details, line by line, as the design gives them. */
export function buildDetails({
  ref,
  kind,
  error,
  componentStack,
  steps,
  now,
  env = currentEnvironment(),
  maxMessage = MAX_MESSAGE_LENGTH,
}: DetailsInput): string {
  const lines = [
    'Details for the Shelfie team (please keep):',
    `Ref: ${ref}`,
    `App: Shelfie ${env.version} (${env.native ? 'native' : 'web'} build)`,
    `Device: ${platformName(env.platform)}, ${describeUserAgent(env.userAgent, env.platform)}`,
    `Time: ${formatTime(now)}`,
    `Problem: ${PROBLEM[kind]}`,
  ]
  if (kind === 'crash' && error !== undefined) {
    const message = shorten(scrubMessage(errorMessage(error)), maxMessage)
    lines.push(`Error: ${errorName(error)}${message ? `: ${message}` : ''}`)
    const where = componentPath(componentStack)
    if (where) lines.push(`Where: ${where}`)
  }
  const recent = steps.slice(-MAX_STEPS)
  if (recent.length > 0) lines.push(`Last steps: ${recent.join(' · ')}`)
  lines.push(DETAILS_FOOTER)
  return lines.join('\n')
}

export function mailSubject(ref: string): string {
  return `Shelfie can't start (Ref ${ref})`
}

export const MAIL_INTRO = 'Hi Shelfie,\n\nWhat were you doing when it stopped? (optional)\n\n\n'

/** The mailto: link: to SUPPORT_EMAIL (or `to`), with the subject and the details in the body. */
export function mailtoHref(details: string, ref: string, to: string = SUPPORT_EMAIL): string {
  return `mailto:${to}?subject=${encodeURIComponent(mailSubject(ref))}&body=${encodeURIComponent(MAIL_INTRO + details)}`
}

/**
 * The details and their mailto: link, with the link kept under MAX_MAILTO_LENGTH: the error
 * message is trimmed first, then the oldest steps are dropped.
 */
export function reportFor(input: DetailsInput, to: string = SUPPORT_EMAIL) {
  let steps = input.steps.slice(-MAX_STEPS)
  let maxMessage = input.maxMessage ?? MAX_MESSAGE_LENGTH
  for (;;) {
    const details = buildDetails({ ...input, steps, maxMessage })
    const href = mailtoHref(details, input.ref, to)
    if (href.length < MAX_MAILTO_LENGTH) return { details, href }
    if (maxMessage > 0) maxMessage = Math.max(0, maxMessage - 20)
    else if (steps.length > 0) steps = steps.slice(1)
    else return { details, href }
  }
}
