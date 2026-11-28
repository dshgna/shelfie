import { Button } from 'react-aria-components'

// Design rule 7: same size, white text; Fill my shelves on --accent, Shop now on --ink.
// 168px each on web, equal halves on phone. The text is --surface: white in light mode, and the
// dark surface in dark mode, where --accent and --ink are light (white on them fails contrast).
const ACTION =
  'inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-center leading-tight font-semibold text-surface md:w-[168px] md:flex-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-hovered:opacity-90'

const ICON = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/**
 * The Fill my shelves buttons' ids (the web header's and the phone summary card's; only one shows
 * at a time), so focus can come back to it when the dialog closes.
 */
export const FILL_BUTTON_ID = 'fill-my-shelves-button'
export const FILL_BUTTON_PHONE_ID = 'fill-my-shelves-button-phone'

/** Focuses whichever Fill my shelves button is showing. */
export function focusFillButton() {
  for (const id of [FILL_BUTTON_ID, FILL_BUTTON_PHONE_ID]) {
    const button = document.getElementById(id)
    if (button && button.offsetParent !== null) {
      button.focus()
      return
    }
  }
}

export function MainActions({
  onFill,
  onShopNow,
  fillId = FILL_BUTTON_ID,
}: {
  onFill: () => void
  onShopNow: () => void
  fillId?: string
}) {
  return (
    <div className="flex w-full gap-2 md:w-auto">
      <Button id={fillId} className={`${ACTION} border-accent bg-accent`} onPress={onFill}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" {...ICON}>
          <path d="M12 5v14M5 12h14" />
        </svg>
        Fill my shelves
      </Button>
      <Button className={`${ACTION} border-ink bg-ink`} onPress={onShopNow}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" {...ICON}>
          <path d="M3 4h2.5l2.2 11h10.6l2-8H6.4" />
          <circle cx="9.5" cy="19" r="1.4" />
          <circle cx="17" cy="19" r="1.4" />
        </svg>
        Shop now
      </Button>
    </div>
  )
}
