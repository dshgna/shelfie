import { expect, type BrowserContext, type Page, type Route } from '@playwright/test'

// A fake Supabase Auth backend for e2e. The e2e build points the app at FAKE_SUPABASE_ORIGIN
// (playwright.config.ts sets VITE_SUPABASE_URL for the build), and every request to it is
// answered here or aborted: no test ever reaches a real Supabase project. Invented data only.

export const FAKE_SUPABASE_ORIGIN = 'https://e2e-fake.supabase.co'
export const FAKE_ANON_KEY = 'e2e-invented-anon-key'

export const TEST_EMAIL = 'person@example.test'
export const TEST_PASSWORD = 'Invented-Pass#2345'
/** The barcode-lookup function's invented answers (any other barcode is not found). */
export const FAKE_PRODUCTS: Record<string, unknown> = {
  '4006381333931': {
    status: 'found',
    source: 'beauty',
    name: 'Invented Gel Cleanser',
    brand: 'Meadowbrook',
    quantity: '150 ml',
    categories: ['en:facial-cleansers'],
  },
  '036000291452': {
    status: 'found',
    source: 'product',
    name: 'Invented Washing-Up Liquid',
    brand: 'Brightwell',
    quantity: '500 ml',
    categories: ['en:dishwashing-liquids'],
  },
}

/** The password the fake treats as wrong, for any address. */
export const WRONG_PASSWORD = 'not-the-right-one'

const USER_ID = '0b7e3c1a-1111-4aaa-8bbb-00000000e2e1'

/**
 * Each invented address gets its own account id (and so its own local database, shelfie-<id>):
 * TEST_EMAIL keeps the original id, any other address gets one derived from it.
 */
export function userIdFor(email: string): string {
  if (email === TEST_EMAIL) return USER_ID
  let hash = 0
  for (const char of email) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return `0b7e3c1a-2222-4aaa-8bbb-${hash.toString(16).padStart(12, '0').slice(-12)}`
}

export interface FakeSupabaseOptions {
  /** Sign-up answers without a session, as when Supabase asks for email confirmation. */
  confirmEmail?: boolean
  /**
   * The ai-import function's answer to its nth call (from 0): by default every screenshot reads
   * as FAKE_SCREENSHOT_ITEMS. Return `{ status, body }` to answer otherwise (an error, say).
   */
  aiImport?: (call: number) => { status: number; body: unknown } | undefined
}

/** The ai-import function's invented answer for any screenshot. */
export const FAKE_SCREENSHOT_ITEMS = [
  { name: 'Invented Bamboo Toothbrush', brand: 'Pinecrest', size: '', count: 2 },
  { name: 'Invented Lemon Washing-Up Liquid', brand: 'Brightwell', size: '500 ml', count: 1 },
]

export interface FakeCall {
  method: string
  path: string
  search: string
  body: Record<string, unknown> | null
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  // supabase-js reads the error code from `code` only when it can see this header.
  'access-control-expose-headers': 'x-supabase-api-version',
  'x-supabase-api-version': '2024-01-01',
}

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function user(email: string) {
  return {
    id: userIdFor(email),
    aud: 'authenticated',
    role: 'authenticated',
    email,
    email_confirmed_at: '2026-11-26T09:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: '2026-11-26T09:00:00Z',
    updated_at: '2026-11-26T09:00:00Z',
  }
}

function session(email: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600
  const token = [
    base64url({ alg: 'HS256', typ: 'JWT' }),
    base64url({
      sub: userIdFor(email),
      email,
      aud: 'authenticated',
      role: 'authenticated',
      exp: expiresAt,
    }),
    'invented-signature',
  ].join('.')
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: 'invented-refresh-token',
    user: user(email),
  }
}

/** The hash Supabase puts on the reset link's address, for a recovery session. */
export function recoveryHash(email = TEST_EMAIL): string {
  const s = session(email)
  return new URLSearchParams({
    access_token: s.access_token,
    expires_in: String(s.expires_in),
    expires_at: String(s.expires_at),
    refresh_token: s.refresh_token,
    token_type: 'bearer',
    type: 'recovery',
  }).toString()
}

async function json(route: Route, status: number, body: unknown) {
  await route.fulfill({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

/** Answers every request to the fake project. Returns the calls it saw (never sent anywhere). */
export async function fakeSupabase(
  context: BrowserContext,
  options: FakeSupabaseOptions = {},
): Promise<FakeCall[]> {
  const calls: FakeCall[] = []
  let aiImportCalls = 0
  await context.route(`${FAKE_SUPABASE_ORIGIN}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS })
      return
    }
    const body = (request.postDataJSON() as Record<string, unknown> | null) ?? null
    calls.push({ method, path: url.pathname, search: url.search, body })
    const email = typeof body?.email === 'string' ? body.email : TEST_EMAIL

    switch (`${method} ${url.pathname}`) {
      case 'POST /auth/v1/signup':
        return json(route, 200, options.confirmEmail ? user(email) : session(email))
      case 'POST /auth/v1/token':
        if (body?.password === WRONG_PASSWORD) {
          return json(route, 400, {
            code: 'invalid_credentials',
            message: 'Invalid login credentials',
          })
        }
        return json(route, 200, session(email))
      case 'POST /auth/v1/recover':
      case 'POST /auth/v1/resend':
        return json(route, 200, {})
      case 'GET /auth/v1/user':
      case 'PUT /auth/v1/user':
        return json(route, 200, user(email))
      case 'POST /auth/v1/logout':
        return route.fulfill({ status: 204, headers: CORS })
      case 'POST /functions/v1/barcode-lookup': {
        // The barcode-lookup edge function, faked: invented products for two barcodes.
        const code = typeof body?.code === 'string' ? body.code : ''
        const product = FAKE_PRODUCTS[code]
        return json(route, 200, product ?? { status: 'not_found' })
      }
      case 'POST /functions/v1/ai-import': {
        // The ai-import edge function, faked: every screenshot reads as the same invented items.
        const answer = options.aiImport?.(aiImportCalls++)
        if (answer) return json(route, answer.status, answer.body)
        return json(route, 200, { status: 'ok', items: FAKE_SCREENSHOT_ITEMS })
      }
      default:
        return route.abort()
    }
  })
  return calls
}

/**
 * Opens the app and signs in through the sign-in screen, with the fake backend. The e2e build puts
 * invented example items into the account's empty shelves (src/ui/seed.ts), so it opens on the
 * shelves. `path` can add the e2e build's switches, such as `/app/?methods=paste,add`.
 */
export async function openSignedIn(
  page: Page,
  path = '/app/',
  options: FakeSupabaseOptions = {},
): Promise<FakeCall[]> {
  const calls = await fakeSupabase(page.context(), options)
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const tab = page.getByRole('tab', { name: 'Sign in' })
  if (await tab.isVisible().catch(() => false)) await tab.click()
  else await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Email').fill(TEST_EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(shelvesShown(page)).toBeVisible()
  return calls
}

// Helpers for the home page (design 28 Nov 2026), which differs by width: the phone has a bottom
// bar (Shelves, Shopping, Fill shelves, More) and a search button; md and up have page tabs
// (Shelves, Shopping list), a search field and the account button. Hidden controls are not in
// the accessibility tree, so each helper finds the one that is showing.

/** The signed-in home page: there once the shelves have loaded, including the empty welcome. */
export function shelvesShown(page: Page) {
  return page.locator('[data-scroll-region] main')
}

/** Shows the shelves or the shopping list, through the bottom bar (phone) or the page tabs. */
export async function showPage(page: Page, which: 'shelves' | 'shopping') {
  const nav = page.getByRole('navigation', { name: 'Main' })
  if (await nav.isVisible()) {
    await (
      which === 'shelves'
        ? nav.getByRole('button', { name: 'Shelves', exact: true })
        : nav.getByRole('button', { name: /Shopping/ })
    ).click()
  } else {
    await page
      .getByRole('tab', { name: which === 'shelves' ? /^Shelves$/ : /^Shopping list/ })
      .click()
  }
}

/** The button that opens the account menu: "Account menu" (md and up) or "More" (phone). */
export function accountMenuButton(page: Page) {
  return page
    .getByRole('button', { name: 'Account menu' })
    .or(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'More' }))
}

/** Types into search, opening it first on the phone. */
export async function search(page: Page, text: string) {
  const box = page.getByRole('searchbox')
  if (!(await box.isVisible())) await page.getByRole('button', { name: 'Search' }).click()
  await box.fill(text)
}

/** Sets an item's stock in the item editor (the only place it changes since 28 Nov 2026). */
export async function setStock(page: Page, name: string, count: number) {
  await page.getByRole('button', { name: `Open ${name} to edit` }).click()
  const editor = page.getByRole('dialog', { name: 'Edit Item' })
  await editor.getByRole('textbox', { name: 'In stock' }).fill(String(count))
  await editor.getByRole('button', { name: 'Save item' }).click()
  await expect(editor).toBeHidden()
}
