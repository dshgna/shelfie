import type { Page } from '@playwright/test'
import { FAKE_SUPABASE_ORIGIN, openSignedIn } from './fake-supabase'
import { expect, test } from './guard'
import { openPaste, ordersBox } from './fill-helpers'

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })

async function addMultipackAndCapture(page: Page, width: number, height: number, output: string) {
  await page.setViewportSize({ width, height })
  await openSignedIn(page, '/app/?methods=paste')
  await page.getByRole('button', { name: 'Fill my shelves', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await openPaste(page, dialog)
  await ordersBox(page, dialog).fill('Invented order text')
  await dialog.getByRole('button', { name: 'Read my orders' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 6 Items' })).toBeVisible()
  await dialog.getByRole('tab', { name: /^All/ }).click()
  await dialog.getByRole('button', { name: 'Add 5 to my shelves' }).click()
  await dialog.getByRole('button', { name: 'See my shelves' }).click()
  await expect(page.getByText('Pack of 30', { exact: true })).toBeVisible()
  await expect(page.getByText(/\d+ of 30 left/)).toBeVisible()
  await page.screenshot({ path: output, fullPage: true })
}

test('capture 1280px multipack shelf', async ({ page }, testInfo) => {
  await addMultipackAndCapture(
    page,
    1280,
    900,
    testInfo.outputPath('multipack-1280.png'),
  )
})

test('capture 390px multipack shelf', async ({ page }, testInfo) => {
  await addMultipackAndCapture(
    page,
    390,
    844,
    testInfo.outputPath('multipack-390.png'),
  )
})
