// The account menu: Account settings and Sign out. On the web it is the header's account button;
// on the phone it is "More" in the bottom bar (until the account design arrives). Sign out keeps the shelves on this
// device (signOut only ends this device's session) and returns to the sign-in screen.

import { useState } from 'react'
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'
import { useAuth } from '../../auth/useAuth'
import { FOCUS_RING } from '../fields'
import { FOCUS } from '../auth/styles'
import { messageFor } from '../auth/useAuthSubmit'
import { UserIcon } from './parts'

export const ACCOUNT_MENU_ID = 'account-menu-button'
export const ACCOUNT_MENU_NAV_ID = 'account-menu-nav-button'

/** Focuses whichever account menu button is showing (the header's or the bottom bar's). */
export function focusAccountMenu() {
  for (const id of [ACCOUNT_MENU_ID, ACCOUNT_MENU_NAV_ID]) {
    const button = document.getElementById(id)
    if (button && button.offsetParent !== null) {
      button.focus()
      return
    }
  }
}

function DotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      className="flex-none fill-current"
    >
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  )
}

const ITEM = `flex min-h-[44px] cursor-default items-center rounded-lg px-3 text-base text-ink outline-none data-focused:bg-surface-2 ${FOCUS_RING}`

export function AccountMenu({
  onOpenAccount,
  variant = 'header',
}: {
  onOpenAccount: () => void
  /** 'nav': "More" in the phone's bottom bar. */
  variant?: 'header' | 'nav'
}) {
  const nav = variant === 'nav'
  const { signOut } = useAuth()
  const [problem, setProblem] = useState('')
  return (
    <div className={nav ? 'relative flex min-w-0 flex-1' : 'relative'}>
      <MenuTrigger>
        {nav ? (
          <Button
            id={ACCOUNT_MENU_NAV_ID}
            aria-label="More"
            className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold text-muted data-hovered:text-ink ${FOCUS}`}
          >
            <span className="grid h-7 w-12 place-items-center">
              <DotsIcon />
            </span>
            More
          </Button>
        ) : (
          <Button
            id={ACCOUNT_MENU_ID}
            aria-label="Account menu"
            className={`grid size-[44px] place-items-center rounded-xl border border-edge bg-surface text-ink data-hovered:bg-surface-2 data-pressed:bg-surface-2 ${FOCUS}`}
          >
            <UserIcon />
          </Button>
        )}
        <Popover
          placement={nav ? 'top end' : 'bottom end'}
          className="min-w-48 rounded-xl border border-line bg-surface p-1 shadow-lg shadow-ink/10"
        >
          <Menu
            className="outline-none"
            onAction={(key) => {
              if (key === 'account') onOpenAccount()
              if (key === 'sign-out') {
                setProblem('')
                signOut().catch((error: unknown) => setProblem(messageFor(error)))
              }
            }}
          >
            <MenuItem id="account" className={ITEM}>
              Account settings
            </MenuItem>
            <MenuItem id="sign-out" className={ITEM}>
              Sign out
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      <p
        aria-live="polite"
        className="absolute top-full right-0 z-10 m-0 mt-1 w-max max-w-64 text-sm font-semibold text-danger"
      >
        {problem}
      </p>
    </div>
  )
}
