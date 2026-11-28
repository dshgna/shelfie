// Class names shared by the sign-in screens, drawn from the design (prototype-create-account-sign-in)
// with the tokens: no colour or font literals.

export const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

/** 48px fields with the --edge border, as on the design. */
export const AUTH_INPUT = `min-h-12 w-full min-w-0 rounded-xl border border-edge bg-surface px-3.5 text-[max(1rem,16px)] text-ink data-invalid:border-danger ${FOCUS}`

export const LABEL = 'text-sm leading-none font-semibold text-ink'

/** The main action: full width, 52px. Text is --surface, which stays readable on --accent in dark mode. */
export const PRIMARY = `inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-base font-semibold text-surface data-disabled:opacity-60 data-hovered:opacity-90 ${FOCUS}`

export const SECONDARY = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-edge bg-surface px-4 text-base font-semibold text-ink data-disabled:opacity-60 data-hovered:bg-surface-2 ${FOCUS}`

/** Underlined teal text link (Forgot password?, Back to sign in), 44px tall. */
export const TEXT_LINK = `inline-flex min-h-[44px] items-center text-[15px] font-semibold text-accent underline ${FOCUS}`

/** The teal link inside a sentence (Sign in, Create an account, Terms). */
export const INLINE_LINK = `font-semibold text-accent underline-offset-2 hover:underline ${FOCUS}`

export const FIELD_ERROR = 'text-sm font-semibold text-danger'

/**
 * The teal-outline pill (Generate password, Copy, and Forgot password? on the phone Sign in tab).
 * The outer button (PILL_BUTTON) is the 44px tap area; the pill drawn inside it (PILL) looks 36px
 * tall: white fill, teal outline, 14px semibold teal text, gap-1.5 px-3.5 inside.
 */
export const PILL_BUTTON =
  'group inline-flex min-h-[44px] max-w-full items-center rounded-full outline-none data-disabled:opacity-50'
export const PILL =
  'inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-accent bg-surface px-3.5 py-1 text-left text-sm leading-tight font-semibold text-accent group-data-hovered:bg-surface-2 group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-accent'

/** A pill's 15px line icon (add its stroke width). */
export const ICON =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]'

/**
 * The phone entry page's form spacing: 15px, tightening to 8px on short screens. It reads --fit-h,
 * which only the phone entry page's shell defines (AuthLayout's ENTRY_SHELL).
 */
export const PHONE_FORM_GAP = 'gap-[clamp(0.5rem,calc(var(--fit-h)*0.02),1rem)]'
