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

### `ai-import` (reading screenshots or visible product-page text)

`functions/ai-import/`: Upload screenshots posts one JPEG per request here after the person presses Read; alternatively, after separately pressing "Ask Shelfie to read this page", the app posts at most 20 KB of visible page text. A provider-neutral reader interface returns Shelfie's raw rows and token usage. The shared `prompt_v1.ts` contains the instructions, field list and JSON Schema; provider-specific request and reply handling lives in adapters under `providers/`. Page text is treated as untrusted data and the provider gets no URL, account, token, IP or other item. The function validates and length-limits every returned field and keeps no page text or reply.

- JWT verification is on (`config.toml`): only signed-in Shelfie users can call it. CORS allows only the origins in the `APP_ORIGINS` secret.
- The provider is selected by `AI_IMPORT_PROVIDER` (`anthropic` or `openai-compatible`) and its model by `AI_IMPORT_MODEL`. There is no fallback chain: a missing or invalid provider configuration makes the function unavailable. Both adapters use the shared strict JSON Schema, retry one unreadable screenshot reply once, and map provider errors to the same internal reasons (`rate_limited`, `unreadable`, `upstream`, `too_large`).
- Privacy: the provider receives only the chosen JPEG or visible page text and fixed instructions; nothing identifying from the caller is forwarded. It never logs content, the user, the IP, headers or bodies (at most fixed failure/status lines), and stores nothing: no table, no storage.
- Limits, best effort per function instance: 6 screenshots a minute and 100 a day per user (keyed on a hash of the token, in memory only), 60 a minute for everyone. Supabase may run several instances, each with its own counters, so these are not a spend cap: set a monthly spend limit for the API key with the provider as well.
- The logic is in `logic.ts`, tested by Vitest (`logic.test.ts`); `index.ts` is the Deno entry point.

Set the secrets for exactly the selected adapter; keys and endpoints must never be put in the app or a `VITE_` variable:

| `AI_IMPORT_PROVIDER` | Required secrets                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `anthropic`          | `AI_IMPORT_MODEL`, `ANTHROPIC_API_KEY`                                                                                         |
| `openai-compatible`  | `AI_IMPORT_MODEL`, `OPENAI_COMPATIBLE_BASE_URL` (HTTPS API base URL, such as one ending in `/v1`), `OPENAI_COMPATIBLE_API_KEY` |

`APP_ORIGINS` is shared with `barcode-lookup`. For a manual comparison, send either invented text sample in `functions/ai-import/testing/provider-samples.ts` to the function with a signed-in user's JWT, switch the provider secrets, redeploy, and compare the returned `items` with that sample's `expectedRows`. For example:

```sh
curl -sS -X POST "https://<project-ref>.supabase.co/functions/v1/ai-import" \
  -H "apikey: <anon key>" \
  -H "Authorization: Bearer <signed-in user's JWT>" \
  -H "Content-Type: application/json" \
  --data '{"text":"Product: Meadow Soap by Green Field. Size: 250 ml. A single bar for daily use."}'
```

The saved-reply adapter contract tests do not require provider credentials.

Deploy or switch adapters (the owner runs these; select the project first with `supabase link`):

```sh
supabase link --project-ref <project-ref>
supabase secrets set AI_IMPORT_PROVIDER=anthropic AI_IMPORT_MODEL=<model id> ANTHROPIC_API_KEY=<key>
supabase secrets set APP_ORIGINS="https://homeshelfie.com,capacitor://localhost,https://localhost,http://localhost:5173"
supabase functions deploy ai-import
```

For the OpenAI-compatible adapter, set its selection, model, HTTPS endpoint and key instead, then redeploy the same function:

```sh
supabase secrets set AI_IMPORT_PROVIDER=openai-compatible AI_IMPORT_MODEL=<model id>
supabase secrets set OPENAI_COMPATIBLE_BASE_URL=<https base URL> OPENAI_COMPATIBLE_API_KEY=<key>
supabase functions deploy ai-import
```

Changing the secrets and redeploying is sufficient; no app release is needed. When switching, set the new provider's required secrets before deploying. Unused provider secrets can be removed with `supabase secrets unset <secret-name>`.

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

### `read-link` (public product-page reading)

`functions/read-link/` accepts exactly `{"url":"<cleaned HTTPS URL>"}` from the signed-in app after
the user opts in and presses Read link. It checks public DNS addresses before every request and
redirect, follows at most three redirects manually, sends no cookies or caller headers, and caps
the complete HTML response at 1 MB and six seconds. It reads JSON-LD Product first, then Open
Graph, then hands a valid barcode to the existing `barcode-lookup` logic. If those sources do not
give a name, it returns only bounded visible text to the app for the separate AI action. It stores
nothing and logs no URL or page content.

- JWT verification is on; CORS uses the existing `APP_ORIGINS` secret.
- The app removes known tracking parameters before it sends the URL. The function refuses
  non-HTTPS, internal/private or unresolved hosts, including redirect targets.
- The edge runtime's standard `fetch` resolves the hostname after validation; DNS is checked again
  for every hop, but the runtime does not expose a pinned-IP fetch transport here, so DNS rebinding
  cannot be ruled out completely.
- `logic.ts` is tested with invented links and pages; `index.ts` supplies Deno DNS and the existing
  barcode lookup. The HTML parser is pinned in `functions/read-link/deno.json`.

Deploy (the owner runs these; select the production project first with `supabase link`):

```sh
supabase link --project-ref <project-ref>
supabase secrets set APP_ORIGINS="https://homeshelfie.com,capacitor://localhost,https://localhost,http://localhost:5173"
supabase functions deploy read-link
supabase functions deploy ai-import
```
