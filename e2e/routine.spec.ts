import { expect, test, type Page } from '@playwright/test'
import { openSignedIn, search } from './fake-supabase'

// The skincare routine on the shelves (home page design, 28 Nov 2026: no Gap cards; the line
// under the heading says what is missing), with the app's invented example items:
// Cleansing Balm (step 1), Gel Cleanser (step 2) and Eye Cream (an extra, expired 12 days ago).

const routine = (page: Page) => page.getByRole('region', { name: 'Skincare Routine' })

test('shows the stocked steps in order, then the extras, with how many are covered', async ({
  page,
}) => {
  await openSignedIn(page)
  const section = routine(page)
  await expect(section.getByRole('heading', { name: /Skincare Routine/i })).toBeVisible()
  // The phone says "2 of 7 steps"; md and up say which are missing.
  const line = section.getByText(/^2 of 7 steps/).filter({ visible: true })
  await expect(line).toHaveText(/^2 of 7 steps(| stocked\. 5 steps are missing\.)$/)
  const labels = await section.locator(':scope > ul > li > p:first-child').allTextContents()
  expect(labels).toEqual(['Step 1 · Oil Cleanser', 'Step 2 · Water Cleanser', 'Eye Cream'])
})

test('each item shows its status in words and an icon, not colour alone', async ({ page }) => {
  await openSignedIn(page)
  const section = routine(page)
  const eye = section.locator('li').filter({ hasText: 'Eye Cream' }).last()
  const chip = eye.getByText('Expired 12 days ago')
  await expect(chip).toBeVisible()
  const icon = chip.locator('img')
  await expect(icon).toHaveAttribute('alt', '')
  expect(await icon.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)

  const balm = section.locator('li').filter({ hasText: 'Cleansing Balm' })
  await expect(balm.getByText(/^\d+% left$/)).toBeVisible()
  const gel = section.locator('li').filter({ hasText: 'Gel Cleanser' })
  await expect(
    gel
      .locator('span')
      .filter({ hasText: /^2 left$/ })
      .locator('img'),
  ).toHaveCount(1)
})

test('an empty step has no card and no Add a product button', async ({ page }) => {
  await openSignedIn(page)
  const section = routine(page)
  await expect(section.getByText('Gap', { exact: true })).toHaveCount(0)
  await expect(section.getByRole('button', { name: /^Add a product/ })).toHaveCount(0)
  await expect(section.locator(':scope > ul > li')).toHaveCount(3)
})

test('with a search, steps without a match are hidden', async ({ page }) => {
  await openSignedIn(page)
  await search(page, 'cleans')
  const section = routine(page)
  await expect(section.locator(':scope > ul > li')).toHaveCount(2)
  await search(page, 'dish soap')
  await expect(routine(page)).toHaveCount(0)
})

test('shows under All and Personal Care, not under other sections', async ({ page }) => {
  await openSignedIn(page)
  const shelves = page.getByRole('tablist', { name: 'Shelves' })
  await shelves.getByRole('tab', { name: /Home Care/ }).click()
  await expect(routine(page)).toHaveCount(0)
  await shelves.getByRole('tab', { name: /Personal Care/ }).click()
  await expect(routine(page)).toBeVisible()
})

test('routine cards are targets at least 44px tall', async ({ page }) => {
  await openSignedIn(page)
  const small = await routine(page)
    .locator('[data-item-id]')
    .evaluateAll((els) =>
      els
        .filter((el) => {
          const box = el.getBoundingClientRect()
          return box.height < 44 || box.width < 44
        })
        .map((el) => el.textContent),
    )
  expect(small).toEqual([])
})
