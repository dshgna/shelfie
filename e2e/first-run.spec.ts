import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './guard'
import {
  FAKE_SUPABASE_ORIGIN,
  TEST_PASSWORD,
  accountMenuButton,
  fakeSupabase,
} from './fake-supabase'
import { addOneItem } from './fill-helpers'

// First run (owner, 28 Nov 2026): real accounts start with empty shelves, and empty shelves open
// Fill my shelves first, on Choose a method, where unavailable methods say Planned and are greyed
// out.
// `?empty` stops the e2e build from putting its example items in (src/ui/seed.ts). Each test has
// a fresh browser context, so IndexedDB starts empty. Invented addresses only.

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })

const QUESTION = 'How do you want to fill your shelves?'
const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Fill my shelves' })

/** Fails the test later if the Shelves screen ever shows without Fill my shelves over it. */
async function watchForShelvesFlash(page: Page) {
  await page.addInitScript(() => {
    const flag = window as unknown as { shelvesFlashed?: boolean }
    new MutationObserver(() => {
      if (
        document.querySelector('[aria-label="Pages"]') &&
        !document.querySelector('[role="dialog"]')
      ) {
        flag.shelvesFlashed = true
      }
    }).observe(document, { childList: true, subtree: true })
  })
}

async function createAccount(page: Page, email: string) {
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
}

async function startNewAccount(
  page: Page,
  path = '/app/?empty',
  email = 'new-person@example.test',
) {
  await fakeSupabase(page.context())
  await page.goto(path)
  await createAccount(page, email)
  const dialog = dialogOf(page)
  await expect(dialog.getByText(QUESTION)).toBeVisible()
  return dialog
}

/** The method cards: the only buttons with a description (Close has none). */
const cards = (page: Page) => dialogOf(page).locator('button[aria-describedby]')

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('a new account lands on Fill my shelves, with no Shelves screen first', async ({
      page,
    }) => {
      await watchForShelvesFlash(page)
      await startNewAccount(page)
      expect(
        await page.evaluate(
          () => (window as unknown as { shelvesFlashed?: boolean }).shelvesFlashed,
        ),
      ).toBeFalsy()
    })

    test('it fits the window with no scrolling either way', async ({ page }) => {
      await startNewAccount(page)
      const fit = await page.evaluate(() => {
        const region = document.querySelector('[role="dialog"] [data-scroll-region]') as HTMLElement
        return {
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          page: document.documentElement.scrollHeight - innerHeight,
          region: region.scrollHeight - region.clientHeight,
        }
      })
      expect(fit).toEqual({ sideways: 0, page: 0, region: 0 })
    })

    test('the question bubble spans its row and matches the home heading weight', async ({
      page,
    }) => {
      await startNewAccount(page)
      const question = dialogOf(page).getByText(QUESTION, { exact: true })
      const bubble = width < 768 ? question : question.locator('..')
      const row = width < 768 ? question.locator('..') : question.locator('../..')
      const bubbleBox = await bubble.boundingBox()
      const rowBox = await row.boundingBox()
      expect((bubbleBox?.x ?? 0) + (bubbleBox?.width ?? 0)).toBeCloseTo(
        (rowBox?.x ?? 0) + (rowBox?.width ?? 0),
        0,
      )
      expect(await question.evaluate((element) => getComputedStyle(element).fontWeight)).toBe('600')
    })

    test('unavailable methods say Planned and do nothing', async ({ page }) => {
      await startNewAccount(page)
      if (width < 768) {
        await expect(cards(page)).toHaveCount(6)
        await expect(
          dialogOf(page).getByRole('button', { name: 'Upload screenshots', exact: true }),
        ).not.toHaveAttribute('aria-disabled')
        await expect(
          dialogOf(page).getByRole('button', { name: 'Add each item', exact: true }),
        ).not.toHaveAttribute('aria-disabled')
        const methods = dialogOf(page).locator('button[aria-describedby][aria-disabled="true"]')
        await expect(methods).toHaveCount(4)
        for (const card of await methods.all()) {
          await expect(card).toHaveAttribute('aria-disabled', 'true')
          await expect(card).toHaveAccessibleName(/, Planned$/)
          // aria-disabled: Playwright waits for it to be enabled, so press it anyway.
          await card.click({ force: true })
          await expect(dialogOf(page).getByText(QUESTION)).toBeVisible()
        }
      } else {
        // The web: Upload screenshots and Add each item open directly; Scan is phone-only.
        const group = dialogOf(page).getByRole('group', { name: 'Ways to fill your shelves' })
        await expect(group.getByRole('button')).toHaveCount(5)
        await expect(
          group.getByRole('button', { name: 'Upload screenshots', exact: true }),
        ).toBeEnabled()
        await expect(
          group.getByRole('button', { name: 'Add each item', exact: true }),
        ).toBeEnabled()
        const planned = group.locator('button:disabled')
        await expect(planned).toHaveCount(3)
        for (const card of await planned.all()) {
          await expect(card).toBeDisabled()
          await expect(card).toHaveAccessibleName(
            /^(Paste or upload orders|Connect email|Connect to a store)$/,
          )
          await expect(card).toHaveAttribute('aria-describedby', /.+/)
        }
        await expect(dialogOf(page).locator('[data-phone-only]')).toContainText('Planned')
        await expect(group.getByRole('button', { name: 'Continue' })).toHaveCount(0)
      }
      await expect(page.getByRole('dialog', { name: 'Add Item' })).toHaveCount(0)
    })
  })
}

test('Close shows the empty Shelves screen; a reload shows Fill my shelves again', async ({
  page,
}) => {
  const dialog = await startNewAccount(page)
  await dialog.getByRole('button', { name: 'Close Fill my shelves' }).click()
  await expect(dialog).toBeHidden()
  const emptyHome = (page.viewportSize()?.width ?? 0) >= 768 ? 'Your shelves are empty' : 'Summary'
  await expect(page.getByRole('region', { name: emptyHome })).toBeVisible()
  await expect(page.getByText(/A blank shelf!/)).toBeVisible()
  await page.reload()
  await expect(dialogOf(page).getByText(QUESTION)).toBeVisible()
})

test('with Add each item switched on, a saved item persists and the shelves open directly', async ({
  page,
}) => {
  const dialog = await startNewAccount(page, '/app/?empty&methods=add')
  await addOneItem(page, dialog, { name: 'Bamboo Toothbrush', count: 2, shelf: 'Dental' })
  await expect(page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })).toBeVisible()
  await expect(dialogOf(page)).toHaveCount(0)
})

test('a second account in the same browser starts empty and sees Fill my shelves', async ({
  page,
}) => {
  const dialog = await startNewAccount(page, '/app/?empty&methods=add')
  // The first account adds an item, so its shelves are not empty.
  await addOneItem(page, dialog, { name: 'Bamboo Toothbrush', count: 2, shelf: 'Dental' })
  await expect(page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })).toBeVisible()

  await accountMenuButton(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await createAccount(page, 'second-person@example.test')
  await expect(dialogOf(page).getByText(QUESTION)).toBeVisible()
  await dialogOf(page).getByRole('button', { name: 'Close Fill my shelves' }).click()
  await expect(page.getByText(/A blank shelf!/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })).toHaveCount(0)
})

test('Choose a method has no accessibility violations', async ({ page }) => {
  await startNewAccount(page)
  const results = await new AxeBuilder({ page }).analyze()
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`),
  ).toEqual([])
})

test('Escape closes it, and focus goes to the Fill my shelves button', async ({ page }) => {
  const dialog = await startNewAccount(page)
  await expect(dialog)
    .toBeFocused({ timeout: 2000 })
    .catch(async () => {
      // React Aria may focus the first focusable element inside instead; either is inside the dialog.
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  const fillButtonId =
    (page.viewportSize()?.width ?? 0) >= 768
      ? '#fill-my-shelves-button'
      : '#fill-my-shelves-button-phone'
  await expect(page.locator(fillButtonId)).toBeFocused()
})
