import { expect, test } from '@playwright/test'
import { openSignedIn } from './fake-supabase'
import { addOneItem } from './fill-helpers'

test('main actions are the same size: 168px on web, equal halves on phone', async ({ page }) => {
  await openSignedIn(page)
  const fill = await page.getByRole('button', { name: 'Fill my shelves' }).boundingBox()
  const shop = await page.getByRole('button', { name: 'Shop now' }).boundingBox()
  expect(fill && shop).toBeTruthy()
  if (!fill || !shop) return
  expect(fill.width).toBeCloseTo(shop.width, 0)
  expect(fill.height).toBeCloseTo(shop.height, 0)
  expect(fill.height).toBeGreaterThanOrEqual(44)
  const width = page.viewportSize()?.width ?? 0
  if (width >= 768) expect(fill.width).toBeCloseTo(168, 0)
  else expect(fill.width + shop.width).toBeGreaterThan((width - 32) * 0.9)
})

test('Shop now opens the shopping list', async ({ page }) => {
  await openSignedIn(page)
  await page.getByRole('button', { name: 'Shop now' }).click()
  await expect(
    page.getByText('Set how many you are buying, tick what you bought, then add it to stock.'),
  ).toBeVisible()
})

test('Fill my shelves opens its dialog, which closes back to the button', async ({ page }) => {
  await openSignedIn(page)
  const open = page.getByRole('button', { name: 'Fill my shelves' })
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Close Fill my shelves' }).click()
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()
})

test('web empty shelves show the welcome card and disable search until an item is added', async ({
  page,
}, testInfo) => {
  test.skip((page.viewportSize()?.width ?? 0) < 768, 'web-only empty state')
  await page.setViewportSize({ width: 1280, height: 900 })
  await openSignedIn(page, '/app/?empty')

  const firstRun = page.getByRole('dialog', { name: 'Fill my shelves' })
  await firstRun.getByRole('button', { name: 'Close Fill my shelves' }).click()
  const welcome = page.getByRole('region', { name: 'Your shelves are empty' })
  await expect(welcome).toBeVisible()
  await expect(
    welcome.getByRole('heading', { name: 'Your shelves are empty', level: 2 }),
  ).toBeVisible()
  await expect(welcome).toContainText(
    'Add your first items to get started. It only takes a couple of minutes.',
  )
  await expect(page.getByText(/A blank shelf!/)).toBeVisible()
  await expect(page.getByRole('tab', { name: /^Health 0$/ })).toBeVisible()
  const viewportWidth = page.viewportSize()?.width ?? 0
  for (const selector of ['header', '[data-scroll-region] main']) {
    const box = await page.locator(selector).boundingBox()
    expect(box?.x).toBeCloseTo(viewportWidth * 0.05, 0)
    expect(box?.width).toBeCloseTo(viewportWidth * 0.9, 0)
  }

  const search = page.getByRole('searchbox', { name: 'Search' })
  await expect(search).toBeDisabled()
  await expect(search).toHaveAttribute('aria-disabled', 'true')
  await expect(search).toHaveAccessibleDescription('Add an item to enable search.')
  await page.screenshot({ path: testInfo.outputPath('shelves-empty-1280.png'), fullPage: true })

  await welcome.getByRole('button', { name: 'Fill my shelves' }).click()
  await expect(page.getByRole('dialog', { name: 'Fill my shelves' })).toBeVisible()
})

test('the web welcome switches to the normal status card after adding the first item', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) < 768, 'web-only empty state')
  await page.setViewportSize({ width: 1280, height: 900 })
  await openSignedIn(page, '/app/?empty&methods=add')

  const firstRun = page.getByRole('dialog', { name: 'Fill my shelves' })
  await firstRun.getByRole('button', { name: 'Close Fill my shelves' }).click()
  const welcome = page.getByRole('region', { name: 'Your shelves are empty' })
  await expect(welcome).toBeVisible()
  await welcome.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await addOneItem(page, dialog, { name: 'Bamboo Toothbrush', count: 1, shelf: 'Dental' })

  await expect(page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Summary' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your shelves are empty' })).toHaveCount(0)
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeEnabled()
})

test('shelf sections are tabs; there is no filter row (home page design, 28 Nov 2026)', async ({
  page,
}) => {
  await openSignedIn(page)
  const shelves = page.getByRole('tablist', { name: 'Shelves' })
  await shelves.getByRole('tab', { name: /Laundry/ }).click()
  await expect(shelves.getByRole('tab', { name: /Laundry/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByRole('button', { name: /^Filter/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Needs attention/ })).toHaveCount(0)
})

test('the restock chip narrows the shelves to what needs restocking; again shows all', async ({
  page,
}) => {
  await openSignedIn(page)
  const gel = page.getByRole('button', { name: 'Open Gel Cleanser to edit' })
  await expect(gel).toBeVisible()
  await page.getByRole('button', { name: /to restock/ }).click()
  await expect(page.getByRole('button', { name: 'Open Oat Shampoo to edit' })).toBeVisible()
  await expect(gel).toHaveCount(0)
  await page.getByRole('button', { name: /to restock/ }).click()
  await expect(gel).toBeVisible()
})
