import type { Locator, Page } from '@playwright/test'
import { expect, test } from './guard'
import {
  accountMenuButton,
  FAKE_SUPABASE_ORIGIN,
  fakeSupabase,
  openSignedIn,
  recoveryHash,
  TEST_EMAIL,
  TEST_PASSWORD,
} from './fake-supabase'

// Small screens (docs/development.md): at 320x568 and 390x844 no screen scrolls sideways, and each
// screen's main button is on screen without scrolling the page, or inside a scrolling region that
// is (the shelves, a dialog's body). With the browser's text size at 200% nothing is pushed off
// the side and the main button can still be reached. Invented data only (the seed items).
// The "can't start" screen is checked in unconfigured.spec.ts (it is served by another build).

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })
// The phone project: a mobile viewport, where content wider than the screen zooms the page out.
test.skip(({ isMobile }) => !isMobile, 'phone project only')

interface Screen {
  name: string
  open: (page: Page) => Promise<unknown>
  primary: (page: Page) => Locator
}

const SCREENS: Screen[] = [
  {
    name: 'Create account',
    open: async (page) => {
      await fakeSupabase(page.context())
      await page.goto('/app/')
    },
    primary: (page) => page.getByRole('button', { name: 'Create account' }),
  },
  {
    name: 'Sign in',
    open: async (page) => {
      await fakeSupabase(page.context())
      await page.goto('/app/')
      await page.getByRole('tab', { name: 'Sign in' }).click()
    },
    primary: (page) => page.getByRole('button', { name: 'Sign in', exact: true }),
  },
  {
    name: 'Forgot password',
    open: async (page) => {
      await fakeSupabase(page.context())
      await page.goto('/app/')
      await page.getByRole('tab', { name: 'Sign in' }).click()
      await page.getByRole('button', { name: 'Forgot password?' }).click()
    },
    primary: (page) => page.getByRole('button', { name: 'Send reset link' }),
  },
  {
    name: 'Check your email',
    open: async (page) => {
      await fakeSupabase(page.context(), { confirmEmail: true })
      await page.goto('/app/')
      await page.getByLabel('Email').fill(TEST_EMAIL)
      await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD)
      await page.getByRole('button', { name: 'Create account' }).click()
    },
    primary: (page) => page.getByRole('button', { name: 'Resend email' }),
  },
  {
    name: 'Reset password',
    open: async (page) => {
      await fakeSupabase(page.context())
      await page.goto(`/app/reset-password/#${recoveryHash()}`)
    },
    primary: (page) => page.getByRole('button', { name: 'Save new password' }),
  },
  {
    name: 'Shelves',
    open: (page) => openSignedIn(page),
    primary: (page) => page.getByRole('button', { name: 'Fill my shelves' }),
  },
  {
    name: 'Shopping',
    open: async (page) => {
      await openSignedIn(page)
      await page.getByRole('button', { name: 'Shop now' }).click()
    },
    primary: (page) => page.getByRole('button', { name: /checked to stock/ }),
  },
  {
    name: 'Fill my shelves',
    open: async (page) => {
      await openSignedIn(page)
      await page.getByRole('button', { name: 'Fill my shelves' }).click()
    },
    // Every method is Planned for now, so the way on is Close.
    primary: (page) => page.getByRole('button', { name: 'Close Fill my shelves' }),
  },
  {
    name: 'Upload screenshots',
    open: async (page) => {
      await openSignedIn(page)
      await page.getByRole('button', { name: 'Fill my shelves' }).click()
      await page
        .getByRole('dialog', { name: 'Fill my shelves' })
        .getByRole('button', { name: 'Upload screenshots', exact: true })
        .click()
    },
    // Read stays at the bottom of the screen's scrolling body.
    primary: (page) => page.getByRole('button', { name: /^Read/ }),
  },
  {
    name: 'Item editor',
    open: async (page) => {
      await openSignedIn(page)
      await page.locator('[data-item-id] button').first().click()
    },
    primary: (page) => page.getByRole('button', { name: 'Save item' }),
  },
  {
    name: 'Account settings',
    open: async (page) => {
      await openSignedIn(page)
      await accountMenuButton(page).click()
      await page.getByRole('menuitem', { name: 'Account settings' }).click()
    },
    primary: (page) => page.getByRole('button', { name: 'Sign out' }),
  },
]

/** Content wider than the screen, in CSS px (0 when it fits). */
async function sideways(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

/**
 * 'visible': fully inside the window. 'region': inside a scrolling region (not the page) that is
 * itself fully inside the window. Otherwise where it is.
 */
async function placement(button: Locator): Promise<string> {
  return button.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    if (r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= width + 0.5) {
      return 'visible'
    }
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const style = getComputedStyle(p)
      if (/(auto|scroll)/.test(style.overflowY) && p.scrollHeight > p.clientHeight) {
        const pr = p.getBoundingClientRect()
        if (pr.top >= -0.5 && pr.bottom <= innerHeight + 0.5) return 'region'
      }
    }
    return `off screen (top ${Math.round(r.top)}, bottom ${Math.round(r.bottom)})`
  })
}

for (const [width, height] of [
  [320, 568],
  [390, 844],
] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    for (const screen of SCREENS) {
      test(`${screen.name}: no sideways scroll, and the main button is reachable without scrolling the page`, async ({
        page,
      }) => {
        await screen.open(page)
        const button = screen.primary(page).first()
        await expect(button).toBeAttached()
        expect(await sideways(page)).toBe(0)
        expect(['visible', 'region']).toContain(await placement(button))
      })
    }
  })
}

test.describe('with the browser text size at 200%', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  for (const screen of SCREENS) {
    test(`${screen.name}: nothing goes off the side, and the main button can be reached`, async ({
      page,
    }) => {
      // Chrome's own text size setting (16px to 32px), which our rem sizes follow.
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
      await screen.open(page)
      const button = screen.primary(page).first()
      await expect(button).toBeAttached()
      expect(await sideways(page)).toBe(0)
      // Scrolled to (the page or its region), it is whole: nothing clips it.
      await button.scrollIntoViewIfNeeded()
      expect(await placement(button)).toBe('visible')
    })
  }
})
