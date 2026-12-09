import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { VitePWA } from 'vite-plugin-pwa'
import { APP_BASE } from './security-headers'

/** package.json's version, as __APP_VERSION__ in app code (the error screen's details). */
const APP_VERSION = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string
  }
).version

/** `vite build --mode native` (npm run build:native): the Capacitor app's web assets. */
export const NATIVE_MODE = 'native'
export const NATIVE_OUT_DIR = 'dist/native'

// The big libraries each get their own file, so a release that changes only the app's own code
// leaves them cached (the total size is the same). Earlier groups win when a module matches two.
const codeSplitting = {
  groups: [
    { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
    {
      name: 'react-aria',
      test: /[\\/]node_modules[\\/](react-aria|react-aria-components|react-stately|@react-aria|@react-stately|@react-types|@internationalized|@swc)[\\/]/,
    },
    // Not named "supabase": e2e/auth.spec.ts fails if any cached URL contains that word.
    { name: 'server-client', test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
    { name: 'dexie', test: /[\\/]node_modules[\\/]dexie[\\/]/ },
  ],
}

// Two builds from the same code:
// - web (default): one statichost.eu site for now, the landing page at / (site/, copied by
//   scripts/build-site.mjs) and the app at /app/. The app builds into dist/app, so emptying the
//   output folder only ever clears dist/app; scripts/build-site.mjs then fills the rest of dist/
//   and writes dist/_headers. The PWA (manifest and service worker) is scoped to /app/.
// - native (Capacitor, capacitor.config.ts webDir): Capacitor serves the folder from the root of
//   its own origin, so asset paths are relative ('./'), and there is no PWA: no manifest, no
//   service worker, no registerSW.js (the app is installed from the store, and a service worker
//   has nothing to do inside it). Written to dist/native, which build-site.mjs never publishes.
export default defineConfig(({ mode }) => {
  const native = mode === NATIVE_MODE
  return {
    base: native ? './' : APP_BASE,
    define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
    build: {
      ...(native
        ? { outDir: NATIVE_OUT_DIR, emptyOutDir: true }
        : { outDir: 'dist/app', emptyOutDir: true }),
      rolldownOptions: { output: { codeSplitting } },
    },
    plugins: [
      react(),
      tailwindcss(),
      !native &&
        VitePWA({
          registerType: 'autoUpdate',
          // The service worker lives at /app/sw.js and is registered with scope /app/, so it can never
          // control or cache the landing page or anything else outside /app/.
          base: APP_BASE,
          scope: APP_BASE,
          includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
          manifest: {
            name: 'Shelfie',
            short_name: 'Shelfie',
            description: 'A private home inventory. Your shelves stay on your device.',
            lang: 'en',
            start_url: APP_BASE,
            scope: APP_BASE,
            display: 'standalone',
            background_color: '#eef4f1',
            theme_color: '#0e6f6b',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              {
                src: 'icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            // Only the app's own build files are precached. There is no runtimeCaching, so nothing
            // from another origin (Supabase auth or data on *.supabase.co) is ever cached; keep it
            // that way (e2e/auth.spec.ts checks the caches after signing in).
            globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
            navigateFallback: `${APP_BASE}index.html`,
            navigateFallbackAllowlist: [/^\/app\//],
          },
        }),
    ],
    test: {
      // Unit tests run in Node. Component tests (*.test.tsx, src/ui only) opt into jsdom with a
      // `// @vitest-environment jsdom` line at the top of the file.
      environment: 'node',
      include: ['src/**/*.test.ts', 'src/ui/**/*.test.tsx', 'supabase/functions/**/*.test.ts'],
      // The longest component tests walk whole flows with userEvent (about 0.6 s on an idle
      // machine); under a fully loaded run they can pass the 5 s default, so allow 15 s.
      testTimeout: 15_000,
    },
  }
})
