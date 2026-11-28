import type { Page } from '@playwright/test'
import { expect, test } from './guard'
import { FAKE_SUPABASE_ORIGIN, fakeSupabase } from './fake-supabase'

// Create account and Sign in fit the window (owner, 28 Nov 2026): CSS only. On the phone layout
// the jar, the wordmark and the form share the window's centre line, the jar never goes below
// 56px and gets smaller as the window gets shorter, and the main button is on screen. At every size
// below, including 320x568, the whole page fits with no scrolling; the wide layout fits at 1280x720
// and 1366x768. (Landscape phones, very large text and an open keyboard scroll the page normally.)

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })
test.skip(({ isMobile }) => isMobile, 'desktop project only')

const PHONE_SIZES = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [360, 740],
  [412, 915],
  [430, 932],
  [768, 1024],
] as const
const WIDE_SIZES = [
  [1280, 720],
  [1366, 768],
] as const

const TABS = [
  ['Create account', 'Create account'],
  ['Sign in', 'Sign in'],
] as const

async function open(page: Page, tab: string) {
  await fakeSupabase(page.context())
  await page.goto('/app/')
  await page.getByRole('tab', { name: tab }).click()
}

/** The phone entry page's parts: the jar (on its ledge), the wordmark and the tabs with the form. */
function parts(page: Page) {
  const column = page.locator('h1.sr-only').locator('xpath=..')
  return {
    mascot: column.locator('> svg'),
    wordmark: column.getByText('Shelfie', { exact: true }),
    form: page.locator('h1.sr-only + div'),
  }
}

async function measure(page: Page) {
  return page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    height: innerHeight,
    centre: document.documentElement.clientWidth / 2,
  }))
}

async function expectInside(page: Page, name: string) {
  const box = await page.getByRole('button', { name, exact: true }).boundingBox()
  const { height, centre } = await measure(page)
  expect(box).not.toBeNull()
  if (!box) return
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(height)
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(centre * 2)
  expect(box.height).toBeGreaterThanOrEqual(44)
}

for (const [width, height] of PHONE_SIZES) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    for (const [tab, button] of TABS) {
      test(`${tab} fits, centred, with no scrolling`, async ({ page }) => {
        await open(page, tab)
        const m = await measure(page)
        expect(m.sideways).toBe(0)
        expect(m.scrollHeight).toBeLessThanOrEqual(m.height)
        const { mascot, wordmark, form } = parts(page)
        for (const part of [mascot, wordmark, form]) {
          const box = await part.boundingBox()
          expect(box).not.toBeNull()
          if (box) expect(Math.abs(box.x + box.width / 2 - m.centre)).toBeLessThanOrEqual(2)
        }
        expect((await mascot.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(56)
        await expectInside(page, button)
      })
    }
  })
}

test('the jar gets smaller as the window gets shorter, without a jump', async ({ page }) => {
  await open(page, 'Create account')
  const widths: number[] = []
  // From 844 down to 568 tall in 12px steps: never larger than the step before, never a big drop.
  for (let h = 844; h >= 568; h -= 12) {
    await page.setViewportSize({ width: 390, height: h })
    widths.push((await parts(page).mascot.boundingBox())?.width ?? 0)
  }
  const at844 = widths[0] ?? 0
  const at568 = widths[widths.length - 1] ?? 0
  expect(at568).toBeLessThan(at844)
  expect(at568).toBeGreaterThanOrEqual(56)
  for (let i = 1; i < widths.length; i += 1) {
    const step = (widths[i - 1] ?? 0) - (widths[i] ?? 0)
    expect(step).toBeGreaterThanOrEqual(-0.5)
    expect(step).toBeLessThanOrEqual(5)
  }
  // And 640 tall is smaller than 844 tall.
  await page.setViewportSize({ width: 390, height: 640 })
  expect((await parts(page).mascot.boundingBox())?.width ?? 0).toBeLessThan(at844)
})

for (const [width, height] of WIDE_SIZES) {
  test.describe(`at ${width}x${height} (web)`, () => {
    test.use({ viewport: { width, height } })
    for (const [tab, button] of TABS) {
      test(`${tab}: the brand panel and the card fit with no scrolling`, async ({ page }) => {
        await open(page, tab)
        const m = await measure(page)
        expect(m.sideways).toBe(0)
        expect(m.scrollHeight).toBeLessThanOrEqual(m.height)
        await expect(page.getByText('Restock on time')).toBeVisible()
        await expect(page.getByText(/Your items live on your device/)).toBeVisible()
        expect((await page.locator('main').boundingBox())?.width).toBeCloseTo(480, 0)
        await expectInside(page, button)
      })
    }
  })
}
