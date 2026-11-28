// "Generate password" and "Copy": two teal-outline pills under a new-password field. They look
// 36px tall, but each button is 44px tall (the pill is drawn inside it), so the touch area meets
// the 44px rule. Copy says "Copied" for 2 seconds, in a polite live region, and is off while the
// field is empty. (The phone design's "Clear" pill was removed by the owner, 28 Nov 2026.)
//
// `centered`: the phone entry page's Create account tab centres the pills under the field, and
// "Copied" then shows on its own line below them, so it never pushes the pills aside. Elsewhere
// (the web card, Reset password, Account settings) the pills stay left-aligned.

import { useEffect, useState } from 'react'
import { Button } from 'react-aria-components'

const PILL_BUTTON =
  'group inline-flex min-h-[44px] max-w-full items-center rounded-full outline-none data-disabled:opacity-50'
const PILL =
  'inline-flex min-h-9 max-w-full items-center rounded-full border border-accent bg-surface py-1 text-left text-sm leading-tight font-semibold text-accent group-data-hovered:bg-surface-2 group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-accent'

const ICON = 'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]'

export const COPIED_FOR_MS = 2000

export interface PasswordToolsProps {
  value: string
  onGenerate: () => void
  /** Writes text to the clipboard. The app passes navigator.clipboard.writeText. */
  writeClipboard?: (text: string) => Promise<void>
  /** Centres the pills, with "Copied" on its own line under them (the phone entry page). */
  centered?: boolean
}

const browserClipboard = (text: string) => navigator.clipboard.writeText(text)

export function PasswordTools({
  value,
  onGenerate,
  writeClipboard = browserClipboard,
  centered = false,
}: PasswordToolsProps) {
  const pill = `${PILL} gap-1.5 px-3.5`
  const [note, setNote] = useState('')

  useEffect(() => {
    if (note === '') return
    const timer = setTimeout(() => setNote(''), COPIED_FOR_MS)
    return () => clearTimeout(timer)
  }, [note])

  const copy = async () => {
    try {
      await writeClipboard(value)
      setNote('Copied')
    } catch {
      setNote("Couldn't copy. Select the password and copy it.")
    }
  }

  return (
    <span className={`flex flex-wrap items-center gap-x-2 ${centered ? 'justify-center' : ''}`}>
      <Button className={PILL_BUTTON} onPress={onGenerate}>
        <span className={pill}>
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            aria-hidden="true"
            className={`${ICON} [stroke-width:2.2]`}
          >
            <path d="M20 11a8 8 0 1 0-2.3 5.7" />
            <path d="M20 4v7h-7" />
          </svg>
          Generate password
        </span>
      </Button>
      <Button className={PILL_BUTTON} onPress={() => void copy()} isDisabled={value === ''}>
        <span className={pill}>
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            aria-hidden="true"
            className={`${ICON} [stroke-width:2]`}
          >
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
          </svg>
          Copy
        </span>
      </Button>
      {/* Empty, it takes no height (a flex item with no content), so nothing moves until Copied. */}
      <span
        role="status"
        className={`text-sm font-semibold text-sprout-deep ${centered ? 'basis-full text-center' : ''}`}
      >
        {note}
      </span>
    </span>
  )
}
