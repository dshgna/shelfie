import { expect, test } from './guard'
import { FAKE_SUPABASE_ORIGIN, openSignedIn } from './fake-supabase'

// Scan, end to end, with Chromium's fake camera (no real camera) and the mock scan reader (no
// network): choose Scan, take two pictures, Done, Review, Add, Done. Scan is on only in the phone
// app; the e2e build's ?methods=scan switches it on in the browser.

test.use({
  allowedOrigins: [FAKE_SUPABASE_ORIGIN],
  permissions: ['camera'],
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
})
test.skip(({ isMobile }) => !isMobile, 'phone project only (the phone app layout)')

test('scan two pictures, review the rows and add them', async ({ page }) => {
  await openSignedIn(page, '/app/?methods=scan')
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await dialog.getByRole('button', { name: 'Scan receipts and barcodes' }).click()

  await expect(dialog.getByRole('heading', { name: 'Scan' })).toBeVisible()
  await expect(dialog.getByRole('radio', { name: 'Receipt' })).toBeChecked()
  const done = dialog.getByRole('button', { name: 'Done' })
  await expect(done).toBeDisabled()
  await dialog.getByRole('button', { name: 'Got it' }).click()
  await expect(dialog.getByRole('button', { name: 'Got it' })).toHaveCount(0)

  const shutter = dialog.getByRole('button', { name: 'Take picture' })
  await expect(shutter).toBeEnabled()
  await shutter.click()
  await expect(dialog.getByText('1 scanned')).toBeVisible()
  await shutter.click()
  await expect(dialog.getByText('2 scanned')).toBeVisible()

  await done.click()
  await expect(dialog.getByRole('heading', { name: 'Review 5 Items' })).toBeVisible()
  await dialog.getByRole('tab', { name: /^All/ }).click()
  await dialog.getByRole('button', { name: 'Add 4 to my shelves' }).click()
  await expect(dialog.getByRole('heading', { name: /^4 items on your shelves$/i })).toBeFocused()

  // The tip stays dismissed next time (saved in the account's prefs).
  await dialog.getByRole('button', { name: 'Fill more' }).click()
  await dialog.getByRole('button', { name: 'Scan receipts and barcodes' }).click()
  await expect(dialog.getByRole('button', { name: 'Take picture' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Got it' })).toHaveCount(0)
})
