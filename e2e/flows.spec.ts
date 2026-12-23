import type { Locator, Page } from '@playwright/test'
import { expect, test } from './guard'
import { FAKE_SUPABASE_ORIGIN, openSignedIn, setStock, showPage } from './fake-supabase'
import { openPaste, ordersBox } from './fill-helpers'

// The main flows end to end, on the app's invented example items and the mock order reader's
// invented rows. Every test here fails on a request to another origin or a CSP violation (guard.ts).

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })
// The fake Supabase project is answered in the browser (e2e/fake-supabase.ts), never reached.
test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })

const row = (page: Page, name: string): Locator =>
  page.getByRole('listitem').filter({
    has: page.getByRole('button', { name: `Open ${name} to edit` }),
  })

const reviewRow = (dialog: Locator, name: string): Locator =>
  dialog
    .locator('li')
    .filter({ has: dialog.page().getByRole('button', { name: `Edit details of ${name}` }) })

// Paste is enabled by the e2e build's switch; Add each item is available in every build.
const WITH_METHODS = '/app/?methods=paste'

async function openReview(page: Page): Promise<Locator> {
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await openPaste(page, dialog)
  await ordersBox(page, dialog).fill('Invented order: 2 things')
  await dialog.getByRole('button', { name: 'Read my orders' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 6 Items' })).toBeVisible()
  // Review opens on the rows to check; these tests use every row.
  await dialog.getByRole('tab', { name: /^All/ }).click()
  return dialog
}

test('adds a new item through Add each item on the phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only')
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const fill = page.getByRole('dialog', { name: 'Fill my shelves' })
  await fill.getByRole('button', { name: 'Add each item' }).click()

  const form = fill.getByRole('region', { name: 'Add an item' })
  await expect(form.getByRole('heading', { name: 'Add an item' })).toBeFocused()
  await form.getByRole('textbox', { name: 'Name' }).fill('Bamboo Toothbrush')
  await form.getByRole('textbox', { name: 'Brand' }).fill('Pinecrest')
  for (let n = 1; n < 4; n++) await form.getByRole('button', { name: /^One more/ }).click()
  await expect(form.getByRole('radio', { name: 'Dental › Dental Care' })).toBeChecked()
  await fill.getByRole('button', { name: 'Review 1 item' }).click()
  await fill.getByRole('button', { name: 'Back' }).click()
  await expect(fill.getByRole('heading', { name: 'Added so far (1)' })).toBeVisible()
  await fill.getByRole('button', { name: 'Review 1 item' }).click()
  await fill.getByRole('button', { name: 'Add 1 to my shelves' }).click()
  await fill.getByRole('button', { name: 'See my shelves' }).click()

  const open = page.getByRole('button', { name: 'Open Bamboo Toothbrush to edit' })
  await expect(open).toBeVisible()
  await expect(row(page, 'Bamboo Toothbrush')).toContainText('4 left')
  await expect(row(page, 'Bamboo Toothbrush')).toContainText('Pinecrest')

  // It was saved as typed: the editor reopens with the same values.
  await open.click()
  const saved = page.getByRole('dialog', { name: 'Edit Item' })
  await expect(saved.getByRole('textbox', { name: 'Name' })).toHaveValue('Bamboo Toothbrush')
  await expect(saved.getByRole('textbox', { name: 'In stock' })).toHaveValue('4')
  await expect(saved.getByRole('button', { name: /Shelf/ })).toContainText('Dental')
})

test('the stock set in the item editor shows on the card and in the summary', async ({ page }) => {
  await openSignedIn(page)
  // Kitchen Sponges: 0 left, so out of stock and counted in "to restock".
  const sponges = row(page, 'Kitchen Sponges')
  await expect(sponges).toContainText('Out of stock')
  await expect(page.getByRole('button', { name: /3 to restock/ })).toBeVisible()
  await setStock(page, 'Kitchen Sponges', 4)
  await expect(sponges).not.toContainText('Out of stock')
  await expect(page.getByRole('button', { name: /2 to restock/ })).toBeVisible()
  await setStock(page, 'Kitchen Sponges', 0)
  await expect(sponges).toContainText('Out of stock')
})

test('builds the shopping list from low stock and copies it', async ({ page }) => {
  await openSignedIn(page)
  await showPage(page, 'shopping')
  const panel = page.getByRole('tabpanel', { name: /Shopping/ })
  await expect(panel.getByRole('checkbox', { name: /Mint Toothpaste/ })).toHaveCount(0)

  // Mint Toothpaste: 3 tubes, reorder at 1 left. Setting it to 1 puts it on the list.
  await showPage(page, 'shelves')
  await setStock(page, 'Mint Toothpaste', 1)
  await expect(row(page, 'Mint Toothpaste')).toContainText('Low · 1 left')

  await showPage(page, 'shopping')
  await expect(panel.getByRole('checkbox', { name: /Mint Toothpaste/ })).toBeAttached()
  await expect(panel.getByRole('checkbox', { name: /Oat Shampoo/ })).toBeAttached()

  await panel.getByRole('button', { name: 'Copy list' }).click()
  await expect(panel.getByRole('status')).toHaveText('Shopping list copied')
  const lines = (await page.evaluate(() => navigator.clipboard.readText())).split('\n')
  expect(lines[0]).toBe('Shopping list')
  expect(lines).toContain('- Oat Shampoo x1 (bottle)')
  expect(lines.some((line) => /^- Mint Toothpaste x\d+ \(tubes?\)$/.test(line))).toBe(true)
  expect(lines.slice(1).every((line) => line.startsWith('- '))).toBe(true)
})

test('Fill my shelves: review, edit one row, mark a gift, add, and see the Done count', async ({
  page,
}) => {
  const dialog = await openReview(page)

  // Open one Edit and change a field.
  const edit = dialog.getByRole('button', { name: 'Edit details of Rice Water Toner' })
  await edit.click()
  const editor = dialog.getByRole('group', { name: 'Details of Rice Water Toner' })
  await editor.getByRole('textbox', { name: 'Quantity' }).fill('3')
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(editor).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(reviewRow(dialog, 'Rice Water Toner')).toContainText('3 bought')

  // Toggle Gift or return on, off, then on again for one row.
  const add = dialog.getByRole('button', { name: /to my shelves/ })
  const lemon = reviewRow(dialog, 'Lemon Washing-Up Liquid')
  await expect(add).toHaveText('Add 5 to my shelves')
  await lemon.getByText('Gift or return', { exact: true }).click()
  await expect(lemon).toContainText("Gift or return · won't be added")
  await expect(add).toHaveText('Add 4 to my shelves')
  await lemon.getByText('Gift or return', { exact: true }).click()
  await expect(lemon).toContainText('Yours · will be added')
  await expect(add).toHaveText('Add 5 to my shelves')
  await lemon.getByText('Gift or return', { exact: true }).click()
  await expect(add).toHaveText('Add 4 to my shelves')

  await add.click()
  await expect(dialog.getByRole('heading', { name: /^4 items on your shelves$/i })).toBeFocused()
  await expect(
    dialog.getByRole('list', { name: 'Steps' }).getByRole('listitem').last(),
  ).toHaveAttribute('aria-current', 'step')
  // Rice Water Toner and Gentle Gel Wash are new, Oat Shampoo is topped up, and Lemon
  // Washing-Up Liquid and Lavender Bath Salts are left out.
  await expect(dialog.getByRole('status')).toHaveText(
    '2 marked as gift or return, so I left them off.',
  )

  await dialog.getByRole('button', { name: 'See my shelves' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Rice Water Toner')).toContainText('3 left')
  await expect(page.getByRole('button', { name: 'Open Gentle Gel Wash to edit' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Open Lemon Washing-Up Liquid to edit' }),
  ).toHaveCount(0)
})

test('exactly one Edit button per review row', async ({ page }) => {
  const dialog = await openReview(page)
  const rows = dialog
    .locator('li')
    .filter({ has: page.getByRole('button', { name: /^Edit details of/ }) })
  const edits = dialog.getByRole('button', { name: /^Edit\b/ })

  await expect(rows).toHaveCount(6)
  await expect(edits).toHaveCount(6)
  for (const r of await rows.all()) {
    await expect(r.getByRole('button', { name: /^Edit\b/ })).toHaveCount(1)
  }

  // Opening a row's editor doesn't add or remove an Edit button anywhere.
  await dialog.getByRole('button', { name: 'Edit details of Oat Shampoo' }).click()
  await expect(dialog.getByRole('group', { name: 'Details of Oat Shampoo' })).toBeVisible()
  await expect(edits).toHaveCount(6)
  for (const r of await rows.all()) {
    await expect(r.getByRole('button', { name: /^Edit\b/ })).toHaveCount(1)
  }
})
