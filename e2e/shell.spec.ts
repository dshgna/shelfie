import { expect, test } from '@playwright/test'
import { openSignedIn } from './fake-supabase'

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
