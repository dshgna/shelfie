// "Something not working? Tell us" on Review: a mailto: draft in the person's own email app.
// Nothing is sent until they press Send there. The draft says only what helps us look into a bad
// read: a reference, the app version and build, the device, the time, the import method, how many
// items were found and how many were flagged to check.
//
// Privacy (CLAUDE.md, hard rules): never item names, brands, shelf names, notes, links, the email
// address or the user id. Only counts and fixed words go in.
// The reference, version, device and time helpers and the address are the error screen's
// (error-report.ts); nothing is copied.

import {
  SUPPORT_EMAIL,
  currentEnvironment,
  describeUserAgent,
  formatTime,
  platformName,
  type ReportEnvironment,
} from '../error-report'

export const FEEDBACK_INTRO = 'Hi Shelfie,\n\nWhat looked wrong? (optional)\n\n\n'

export interface ReviewFeedbackInput {
  ref: string
  /** The import method's short name: Scan, Paste and so on. */
  method: string
  found: number
  toCheck: number
  now: Date
  env?: ReportEnvironment
}

export function reviewFeedbackDetails({
  ref,
  method,
  found,
  toCheck,
  now,
  env = currentEnvironment(),
}: ReviewFeedbackInput): string {
  return [
    'Details for the Shelfie team (please keep):',
    `Ref: ${ref}`,
    `App: Shelfie ${env.version} (${env.native ? 'native' : 'web'} build)`,
    `Device: ${platformName(env.platform)}, ${describeUserAgent(env.userAgent, env.platform)}`,
    `Time: ${formatTime(now)}`,
    `Method: ${method}`,
    `Items found: ${found}`,
    `Flagged to check: ${toCheck}`,
    'No item names, brands, shelves or account details are included.',
  ].join('\n')
}

/** The mailto: link, or null when no support address is set (the line is then hidden). */
export function reviewFeedbackHref(
  input: ReviewFeedbackInput,
  to: string = SUPPORT_EMAIL,
): string | null {
  if (to === '') return null
  const subject = `Shelfie review feedback (Ref ${input.ref})`
  const body = FEEDBACK_INTRO + reviewFeedbackDetails(input)
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
