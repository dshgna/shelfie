import { expect, test, type Locator, type Page } from '@playwright/test'
import { openSignedIn, setStock } from './fake-supabase'

// The item cards on the shelves (home page design, 28 Nov 2026), on the app's invented example
// items: Gel Cleanser (2 tubes), Oat Shampoo (1 bottle, needs restocking), Kitchen Sponges (0
// left) and Beeswax Candle (a unit with no icon of its own). A card shows its jar, name, brand and
// one status chip, and opens the item editor, which is where the stock changes.

function row(page: Page, name: string): Locator {
  return page.getByRole('listitem').filter({
    has: page.getByRole('button', { name: `Open ${name} to edit` }),
  })
}

/** The label inside the card's container icon SVG, such as "Bottle, nearly empty". */
async function iconLabel(page: Page, name: string): Promise<string> {
  // The container icon is the card's first image (the status chip has its own, after it).
  const img = row(page, name).locator('img').first()
  await expect(img).toHaveJSProperty('complete', true)
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)
  const src = (await img.getAttribute('src')) ?? ''
  // Small icons are inlined as data: URLs; larger ones would be files on our own origin.
  const svg = src.startsWith('data:')
    ? decodeURIComponent(src.slice(src.indexOf(',') + 1))
    : await (await page.request.get(src)).text()
  return /aria-label=["']([^"']+)["']/.exec(svg)?.[1] ?? ''
}

test('a card opens its item, and the stock changed there shows on the card', async ({ page }) => {
  await openSignedIn(page)
  const gel = row(page, 'Gel Cleanser')
  await expect(gel).toContainText('2 left')
  await setStock(page, 'Gel Cleanser', 3)
  await expect(gel).toContainText('3 left')
  await expect(page.getByRole('button', { name: 'Open Gel Cleanser to edit' })).toBeFocused()
  // No more and fewer buttons on the cards any more.
  await expect(page.getByRole('button', { name: /^(Add|Remove) one / })).toHaveCount(0)
})

test('the stock count reaches the stats and the shopping count', async ({ page }) => {
  await openSignedIn(page)
  await expect(page.getByRole('button', { name: /3 to restock/ })).toBeVisible()
  // Oat Shampoo is low with 1 left; at 2 it is above its reorder point.
  await setStock(page, 'Oat Shampoo', 2)
  await expect(page.getByRole('button', { name: /2 to restock/ })).toBeVisible()
  const count = page
    .getByRole('tab', { name: /^Shopping list/ })
    .or(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /Shopping/ }))
  await expect(count).toContainText('2')
})

test('each card shows its container icon, the low one when it needs restocking', async ({
  page,
}) => {
  await openSignedIn(page)
  expect(await iconLabel(page, 'Gel Cleanser')).toBe('Tube, 70% left')
  expect(await iconLabel(page, 'Oat Shampoo')).toBe('Bottle, nearly empty')
  expect(await iconLabel(page, 'Kitchen Sponges')).toBe('Sponge, nearly empty')
  // "candle" has no icon of its own, so it falls back to box.svg.
  expect(await iconLabel(page, 'Beeswax Candle')).toBe('Box, 70% left')
  // The icon is decorative: the card's name and status chip say the same thing.
  await expect(row(page, 'Gel Cleanser').locator('img').first()).toHaveAttribute('alt', '')
})

test('the icon switches to the low one when stock runs low', async ({ page }) => {
  await openSignedIn(page)
  // Toothpaste: 3 tubes, reorder at 1 left.
  expect(await iconLabel(page, 'Mint Toothpaste')).toBe('Tube, 70% left')
  await setStock(page, 'Mint Toothpaste', 1)
  await expect(row(page, 'Mint Toothpaste')).toContainText('Low · 1 left')
  expect(await iconLabel(page, 'Mint Toothpaste')).toBe('Tube, nearly empty')
})

test('every card is a target at least 44px tall', async ({ page }) => {
  await openSignedIn(page)
  const cards = page.locator('[data-item-id]')
  expect(await cards.count()).toBeGreaterThan(0)
  const small = await cards.evaluateAll((els) =>
    els
      .filter((el) => {
        const box = el.getBoundingClientRect()
        return box.height < 44 || box.width < 44
      })
      .map((el) => el.textContent),
  )
  expect(small).toEqual([])
})
