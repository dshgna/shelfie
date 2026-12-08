Developer notes, moved from README.md on 21 Nov 2026.

## Getting started

Needs Node 22 or newer (`.nvmrc`).

```sh
npm ci                            # installs the versions pinned in package-lock.json
npx playwright install chromium   # browser for the end-to-end tests
npm run lint && npm run typecheck && npm test
npm run dev                       # http://localhost:5173
npm run test:e2e                  # builds, serves with production headers, runs Playwright
```

Versions are pinned in `package.json` and `package-lock.json`. Do not re-run `npm run setup`: it was for the first install only and reinstalls every package at `latest`.

### Getting the prototype

The original prototype is not in the repo. Download the latest prototype HTML from the project owner and save it as `design/prototype/prototype-live-YYYY-MM-DD.html`, using the download date (for example `design/prototype/prototype-live-2026-11-15.html`). The folder is gitignored: do not add the file to git.

## Deploying

statichost.eu builds the site from `statichost.yml` (`npm ci && npm run build`). Vite reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time and writes them into the app's bundle, so both must be set in statichost's build environment, with the production Supabase project's values (the project URL and its anon key; never a service-role key). Without them the app shows "Shelfie can't start right now" and the browser console names the missing variable. Never put either value in the repo; `.env.example` only lists the names. After changing them, deploy again: a running app keeps the values it was built with.

## Icons and splash

- Sources: `design/assets/mascot/shelfie-icon.png` and `.svg` (never edited). `resources/` holds the copies `@capacitor/assets` reads: `icon-only.png` (the 1024 icon, opaque), `icon-foreground.png` (the jar on transparent, inside the central 66%), `icon-background.png` (light `--bg`), and `splash.png` / `splash-dark.png` (2732px, the jar at 25% on `--cream` / dark `--bg`).
- `npm run assets:generate` writes the iOS and Android icons and launch screens into `ios/` and `android/` (never `public/`, which holds the web icons). On iOS it then runs `scripts/ios-launch-screen.mjs` (macOS `sips`): the tool writes the 2732px splash at every scale, over iOS's memory limit for launch screens, so the script replaces them with the middle 1024px around the jar at 341, 683 and 1024px. `LaunchScreen.storyboard` centres that image on the `SplashBackground` colour set (`--cream`, dark `--bg`); keep it in step with the splash backgrounds.
- When the icon changes, regenerate `resources/` from the new source, run `npm run assets:generate`, check `git diff` (the tool reformats `AndroidManifest.xml`; restore it if that is all), and commit the generated files.

## Small screens

- No screen scrolls sideways from 320px wide: `min-w-0` on flex and grid children, `grid-cols-1` instead of an implicit auto column, `break-words` on long text and email addresses, no fixed width over 320px, rows that wrap.
- A screen with a header or bar is a column of exactly the window's height (`h-dvh`): the header stays put and the middle region (`min-h-0 flex-1 overflow-y-auto relative`, marked `data-scroll-region`) scrolls. The entry page (Create account, Sign in) has one owner for its height: the shell is exactly `h-dvh` (`100vh` where `dvh` isn't supported) with the `safe-top` and `safe-bottom` padding inside it, and it defines `--fit-h` (the window minus both insets); every `clamp()` on the page (padding, gaps, the jar, the wordmark, the phone form's gaps) sizes from `--fit-h`, never from `dvh` alone, so the insets are never counted twice. It cannot scroll sideways or bounce (`overflow-x: clip`, `overscroll-behavior: none` on that shell only), and the page scrolls only when the content can't fit (very large text, the keyboard open).
- Dialogs are at most the window's height, scroll their body and keep their buttons in view (a footer, or `sticky bottom-0` in Fill my shelves).
- Padding for the notch and home bar comes from the `safe-top`, `safe-bottom` and `safe-x` utilities in `src/styles.css`, on each screen (not on `body`). The viewport meta has `viewport-fit=cover` and `interactive-widget=resizes-content`, so the keyboard shrinks `dvh` and the focused field scrolls into view.
- Never `overflow: hidden` on `html` or `body`. Keep 44px targets and visible focus. Sizes in rem follow the browser's text size (the root is 93.75%, never px), and inputs are at least 16px (`text-[max(1rem,16px)]`) so iOS doesn't zoom.
- `e2e/small-screens.spec.ts` checks every screen at 320x568 and 390x844 and with 200% text; `e2e/auth-fit.spec.ts` checks the entry page's fit. `e2e/native-fit.spec.ts` checks Create account and Sign in with a phone's insets (47px notch, 34px home bar, set with Chromium's `Emulation.setSafeAreaInsetsOverride`) against the web build and the native build (the `native` project, served from `dist-e2e-native`).

## Layout

```
CLAUDE.md             project memory for Claude Code: decisions, privacy rules, conventions
.claude/              Claude Code permissions (denies reading .env and key files)
.vscode/              recommended extensions and editor settings
docs/                 decision log, privacy policy draft; architecture, data model, threat model (planned)
src/                  app code (main.tsx, App.tsx, styles.css), built to dist/app and served at /app/
site/                 landing page (static HTML and CSS, one small script), copied to the root of dist/ and served at /
src/storage/          on-device database (IndexedDB through Dexie) and first-run setup; tests in src/storage/testing/
                      barcodeCache table: barcode lookups cached on the device (found 90 days, not found 7); not user data, never exported or synced (EXPORTED_TABLES)
src/lib/scanner/      the barcode scanner behind one interface: the phone's camera (@capacitor-mlkit/barcode-scanning) or a fake (tests, e2e build)
src/lib/barcode/      barcode validation, the opt-in lookup through the barcode-lookup function, the queue, category mapping, rows for Review
supabase/             edge functions (signup, barcode-lookup); no migration files yet (the encrypted-records tables and their migrations come when sync is built)
security-headers.ts   one source of truth for CSP etc. (preview server + dist/_headers): app and landing page sets
e2e/                  Playwright tests (run against the production build)
design/tokens.json    colours, fonts and fixed copy, mirrored from the design system
design/assets/        mascot, container, status and other SVG icons, and the background leaves
design/app-screens/   screens from the claude.ai design canvas (reference only; they don't open in a browser)
design/landing-page/  landing page canvas downloads (reference only, never edited)
design/prototype/     original single-file prototype, local only and gitignored, used as a porting reference
scripts/setup.sh      one-time install
scripts/build-site.mjs  after the app build: copies site/ into dist/ and writes dist/_headers
scripts/serve-dist.mjs  `npm run preview`: serves all of dist/ on :4173 with the production headers
scripts/ios-launch-screen.mjs  after `assets:generate`: iOS launch screen images small enough for iOS
ios/ android/         generated by Capacitor in the mobile phase; committed
```

Planned folders (added as each step lands): `src/domain` (step 2) including `src/domain/swaps` (greener-swap catalogue), `src/ui` (4), `src/crypto` and `src/sync` (5), `supabase/` functions including the AI proxy (6).
