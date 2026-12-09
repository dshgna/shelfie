# Supabase

Created with `supabase init`. It holds edge functions only for now: no migration files exist yet. The waitlist table and function were created by hand (see `signup` below).

Planned contents:

- The encrypted-records tables (ciphertext, nonce, `updated_at`, deletion marker, with row-level security so each user can only reach their own rows) and their migrations, added when sync is built.

Use two projects, one for development and one for production, each with its own keys.

## Functions

### `signup` (landing page waitlist)

`functions/signup/`: the landing page's two sign-up forms (`form=hero` and `form=end`) post `email`, `website` (a honeypot) and `form` here; it calls `public.signup_add` with the service role. The result always shows on the landing page itself, under the form that was used:

- With JavaScript (`site/site-assets/signup.js`, `Accept: application/json`): JSON `{"result": "ok" | "invalid" | "rate_limited" | "error"}` with status 200, 400, 429 or 500, and `Access-Control-Allow-Origin: <SITE_URL>`.
- Without JavaScript (a plain form post): `303` to `<SITE_URL>/#signup-<form>-<result>` (for example `#signup-hero-ok`, `#signup-end-rate-limited`), where the page shows the matching message.

A missing or invalid `SITE_URL` is a bare `500`. The logic is in `logic.ts`, tested by Vitest (`logic.test.ts`); `index.ts` is the Deno entry point. JWT verification is off for this function only (`config.toml`). The table `marketing.signup_emails` and `public.signup_add` were created by hand by the owner; there is no migration file for them. The landing page's CSP allows this project's origin (`SITE_SIGNUP_ORIGIN` in `security-headers.ts`) for `form-action` and `connect-src`.

Deploy (dev project first, then production):

```sh
supabase link --project-ref <project-ref>
supabase secrets set SITE_URL=<exact https origin of the landing page, e.g. https://example.com, no trailing slash>
supabase functions deploy signup --no-verify-jwt
```

Test a plain form post (expect `HTTP/2 303` and `location: <SITE_URL>/#signup-hero-ok`):

```sh
curl -i -X POST "https://<project-ref>.supabase.co/functions/v1/signup" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "email=<your test address>" \
  --data-urlencode "website=" \
  --data-urlencode "form=hero"
```

Test the script's request (expect `HTTP/2 200` and `{"result":"ok"}`):

```sh
curl -i -X POST "https://<project-ref>.supabase.co/functions/v1/signup" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -H "Accept: application/json" \
  --data-urlencode "email=<your test address>" \
  --data-urlencode "website=" \
  --data-urlencode "form=end"
```

### `ai-import` (reading screenshots)

`functions/ai-import/`: Upload screenshots in Fill my shelves (web and phone app) posts one picture per request here, only when the person presses Read: `{"image": "<base64 JPEG>", "mediaType": "image/jpeg"}`, nothing else. The app has already checked the file type, scaled the picture to at most 2000 px on its long edge and re-saved it as JPEG, which drops location and other metadata. The function checks the request (exactly those two keys, a base64 JPEG of at most about 2.2 MB), asks the AI provider to read the products with one call to a strict `report_items` tool (name, brand, size, count; no shelves, prices or personal details), checks and length-limits the reply (at most 40 items, name 80, brand 60, size 30 characters, count 1 to 99) and answers `{"status": "ok", "items": [...]}` or `{"status": "error", "reason": "rate_limited" | "bad_request" | "unreadable" | "upstream" | "unavailable", "retryAfterSeconds"?}`. The app picks shelves on the device (`suggestShelves`).

- JWT verification is on (`config.toml`): only signed-in Shelfie users can call it. CORS allows only the origins in the `APP_ORIGINS` secret.
- Tool choice: current models refuse a forced `tool_choice` (`any` or `tool`) with a 400, so the request uses `auto` with at most one tool call, a strict schema and instructions that name the tool. A reply without the call is asked for once more, then answered as `unreadable`; so are refusals and replies cut off at `max_tokens`.
- Privacy: the provider receives only the picture and fixed instructions; nothing from the caller (token, IP, headers, file name) is forwarded. It never logs the picture, the reply, the user, the IP, headers or bodies (at most `ai-import: provider failed (<status>)`, `ai-import: no report (<stop reason>)` or `ai-import: not configured`; the SDK's own logging is off), and stores nothing: no table, no storage.
- Limits, best effort per function instance: 6 screenshots a minute and 100 a day per user (keyed on a hash of the token, in memory only), 60 a minute for everyone. Supabase may run several instances, each with its own counters, so these are not a spend cap: set a monthly spend limit for the API key with the provider as well.
- The provider SDK is pinned in `functions/ai-import/deno.json` (and, for the tests, as a dev dependency in `package.json`; keep the two versions the same). ESLint lets only this folder import it.
- The logic is in `logic.ts`, tested by Vitest (`logic.test.ts`); `index.ts` is the Deno entry point.

Secrets: `ANTHROPIC_API_KEY` (the provider key, never in this repo or a `VITE_` variable), `AI_IMPORT_MODEL` (the model id; the function answers `unavailable` without it) and `APP_ORIGINS` (shared with `barcode-lookup`).

Deploy (the owner runs these; select the project first with `supabase link`):

```sh
supabase link --project-ref <project-ref>
supabase secrets set ANTHROPIC_API_KEY=<key> AI_IMPORT_MODEL=<model id>
supabase secrets set APP_ORIGINS="https://homeshelfie.com,capacitor://localhost,https://localhost,http://localhost:5173"
supabase functions deploy ai-import
```

### `barcode-lookup` (product names for scanned barcodes)

`functions/barcode-lookup/`: the phone app's Scan screen posts `{"code": "<digits>"}` here, only when the person has turned on "Look up barcodes online" (CLAUDE.md rule 7). It checks the barcode (digits, length 8, 12, 13 or 14, check digit), asks Open Food Facts' universal product endpoint (`GET https://world.openfoodfacts.org/api/v3/product/<code>?product_type=all&fields=...`, which covers Open Food Facts, Open Beauty Facts, Open Pet Food Facts and Open Products Facts, following at most two redirects to those four hosts), and answers `{"status": "found", "source", "name", "brand"?, "quantity"?, "categories"}`, `{"status": "not_found"}` or `{"status": "error", "reason": "rate_limited" | "upstream" | "bad_request", "retryAfterSeconds"?}`.

- JWT verification is on (`config.toml`): only signed-in Shelfie users can call it. CORS allows only the origins in the `APP_ORIGINS` secret.
- Privacy: the request to Open Food Facts carries only the barcode number and two headers (`User-Agent: Shelfie/1.0 (hello@homeshelfie.com)`, `Accept: application/json`); nothing from the caller is forwarded. It never logs the barcode, the user, the IP, headers or bodies (at most `barcode-lookup: upstream failed (<status>)`), and stores nothing: no table, no storage. Open Food Facts needs no key, so `APP_ORIGINS` is its only secret.
- Limits, best effort per function instance: an in-memory cache (found 24 hours, not found 1 hour, 500 entries), at most 10 upstream reads a minute (redirect hops count) and 20 requests a minute per user. Open Food Facts allows 15 product reads a minute per address, shared by everyone using this function; a shared limit will be needed at scale.
- The logic is in `logic.ts`, tested by Vitest (`logic.test.ts`); `index.ts` is the Deno entry point.

Deploy (the owner runs these; select the production project first with `supabase link`):

```sh
supabase link --project-ref <project-ref>
supabase secrets set APP_ORIGINS="https://homeshelfie.com,capacitor://localhost,https://localhost,http://localhost:5173"
supabase functions deploy barcode-lookup
```
