import type { Locator, Page } from '@playwright/test'
import {
  FAKE_SCREENSHOT_ITEMS,
  FAKE_SUPABASE_ORIGIN,
  openSignedIn,
  type FakeCall,
  type FakeSupabaseOptions,
} from './fake-supabase'
import { isWebLayout } from './fill-helpers'
import { AI_PROVIDER, expect, isForeign, test } from './guard'
import { jpegSize, stripedPng, withExif } from './images'

// Upload screenshots end to end, on both layouts, with invented pictures (e2e/images.ts) and the
// fake ai-import function (e2e/fake-supabase.ts). guard.ts fails every test here on a request to
// any other origin, and always on one to the AI provider: the app only ever talks to Shelfie's own
// function. Upload screenshots is on in every build, so no ?methods switch is needed.

test.use({ allowedOrigins: [FAKE_SUPABASE_ORIGIN] })

const sent = (calls: FakeCall[]) => calls.filter((call) => call.path === '/functions/v1/ai-import')

async function openScreenshots(
  page: Page,
  options: FakeSupabaseOptions = {},
): Promise<{ dialog: Locator; calls: FakeCall[] }> {
  const calls = await openSignedIn(page, '/app/', options)
  await page.getByRole('button', { name: 'Fill my shelves' }).click()
  const dialog = page.getByRole('dialog', { name: 'Fill my shelves' })
  if (isWebLayout(page)) {
    await dialog.getByRole('checkbox', { name: 'Upload screenshots' }).check({ force: true })
    await dialog.getByRole('button', { name: 'Continue' }).click()
  } else {
    await dialog.getByRole('button', { name: 'Upload screenshots', exact: true }).click()
  }
  await expect(
    dialog.getByRole('heading', { name: 'Upload screenshots of your orders.' }),
  ).toBeFocused()
  return { dialog, calls }
}

const png = (name: string, width = 900, height = 1600) => ({
  name,
  mimeType: 'image/png',
  buffer: stripedPng(width, height),
})

test('the guard fails any request to the AI provider, whatever a test allows', () => {
  for (const host of ['api.anthropic.com', 'anthropic.com', 'claude.ai', 'api.claude.com']) {
    expect(AI_PROVIDER.test(host)).toBe(true)
    expect(
      isForeign(`https://${host}/v1/messages`, 'http://localhost:4173', [`https://${host}`]),
    ).toBe(true)
  }
  expect(
    isForeign(`${FAKE_SUPABASE_ORIGIN}/functions/v1/ai-import`, 'http://localhost:4173', [
      FAKE_SUPABASE_ORIGIN,
    ]),
  ).toBe(false)
})

test('reads each screenshot with one request, sending only a scaled-down JPEG, then reviews', async ({
  page,
}) => {
  const { dialog, calls } = await openScreenshots(page)
  const read = dialog.getByRole('button', { name: /^Read/ })
  await expect(read).toBeDisabled()

  await dialog
    .locator('input[type=file]')
    .setInputFiles([png('Invented order 1.png', 2400, 4000), png('Invented order 2.png')])
  await expect(dialog.getByText('2 screenshots', { exact: true })).toBeVisible()
  // Nothing is sent before Read.
  expect(sent(calls)).toEqual([])

  await dialog.getByRole('button', { name: 'Read 2 screenshots' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 4 Items' })).toBeVisible()

  const bodies = sent(calls).map((call) => call.body)
  expect(bodies).toHaveLength(2)
  for (const body of bodies) {
    // Only the picture and its type: no file name, account or anything else.
    expect(Object.keys(body ?? {}).sort()).toEqual(['image', 'mediaType'])
    expect(body?.mediaType).toBe('image/jpeg')
    const jpeg = Buffer.from(String(body?.image), 'base64')
    expect(jpeg.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))
    expect(JSON.stringify(body)).not.toContain('Invented order')
  }
  // The 2400 x 4000 picture went out 1200 x 2000; the small one at its own size.
  expect(jpegSize(Buffer.from(String(bodies[0]?.image), 'base64'))).toEqual({
    width: 1200,
    height: 2000,
  })
  expect(jpegSize(Buffer.from(String(bodies[1]?.image), 'base64'))).toEqual({
    width: 900,
    height: 1600,
  })
  await dialog.getByRole('tab', { name: /^All/ }).click()
  for (const item of FAKE_SCREENSHOT_ITEMS) {
    await expect(dialog.getByText(item.name.replace(/^Invented /, 'Invented '))).toHaveCount(2)
  }
})

test('a picture with location data in it goes out without it', async ({ page }) => {
  const { dialog, calls } = await openScreenshots(page)
  // A real JPEG from the browser, with an invented location added as Exif.
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 900
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = 'white'
      context.fillRect(0, 0, 600, 900)
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    )
    return [...new Uint8Array(await (blob ?? new Blob()).arrayBuffer())]
  })
  const original = withExif(Buffer.from(bytes))
  expect(original.includes(Buffer.from('GPSLatitude'))).toBe(true)
  await dialog
    .locator('input[type=file]')
    .setInputFiles([{ name: 'Invented photo.jpg', mimeType: 'image/jpeg', buffer: original }])
  await dialog.getByRole('button', { name: 'Read 1 screenshot' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 2 Items' })).toBeVisible()
  const image = Buffer.from(String(sent(calls)[0]?.body?.image), 'base64')
  expect(image.includes(Buffer.from('Exif'))).toBe(false)
  expect(image.includes(Buffer.from('GPSLatitude'))).toBe(false)
})

test('a failed read is calm and keeps the pictures; Read again finishes', async ({ page }) => {
  const { dialog, calls } = await openScreenshots(page, {
    aiImport: (call) =>
      call === 1 ? { status: 502, body: { status: 'error', reason: 'upstream' } } : undefined,
  })
  await dialog
    .locator('input[type=file]')
    .setInputFiles([png('Invented order 1.png'), png('Invented order 2.png')])
  await dialog.getByRole('button', { name: 'Read 2 screenshots' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Your screenshots are still here.')
  await expect(dialog.getByRole('button', { name: /^Remove screenshot/ })).toHaveCount(2)

  await dialog.getByRole('button', { name: 'Read 2 screenshots' }).click()
  await expect(dialog.getByRole('heading', { name: 'Review 4 Items' })).toBeVisible()
  // The first picture was read once; only the second was sent again.
  expect(sent(calls)).toHaveLength(3)
})

test('leaves out a file that is not a PNG or JPG, whatever its name says', async ({ page }) => {
  const { dialog, calls } = await openScreenshots(page)
  await dialog
    .locator('input[type=file]')
    .setInputFiles([
      { name: 'not-really.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-1.4 invented') },
      png('Invented order.png'),
    ])
  await expect(
    dialog.getByText("1 file wasn't a PNG or JPG screenshot, so I left it out."),
  ).toBeVisible()
  await expect(dialog.getByText('1 screenshot', { exact: true })).toBeVisible()
  expect(sent(calls)).toEqual([])
})

test('on the phone, Read stays in view with several screenshots', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the phone layout')
  const { dialog } = await openScreenshots(page)
  await expect(dialog.getByRole('button', { name: /Upload from Photos/ })).toBeVisible()
  await dialog
    .locator('input[type=file]')
    .setInputFiles([1, 2, 3, 4, 5, 6].map((n) => png(`Invented order ${n}.png`)))
  // Each picture is scaled and re-saved on the device first, one after another, with progress.
  await expect(dialog.getByText(/^Getting screenshot \d of 6 ready…$/)).toBeVisible()
  await expect(dialog.getByText('6 screenshots', { exact: true })).toBeVisible({ timeout: 20_000 })
  const read = dialog.getByRole('button', { name: 'Read 6 screenshots' })
  await expect(read).toBeInViewport({ ratio: 1 })
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sideways).toBe(0)
  await read.click()
  await expect(dialog.getByRole('heading', { name: 'Review 12 items' })).toBeVisible()
})
