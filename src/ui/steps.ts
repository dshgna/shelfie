// The last few screens the person opened, for the "can't start" screen's details (error-report.ts).
// Kept in memory only: at most five names, newest last, gone when the app restarts, never stored
// or synced. Only names from STEP_NAMES are kept, so a shelf or item name can never get in.

export const STEP_NAMES = [
  'Shelves',
  'Shopping',
  'Fill My Shelves',
  'Scan',
  'Review',
  'Item details',
  'Account settings',
  'Privacy',
  'Sign in',
  'Create account',
] as const

export type StepName = (typeof STEP_NAMES)[number]

export const MAX_RECENT_STEPS = 5

const allowed: ReadonlySet<string> = new Set(STEP_NAMES)
let recent: StepName[] = []

/** Adds a screen name. Names not in STEP_NAMES are ignored, and so is a repeat of the last one. */
export function recordStep(name: string): void {
  if (!allowed.has(name)) return
  if (recent[recent.length - 1] === name) return
  recent = [...recent, name as StepName].slice(-MAX_RECENT_STEPS)
}

/** The recorded names, oldest first. */
export function recentSteps(): readonly StepName[] {
  return recent
}

/** For tests. */
export function clearSteps(): void {
  recent = []
}
