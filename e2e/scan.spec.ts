import type { Page } from '@playwright/test'
import { expect, test } from './guard'
import { FAKE_SUPABASE_ORIGIN, openSignedIn, type FakeCall } from './fake-supabase'

// Scan barcodes, end to end, in the e2e build: its fake scanner "reads" the barcodes listed in
// ?scan= (src/lib/scanner/index.ts) and the fake Supabase answers the barcode-lookup function
// (e2e/fake-supabase.ts). No real camera, no real network: guard.ts fails the run if anything,
// Open Food Facts included, is requested from any other origin.

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })
test.skip(({ isMobile }) => !isMobile, 'phone project only (the phone app layout)')

const GEL = '4006381333931'
const SUDS = '036000291452'
const lookups = (calls: FakeCall[]) =>
  calls.filter((call) => call.path === '/functions/v1/barcode-lookup')

async function openScan(page: Page, query: string) {
  const calls = await openSignedIn(page, `/app/?methods=scan&${query}`)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await dialog.getByRole('button', { name: 'Scan receipts and barcodes' }).click()
  return { dialog, calls }
}

test('with lookups off: nothing is sent, and the scans come to Review flagged', async ({
  page,
}) => {
  const { dialog, calls } = await openScan(page, `scan=${GEL},${SUDS}`)
  await expect(dialog.getByText('Look up product names online?')).toBeVisible()
  await dialog.getByRole('button', { name: "No, I'll type names" }).click()
  await expect(dialog.getByText('2 scanned', { exact: true })).toBeVisible()
  expect(lookups(calls)).toEqual([])

  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog.getByRole('tab', { name: 'To check · 2' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(dialog.getByText(`Barcode ${GEL}`)).toBeVisible()
  expect(lookups(calls)).toEqual([])
})

test('with lookups on: only the barcode number goes to the function, and names come back', async ({
  page,
}) => {
  const { dialog, calls } = await openScan(page, `scan=${GEL},${SUDS}`)
  await dialog.getByRole('button', { name: 'Yes, look up barcodes' }).click()
  await dialog.getByRole('button', { name: 'Got it' }).click()
  await expect(dialog.getByText('2 scanned', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Invented Washing-Up Liquid', { exact: true })).toBeVisible()
  expect(lookups(calls).map((call) => call.body)).toEqual([{ code: GEL }, { code: SUDS }])

  await dialog.getByRole('button', { name: 'Done' }).click()
  await dialog.getByRole('tab', { name: /^All/ }).click()
  await expect(dialog.getByText('Invented Gel Cleanser')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add 2 to my shelves' }).click()
  await expect(dialog.getByRole('heading', { name: /^2 items on your shelves$/i })).toBeFocused()

  // The choice is remembered: scanning again asks nothing, and the tip stays hidden.
  await dialog.getByRole('button', { name: 'Fill more' }).click()
  await dialog.getByRole('button', { name: 'Scan receipts and barcodes' }).click()
  await expect(dialog.getByRole('button', { name: 'Show the scanning tip' })).toBeVisible()
  await expect(dialog.getByText('Look up product names online?')).toHaveCount(0)
})

test('a refused camera shows the calm screen with a way back', async ({ page }) => {
  const { dialog } = await openScan(page, 'camera=denied')
  await dialog.getByRole('button', { name: "No, I'll type names" }).click()
  await expect(dialog.getByText('Shelfie needs the camera to scan barcodes.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add items another way' }).click()
  await expect(dialog.getByText('How do you want to fill your shelves?')).toBeVisible()
})

test('Account settings has the lookup switch, off by default, and it sticks', async ({ page }) => {
  await openSignedIn(page)
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Account settings' }).click()
  const toggle = page.getByRole('switch', { name: 'Look up barcodes online' })
  await expect(toggle).not.toBeChecked()
  await expect(toggle).toBeEnabled() // once the saved choice has loaded
  await expect(page.getByText(/Open Database License \(ODbL\)/)).toBeVisible()
  await toggle.check({ force: true })
  // Reload only once the choice is saved in the account's own database (shelfie-<userId>).
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((done) => {
            const id = '0b7e3c1a-1111-4aaa-8bbb-00000000e2e1' // TEST_EMAIL's invented id
            const open = indexedDB.open(`shelfie-${id}`)
            open.onerror = () => done('')
            open.onsuccess = () => {
              const read = open.result.transaction('users').objectStore('users').getAll()
              read.onsuccess = () => {
                const user = (read.result as { userPrefs?: { barcodeLookup?: string } }[])[0]
                done(user?.userPrefs?.barcodeLookup ?? '')
                open.result.close()
              }
              read.onerror = () => done('')
            }
          }),
      ),
    )
    .toBe('on')
  await page.reload()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Account settings' }).click()
  await expect(page.getByRole('switch', { name: 'Look up barcodes online' })).toBeChecked()
})

// Small screens (docs/development.md): no sideways scroll, and the controls in view.
for (const [width, height] of [
  [320, 568],
  [390, 844],
] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })
    test('the question card and the scan screen fit', async ({ page }) => {
      const { dialog } = await openScan(page, `scan=${GEL}`)
      const sideways = () =>
        page.evaluate(() => {
          const scan = document.querySelector('.barcode-scanner-modal') as HTMLElement
          return Math.max(
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
            scan.scrollWidth - scan.clientWidth,
          )
        })
      const yes = dialog.getByRole('button', { name: 'Yes, look up barcodes' })
      await yes.scrollIntoViewIfNeeded()
      await expect(yes).toBeInViewport()
      expect(await sideways()).toBe(0)
      await yes.click()
      await expect(dialog.getByText('1 scanned', { exact: true })).toBeVisible()
      expect(await sideways()).toBe(0)
      for (const name of ['Back to Fill my shelves', 'Done']) {
        await expect(dialog.getByRole('button', { name })).toBeInViewport()
      }
    })
  })
}

test('with the browser text size at 200%, the scan screen still fits sideways', async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
  const { dialog } = await openScan(page, `scan=${GEL}`)
  const yes = dialog.getByRole('button', { name: 'Yes, look up barcodes' })
  await yes.scrollIntoViewIfNeeded()
  await yes.click()
  const done = dialog.getByRole('button', { name: 'Done' })
  await done.scrollIntoViewIfNeeded()
  await expect(done).toBeInViewport()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0)
})
