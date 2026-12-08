import { expect, type Locator, type Page } from '@playwright/test'

// Fill my shelves has two layouts (src/ui/fill/web-layout.ts): from 768px wide, methods are
// ticked on Choose a method and Continue opens their screens (8 Dec 2026); below that, one tap on
// a card opens a method. These helpers take the same steps on either.

/** The web layout: 768px and wider. */
export function isWebLayout(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 768
}

/** From Choose a method to the paste box: ticks Paste and continues (web), or taps it (phone). */
export async function openPaste(page: Page, dialog: Locator): Promise<void> {
  if (isWebLayout(page)) {
    await dialog.getByRole('checkbox', { name: 'Paste or upload orders' }).check({ force: true })
    await dialog.getByRole('button', { name: 'Continue' }).click()
  } else {
    await dialog.getByRole('button', { name: 'Paste or upload orders' }).click()
  }
  await expect(ordersBox(page, dialog)).toBeVisible()
}

/** The text box for pasted orders (its label is hidden on the web). */
export function ordersBox(page: Page, dialog: Locator): Locator {
  return dialog.getByRole('textbox', {
    name: isWebLayout(page) ? 'Paste or upload your orders' : 'Order text',
  })
}

/**
 * Adds one item from Choose a method: on the phone through the item editor, on the web through
 * the Add each item screen, Review and Done. Ends on the shelves with the dialogs closed.
 */
export async function addOneItem(
  page: Page,
  dialog: Locator,
  { name, count, shelf }: { name: string; count: number; shelf: 'Dental' },
): Promise<void> {
  if (isWebLayout(page)) {
    await dialog.getByRole('checkbox', { name: 'Add each item' }).check({ force: true })
    await dialog.getByRole('button', { name: 'Continue' }).click()
    const form = dialog.getByRole('region', { name: 'Add an item' })
    await form.getByRole('textbox', { name: 'What is it?' }).fill(name)
    for (let n = 1; n < count; n++) await form.getByRole('button', { name: /^One more/ }).click()
    await expect(form.getByRole('radio', { name: new RegExp(`^${shelf} ›`) })).toBeChecked()
    await form.getByRole('button', { name: 'Add item' }).click()
    await dialog.getByRole('button', { name: 'Review 1 item' }).click()
    await dialog.getByRole('button', { name: 'Add 1 to my shelves' }).click()
    await dialog.getByRole('button', { name: 'See my shelves' }).click()
  } else {
    await dialog.getByRole('button', { name: 'Add each item' }).click()
    const editor = page.getByRole('dialog', { name: 'Add Item' })
    await editor.getByRole('textbox', { name: 'Name' }).fill(name)
    await editor.getByRole('textbox', { name: 'Count' }).fill(String(count))
    await editor.getByRole('button', { name: /Shelf/ }).click()
    await page.getByRole('option', { name: shelf }).click()
    await editor.getByRole('button', { name: 'Save item' }).click()
  }
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
