import { defineConfig, devices } from '@playwright/test'
import { FAKE_ANON_KEY, FAKE_SUPABASE_ORIGIN } from './e2e/fake-supabase'

// Tests run against the production build: `npm run preview` (scripts/serve-dist.mjs) serves the
// whole dist/ folder, landing page at / and app at /app/, with the production security headers.
// baseURL is the origin, so tests open the app with page.goto('/app/') (openSignedIn signs in
// through the fake backend first).
const UNCONFIGURED_DIR = 'dist-e2e-unconfigured'
const UNCONFIGURED_URL = 'http://localhost:4174'
// The native build (vite build --mode native: relative paths, no PWA), served at /app/ so the same
// specs can open it. Only e2e/native-fit.spec.ts uses it.
const NATIVE_DIR = 'dist-e2e-native'
const NATIVE_URL = 'http://localhost:4175'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'on-first-retry' },
  webServer: [
    {
      // `--mode e2e`: the e2e build, which puts invented example items into empty shelves (unless
      // the address has ?empty) and honours ?methods= (src/ui/seed.ts, src/ui/fill/import-methods.ts).
      // Production and native builds do neither.
      command:
        'tsc --noEmit && vite build --mode e2e && node scripts/build-site.mjs && npm run preview',
      // The e2e build talks to a fake Supabase project that e2e/fake-supabase.ts answers in the
      // browser; these override any .env.local values, so no test can reach a real project.
      env: { VITE_SUPABASE_URL: FAKE_SUPABASE_ORIGIN, VITE_SUPABASE_ANON_KEY: FAKE_ANON_KEY },
      url: 'http://localhost:4173/app/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // A second app build made without the Supabase settings (empty values override any
      // .env.local), as a host without them would make it. Only e2e/unconfigured.spec.ts uses it.
      command: `vite build --outDir ${UNCONFIGURED_DIR}/app --emptyOutDir && node scripts/serve-dist.mjs`,
      env: {
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_ANON_KEY: '',
        PREVIEW_DIR: UNCONFIGURED_DIR,
        PREVIEW_PORT: '4174',
      },
      url: `${UNCONFIGURED_URL}/app/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // The native build with the fake Supabase settings, served at /app/ on port 4175.
      command: `vite build --mode native --outDir ${NATIVE_DIR}/app --emptyOutDir && node scripts/serve-dist.mjs`,
      env: {
        VITE_SUPABASE_URL: FAKE_SUPABASE_ORIGIN,
        VITE_SUPABASE_ANON_KEY: FAKE_ANON_KEY,
        PREVIEW_DIR: NATIVE_DIR,
        PREVIEW_PORT: '4175',
      },
      url: `${NATIVE_URL}/app/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    {
      name: 'native',
      use: { ...devices['Pixel 7'], baseURL: NATIVE_URL },
      testMatch: /native-fit\.spec\.ts/,
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /unconfigured\.spec\.ts/,
    },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /unconfigured\.spec\.ts/ },
    {
      name: 'unconfigured',
      use: { ...devices['Desktop Chrome'], baseURL: UNCONFIGURED_URL },
      testMatch: /unconfigured\.spec\.ts/,
    },
  ],
})
