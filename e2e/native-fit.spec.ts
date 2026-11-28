import type { Page } from '@playwright/test'
import { expect, test } from './guard'
import { FAKE_SUPABASE_ORIGIN, fakeSupabase } from './fake-supabase'

// Create account and Sign in fit ONE screen on real phones, with the notch and home bar: no
// vertical or horizontal scrolling of any kind before the keyboard opens. Chromium is told the
// phone's safe-area insets (Emulation.setSafeAreaInsetsOverride), so env(safe-area-inset-*) has
// the values a phone's web view gives (iPhone: 47px top, 34px bottom). Runs against the web build
// (the `phone` project) and the native build (the `native` project, dist-e2e-native).

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })
test.skip(({ isMobile }) => !isMobile, 'phone and native projects only')

const INSETS = { top: 47, bottom: 34, left: 0, right: 0 }

export const PHONE_SIZES = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [393, 852],
  [430, 932],
] as const

const TABS = [
  ['Create account', 'Create account'],
  ['Sign in', 'Sign in'],
] as const

async function openEntry(page: Page, tab: string) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: INSETS })
  await fakeSupabase(page.context())
  await page.goto('/app/')
  await page.getByRole('tab', { name: tab }).click()
  await page.waitForTimeout(100)
}

/** How the page fits: overflow in px (0 when it fits) and any element that scrolls. */
async function measure(page: Page, button: string) {
  return page.evaluate((buttonName) => {
    const de = document.documentElement
    const scrollers: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const style = getComputedStyle(el)
      if (el.closest('[role="dialog"]')) continue
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 0.5) {
        scrollers.push(`${el.tagName.toLowerCase()} +${el.scrollHeight - el.clientHeight}px`)
      }
      if (/(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 0.5) {
        scrollers.push(`${el.tagName.toLowerCase()} sideways +${el.scrollWidth - el.clientWidth}px`)
      }
    }
    const submit = [...document.querySelectorAll('button[type="submit"]')].find(
      (el) => el.textContent?.trim() === buttonName,
    )
    const tabs = document.querySelector('[role="tablist"]')
    return {
      tooTall: Math.max(0, de.scrollHeight - innerHeight),
      tooWide: Math.max(0, de.scrollWidth - de.clientWidth),
      submitBottom: Math.round(submit?.getBoundingClientRect().bottom ?? Infinity),
      tabsTop: Math.round(tabs?.getBoundingClientRect().top ?? -Infinity),
      height: innerHeight,
      scrollers,
    }
  }, button)
}

for (const [width, height] of PHONE_SIZES) {
  test.describe(`at ${width}x${height} with a notch and home bar`, () => {
    test.use({ viewport: { width, height } })
    for (const [tab, button] of TABS) {
      test(`${tab} fits one screen, no scrolling either way`, async ({ page }) => {
        await openEntry(page, tab)
        const m = await measure(page, button)
        expect(m.tooTall, 'px too tall').toBe(0)
        expect(m.tooWide, 'px too wide').toBe(0)
        expect(m.scrollers, 'elements that scroll').toEqual([])
        // Inside the screen, clear of the notch (top inset) and the home bar (bottom inset).
        expect(m.tabsTop).toBeGreaterThanOrEqual(INSETS.top)
        expect(m.submitBottom).toBeLessThanOrEqual(m.height - INSETS.bottom)
      })
    }
  })
}
