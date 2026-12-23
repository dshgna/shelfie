import { writeFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { FAKE_SUPABASE_ORIGIN, openSignedIn } from './fake-supabase'
import { isWebLayout, openPaste, ordersBox } from './fill-helpers'
import { expect, test } from './guard'

// Fill my shelves, with the mock reader's invented rows: Oat Shampoo (tops up the example item),
// Rice Water Toner, Gentle Gel Wash (unsure shelf), Lemon Washing-Up Liquid, Dishwasher Tablets,
// and Lavender Bath Salts (returned).

// Paste is enabled by the e2e build's switch; Add each item is available in every build. Both
// layouts open an available method directly from its card.
const WITH_METHODS = '/app/?methods=paste'

// Every test fails on a request to another origin (guard.ts); the fake Supabase is answered in
// the browser.
test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })

async function openFill(page: Page): Promise<Locator> {
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await openPaste(page, dialog)
  return dialog
}

async function openReview(page: Page): Promise<Locator> {
  const dialog = await openFill(page)
  await ordersBox(page, dialog).fill('Invented order text')
  await dialog.getByRole('button', { name: 'Read my orders' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 6 Items' })).toBeVisible()
  // Review opens on the rows to check; these tests use every row.
  await dialog.getByRole('tab', { name: /^All/ }).click()
  return dialog
}

const row = (dialog: Locator, name: string) =>
  dialog
    .locator('li')
    .filter({ has: dialog.page().getByRole('button', { name: `Edit details of ${name}` }) })

const focusedLabel = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLInputElement | null
    return el?.getAttribute('aria-label') ?? el?.labels?.[0]?.textContent ?? el?.textContent
  })

test('Orders lists the import options with Now or Planned, never Coming soon', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'the phone layout')
  const dialog = await openFill(page)
  const options = dialog.getByRole('radiogroup', { name: 'How Should Orders Get In?' })
  for (const name of ['Paste text or screenshots', 'Add each item']) {
    const option = options.locator('label').filter({ hasText: name })
    await expect(option).toContainText('Now')
    await expect(option.getByRole('radio')).toBeEnabled()
  }
  for (const name of [
    'Scan with your camera',
    'Upload an export',
    'Receipt emails',
    'Claude opens the shop for me',
  ]) {
    const option = options.locator('label').filter({ hasText: name })
    await expect(option).toContainText('Planned')
    await expect(option.getByRole('radio')).toBeDisabled()
  }
  await expect(dialog.getByText(/coming soon/i)).toHaveCount(0)
  await expect(dialog.getByRole('heading', { name: 'Your Orders' })).toBeVisible()
})

test('says plainly that sending to AI will be a per-use action, and nothing leaves yet', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'the phone layout')
  const dialog = await openFill(page)
  await expect(dialog.getByText('Nothing leaves your device yet.')).toBeVisible()
  await expect(dialog.getByText(/only when you press Read my orders, each time/)).toBeVisible()
  const read = dialog.getByRole('button', { name: 'Read my orders' })
  await expect(read).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Order text' }).fill('Invented order text')
  await expect(read).toBeEnabled()
})

test('each review row has one Edit button, and only one editor opens at a time', async ({
  page,
}) => {
  const dialog = await openReview(page)
  const rows = dialog
    .locator('li')
    .filter({ has: dialog.page().getByRole('button', { name: /^Edit details of/ }) })
  await expect(rows).toHaveCount(6)
  for (const r of await rows.all()) {
    await expect(r.getByRole('button', { name: /^Edit/ })).toHaveCount(1)
  }

  await dialog.getByRole('button', { name: 'Edit details of Rice Water Toner' }).click()
  await expect(dialog.getByRole('group', { name: 'Details of Rice Water Toner' })).toBeVisible()
  expect(await focusedLabel(page)).toBe('Name')
  await expect(
    dialog.getByRole('button', { name: 'Edit details of Rice Water Toner' }),
  ).toHaveAttribute('aria-expanded', 'true')

  await dialog.getByRole('button', { name: 'Edit details of Oat Shampoo' }).click()
  await expect(dialog.getByRole('group', { name: /^Details of/ })).toHaveCount(1)
  await expect(dialog.getByRole('group', { name: 'Details of Oat Shampoo' })).toBeVisible()
})

test('Escape closes only the row editor and returns focus to its Edit button', async ({ page }) => {
  const dialog = await openReview(page)
  const edit = dialog.getByRole('button', { name: 'Edit details of Oat Shampoo' })
  await edit.click()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('group', { name: /^Details of/ })).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await expect(edit).toBeFocused()
})

test('the editor has the eight fields, checks them, and Done returns focus', async ({ page }) => {
  const dialog = await openReview(page)
  const edit = dialog.getByRole('button', { name: 'Edit details of Lemon Washing-Up Liquid' })
  await edit.click()
  const editor = dialog.getByRole('group', { name: 'Details of Lemon Washing-Up Liquid' })
  for (const name of ['Name', 'Brand', 'Size', 'Quantity', 'Bought', 'Days one lasts']) {
    await expect(editor.getByRole('textbox', { name })).toBeVisible()
  }
  await expect(editor.getByRole('button', { name: /Shelf/ })).toBeVisible()
  await expect(editor.getByRole('button', { name: /Group/ })).toBeVisible()

  await editor.getByRole('textbox', { name: 'Quantity' }).fill('0')
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(editor.getByText('This must be a whole number, 1 or more.')).toBeVisible()
  expect(await focusedLabel(page)).toBe('Quantity')

  await editor.getByRole('textbox', { name: 'Quantity' }).fill('4')
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(editor).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(row(dialog, 'Lemon Washing-Up Liquid')).toContainText('4 bought')
})

test('+ Other shelf opens the editor on Shelf; shelf chips move the row', async ({ page }) => {
  const dialog = await openReview(page)
  const gel = row(dialog, 'Gentle Gel Wash')
  await expect(gel.getByText("Which shelf? I'm not sure.")).toBeVisible()
  await expect(gel.getByRole('radio')).toHaveCount(2)

  await gel.getByText('Body & Bath › Body Soap').click()
  await expect(gel.getByRole('radio', { name: /Body & Bath/ })).toBeChecked()
  await expect(gel.getByRole('radio')).toHaveCount(2)

  await gel.getByRole('button', { name: 'Choose another shelf for Gentle Gel Wash' }).click()
  await expect(dialog.getByRole('group', { name: 'Details of Gentle Gel Wash' })).toBeVisible()
  await expect(
    dialog
      .getByRole('group', { name: 'Details of Gentle Gel Wash' })
      .getByRole('button', { name: /Shelf/ }),
  ).toBeFocused()
})

test('Use typical shows only after the estimate is edited, and puts it back', async ({ page }) => {
  const dialog = await openReview(page)
  const toner = row(dialog, 'Rice Water Toner')
  await expect(toner.getByText(/Typical estimate/)).toBeVisible()
  await expect(toner.getByRole('button', { name: /Use typical/ })).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Edit details of Rice Water Toner' }).click()
  const editor = dialog.getByRole('group', { name: 'Details of Rice Water Toner' })
  await editor.getByRole('textbox', { name: 'Days one lasts' }).fill('120')
  await editor.getByRole('button', { name: 'Done' }).click()
  await expect(toner.getByText('Lasts about 120 days')).toBeVisible()
  await expect(toner.getByText(/Edited by you/)).toBeVisible()

  await toner.getByRole('button', { name: 'Use typical estimate for Rice Water Toner' }).click()
  await expect(toner.getByText(/Typical estimate/)).toBeVisible()
  await expect(toner.getByRole('button', { name: /Use typical/ })).toHaveCount(0)
})

test('Mine, Gift or return and unticked are each said in words', async ({ page }) => {
  const dialog = await openReview(page)
  const add = dialog.getByRole('button', { name: /to my shelves/ })
  await expect(row(dialog, 'Lavender Bath Salts')).toContainText("Gift or return · won't be added")
  await expect(row(dialog, 'Rice Water Toner')).toContainText('Yours · will be added')
  await expect(add).toHaveText('Add 5 to my shelves')

  const toner = row(dialog, 'Rice Water Toner')
  await toner.getByText('Gift or return', { exact: true }).click()
  await expect(toner).toContainText("Gift or return · won't be added")
  await expect(add).toHaveText('Add 4 to my shelves')

  await toner.getByText('Gift or return', { exact: true }).click()
  await toner.getByRole('checkbox', { name: 'Add Rice Water Toner' }).uncheck({ force: true })
  await expect(toner).toContainText("Not ticked · won't be added")
  await expect(add).toHaveText('Add 4 to my shelves')
})

test('adding tops up a match, adds new items and says what happened', async ({ page }) => {
  const dialog = await openReview(page)
  await expect(row(dialog, 'Oat Shampoo')).toContainText('Tops up Oat Shampoo')
  await dialog.getByRole('button', { name: 'Add 5 to my shelves' }).click()
  await expect(dialog.getByRole('heading', { name: /^5 items on your shelves$/i })).toBeFocused()
  await expect(dialog.getByRole('status')).toHaveText(
    '1 marked as gift or return, so I left it off.',
  )

  const open = page.getByRole('button', { name: 'Fill my shelves' })
  await dialog.getByRole('button', { name: 'See my shelves' }).click()
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()

  const shampoo = page
    .locator('li')
    .filter({ has: page.getByRole('button', { name: 'Open Oat Shampoo to edit' }) })
  await expect(shampoo).toContainText('2 left')
  for (const name of ['Rice Water Toner', 'Gentle Gel Wash', 'Lemon Washing-Up Liquid']) {
    await expect(page.getByRole('button', { name: `Open ${name} to edit` })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Open Lavender Bath Salts to edit' })).toHaveCount(
    0,
  )
})

test('closing the dialog discards the review', async ({ page }) => {
  const dialog = await openReview(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  await openPaste(page, dialog)
  await expect(ordersBox(page, dialog)).toHaveValue('')
  await expect(dialog.getByRole('button', { name: /^Edit details of/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open Rice Water Toner to edit' })).toHaveCount(0)
})

test('Add each item opens its Add and Review screen on the phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone layout')
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await dialog.getByRole('button', { name: 'Add each item' }).click()
  const form = dialog.getByRole('region', { name: 'Add an item' })
  await expect(form).toBeVisible()
  await expect(form.getByRole('textbox', { name: 'Product link (optional)' })).toBeVisible()
  await expect(
    form.getByText(
      'Shelfie reads the link on this device first. If you turn on online lookup, only that link is sent to Shelfie. Shelfie keeps only the item details.',
    ),
  ).toBeVisible()
})

test('Read link fills invented details through the local reader', async ({ page }) => {
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  await dialog.getByRole('button', { name: 'Add each item' }).click()
  const form = dialog.getByRole('region', { name: 'Add an item' })
  const link = form.getByRole('textbox', { name: 'Product link (optional)' })
  await link.fill(
    'https://green-grove.example/products/calm-leaf-toner-200ml?utm_source=mail&gclid=tracking',
  )
  await form.getByRole('button', { name: 'Read link' }).click()
  await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Calm Leaf Toner')
  await expect(form.getByRole('textbox', { name: 'Size' })).toHaveValue('200 ml')
  await expect(form.getByText('Filled in from Green Grove')).toBeVisible()
  await expect(link).toHaveValue('https://green-grove.example/products/calm-leaf-toner-200ml')
})

test('web Fill screens have 5% side margins at 1280px', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the web layout')
  await page.setViewportSize({ width: 1280, height: 900 })
  await openSignedIn(page, WITH_METHODS)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  const steps = await dialog.getByRole('list', { name: 'Steps' }).boundingBox()
  expect(steps?.x).toBeCloseTo(64, 0)
  expect((steps?.x ?? 0) + (steps?.width ?? 0)).toBeCloseTo(1216, 0)

  await dialog.getByRole('button', { name: 'Add each item' }).click()
  const form = await dialog.getByRole('region', { name: 'Add an item' }).boundingBox()
  expect(form?.x).toBeCloseTo(64, 0)
  expect((form?.x ?? 0) + (form?.width ?? 0)).toBeCloseTo(1216, 0)
})

test('the whole flow stays on our origin, with 44px controls and no native pop-ups', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? 'http://localhost:4173').origin
  const foreign: string[] = []
  let nativeDialog = false
  page.on('request', (req) => {
    const url = req.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    // The fake Supabase project is answered in the browser (e2e/fake-supabase.ts), never reached.
    const from = new URL(url).origin
    if (from !== origin && from !== FAKE_SUPABASE_ORIGIN) foreign.push(url)
  })
  page.on('dialog', async (d) => {
    nativeDialog = true
    await d.dismiss()
  })
  const dialog = await openReview(page)
  await dialog.getByRole('button', { name: 'Edit details of Gentle Gel Wash' }).click()
  const small = await dialog
    .locator('button, input[type=text], input[type=date], textarea, label:has(input)')
    .evaluateAll((els) =>
      els
        .filter((el) => {
          const box = el.getBoundingClientRect()
          return box.width > 0 && box.height < 44
        })
        .map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)),
    )
  expect(small).toEqual([])
  await dialog.getByRole('button', { name: 'Done' }).click()
  await dialog.getByRole('button', { name: /to my shelves/ }).click()
  await expect(dialog.getByRole('status')).toBeVisible()
  expect(foreign).toEqual([])
  expect(nativeDialog).toBe(false)
})

// ---------------------------------------------------------------------------------------------
// The web layout

test.describe('the web layout', () => {
  test.skip(({ isMobile }) => isMobile, 'the web layout')

  async function openChoose(page: Page): Promise<Locator> {
    await openSignedIn(page, WITH_METHODS)
    await page.getByRole('button', { name: 'Fill my shelves' }).click()
    const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
    await expect(dialog.getByRole('group', { name: 'Ways to fill your shelves' })).toBeVisible()
    return dialog
  }

  test('the header: a 36px close button in a 44px target, and the steps across the full width', async ({
    page,
  }) => {
    expect(isWebLayout(page)).toBe(true)
    const dialog = await openChoose(page)
    const close = dialog.getByRole('button', { name: 'Close Fill my shelves' })
    const target = await close.boundingBox()
    const drawn = await close.locator('span').first().boundingBox()
    expect(target?.height).toBe(44)
    expect(drawn?.width).toBe(36)
    expect(drawn?.height).toBe(36)
    // Full width: from the logo's left edge to the close button's right edge.
    const steps = await dialog.getByRole('list', { name: 'Steps' }).boundingBox()
    const logo = await dialog.locator('svg.md\\:size-10').boundingBox()
    expect(steps?.x).toBeCloseTo(logo?.x ?? -1, 0)
    expect((steps?.x ?? 0) + (steps?.width ?? 0)).toBeCloseTo(
      (drawn?.x ?? 0) + (drawn?.width ?? 0),
      0,
    )
  })

  test('three columns from 1024px and two below; the jar is 104px', async ({ page }) => {
    const dialog = await openChoose(page)
    const columns = () =>
      dialog
        .getByRole('group', { name: 'Ways to fill your shelves' })
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    expect(await columns()).toBe(3)
    const jar = dialog.locator('svg.w-\\[104px\\]')
    expect((await jar.boundingBox())?.width).toBe(104)
    await page.setViewportSize({ width: 900, height: 900 })
    expect(await columns()).toBe(2)
  })

  test('one tap opens a method screen, Review has Back and right-aligned Edit, with no Next button', async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) await page.setViewportSize({ width: 1600, height: 900 })
    const dialog = await openChoose(page)
    await expect(dialog.getByRole('button', { name: 'Continue' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Add each item' }).click()
    await expect(dialog.getByRole('heading', { name: 'Add each item.' })).toBeFocused()
    const form = dialog.getByRole('region', { name: 'Add an item' })
    await form.getByRole('textbox', { name: 'Name' }).fill('Bamboo Toothbrush')
    await dialog.getByRole('button', { name: 'Review 1 item' }).click()
    if (!isMobile) {
      const reviewCard = await dialog.locator('section.rounded-3xl').boundingBox()
      expect(reviewCard?.width).toBeGreaterThan((page.viewportSize()?.width ?? 0) * 0.85)
    }
    await expect(dialog.getByRole('button', { name: 'Back' })).toBeVisible()
    if (!isMobile) {
      const edit = await dialog
        .getByRole('button', { name: 'Edit details of Bamboo Toothbrush' })
        .boundingBox()
      const gift = await dialog
        .getByRole('button', { name: 'Gift or return: Bamboo Toothbrush' })
        .boundingBox()
      expect(edit?.x).toBeGreaterThan(gift?.x ?? Number.POSITIVE_INFINITY)
    }
    await dialog.getByRole('button', { name: 'Back' }).click()
    await expect(dialog.getByRole('heading', { name: 'Added so Far (1)' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Review 1 item' }).click()
    await expect(dialog.getByRole('heading', { name: 'Review 1 Item' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Add 1 to my shelves' }).click()
    await expect(dialog.getByRole('heading', { name: '1 Item on Your Shelves' })).toBeFocused()
    await expect(dialog.getByRole('button', { name: /^Next:/ })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Fill more' }).click()
    await dialog.getByRole('button', { name: 'Paste or upload orders' }).click()
    await expect(
      dialog.getByRole('heading', { name: 'Paste or upload your orders.' }),
    ).toBeFocused()
  })

  test('Paste lists chosen PDFs, each with a remove button, and reads them', async ({ page }) => {
    const dialog = await openFill(page)
    await expect(
      dialog.getByText('Your text and PDFs are sent to Shelfie to be read.', { exact: false }),
    ).toBeVisible()
    const read = dialog.getByRole('button', { name: 'Read my orders' })
    await expect(read).toBeDisabled()
    await dialog.locator('input[type=file]').setInputFiles([
      {
        name: 'Invented receipt.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4'),
      },
    ])
    const list = dialog.getByRole('list', { name: 'PDFs to read' })
    await expect(list.getByText('Invented receipt.pdf')).toBeVisible()
    await expect(read).toBeEnabled()
    await list.getByRole('button', { name: 'Remove Invented receipt.pdf' }).click()
    await expect(list).toHaveCount(0)
    await expect(read).toBeDisabled()
  })

  test('the method row opens the Planned screens, where nothing can be pressed', async ({
    page,
  }) => {
    const dialog = await openFill(page)
    const nav = dialog.getByRole('navigation', { name: 'Import method' })
    await expect(nav.getByRole('button')).toHaveCount(5)
    for (const [tile, title, action] of [
      ['Email, Planned', 'Connect email.', 'Read 12 order emails'],
      ['Store, Planned', 'Connect to a store.', 'Read 8 orders'],
    ] as const) {
      await nav.getByRole('button', { name: tile }).click()
      await expect(dialog.getByRole('heading', { name: title })).toBeFocused()
      await expect(dialog.getByRole('button', { name: action })).toBeDisabled()
    }
  })

  test('each web screen fits sideways with no page scroll, in light and dark', async ({ page }) => {
    const dialog = await openFill(page)
    const nav = () => dialog.getByRole('navigation', { name: 'Import method' })
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const tile of ['Screenshot', 'Add item', 'Email, Planned', 'Store, Planned', 'Paste']) {
        await nav().getByRole('button', { name: tile }).click()
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(sideways).toBe(0)
      }
    }
  })
})

test('capture multipack review at 1280px', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 1080 })
  const dialog = await openReview(page)
  const pack = dialog.getByText(/Pack of 30 pieces/)
  await expect(pack).toBeVisible()
  await pack.scrollIntoViewIfNeeded()
  await writeFile(
    '/Users/dulshanig/.copilot/session-state/b710f3b6-70cb-47b1-9f96-8c5c66f95404/files/multipack-1280.png',
    await page.screenshot({ fullPage: true }),
  )
})

test('capture multipack review at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const dialog = await openReview(page)
  const pack = dialog.getByText(/Pack of 30 pieces/)
  await expect(pack).toBeVisible()
  await pack.scrollIntoViewIfNeeded()
  await writeFile(
    '/Users/dulshanig/.copilot/session-state/b710f3b6-70cb-47b1-9f96-8c5c66f95404/files/multipack-390.png',
    await page.screenshot({ fullPage: true }),
  )
})
