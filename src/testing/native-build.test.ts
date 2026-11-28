// Runs the native build (`vite build --mode native`) and checks what Capacitor will serve:
// relative asset paths, and no service worker, registerSW.js or manifest. The Supabase variables
// are set empty for this build, so it never contains real project values.
//
// It builds into a temporary folder, never dist/native: that is Capacitor's webDir, and an
// unconfigured build left there was copied into the iOS app by the next `cap sync`, which then
// showed "Shelfie can't start" (28 Nov 2026).

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../..', import.meta.url))
const out = mkdtempSync(join(tmpdir(), 'shelfie-native-build-'))

let html = ''

beforeAll(() => {
  execFileSync(
    join(root, 'node_modules', '.bin', 'vite'),
    ['build', '--mode', 'native', '--outDir', out, '--emptyOutDir'],
    {
      cwd: root,
      env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
      stdio: 'pipe',
    },
  )
  html = readFileSync(join(out, 'index.html'), 'utf8')
}, 120_000)

afterAll(() => rmSync(out, { recursive: true, force: true }))

describe('the native build', () => {
  it('uses ./ for every asset in index.html', () => {
    const urls = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map(([, url]) => url ?? '')
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) expect(url, url).toMatch(/^\.\//)
    expect(html).not.toContain('/app/')
  })

  it('loads fonts and other CSS assets relative to the stylesheet', () => {
    const assets = join(out, 'assets')
    const css = readdirSync(assets).filter((name) => name.endsWith('.css'))
    expect(css.length).toBeGreaterThan(0)
    for (const file of css) {
      for (const [, url = ''] of readFileSync(join(assets, file), 'utf8').matchAll(
        /url\(([^)]*)\)/g,
      )) {
        if (url.startsWith('data:')) continue
        expect(url, url).toMatch(/^\.\//)
      }
    }
  })

  it('has no service worker, registerSW.js or manifest', () => {
    for (const file of ['sw.js', 'registerSW.js', 'manifest.webmanifest']) {
      expect(existsSync(join(out, file)), file).toBe(false)
    }
    expect(readdirSync(out).filter((name) => /^workbox-|\.webmanifest$/.test(name))).toEqual([])
    expect(html).not.toMatch(/registerSW|manifest|serviceWorker/)
  })

  it('has every file index.html points to', () => {
    for (const [, url = ''] of html.matchAll(/\s(?:src|href)="\.\/([^"]+)"/g)) {
      expect(existsSync(join(out, url)), url).toBe(true)
    }
  })
})
