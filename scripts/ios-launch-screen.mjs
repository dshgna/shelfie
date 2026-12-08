// iOS launch screen images, run after `capacitor-assets generate` (npm run assets:generate).
//
// The tool writes the 2732px splash at every scale (1x, 2x and 3x), about 30 MB each once decoded,
// which is over iOS's memory limit for launch screens (Xcode warns that it "exceeds the memory
// limit and may not display"). The splash is the jar in the middle of a plain background, so this
// crops the middle 1024px of resources/splash.png and splash-dark.png and writes it at 341, 683
// and 1024px (1x, 2x, 3x: the same 341pt on every phone, about 4 MB at most). The storyboard
// (ios/App/App/Base.lproj/LaunchScreen.storyboard) centres it on the SplashBackground colour,
// which holds the same colours as the splash backgrounds (--cream, and dark --bg).
//
// Uses macOS's sips, like the rest of the iOS build.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CROP = 1024
const SCALES = { '1x': 341, '2x': 683, '3x': 1024 }
const OUT = 'ios/App/App/Assets.xcassets/Splash.imageset'
const SOURCES = { '': 'resources/splash.png', '-dark': 'resources/splash-dark.png' }

const sips = (...args) => execFileSync('sips', args, { stdio: 'ignore' })
const work = mkdtempSync(join(tmpdir(), 'shelfie-splash-'))
try {
  for (const [suffix, source] of Object.entries(SOURCES)) {
    const middle = join(work, `middle${suffix}.png`)
    sips('--cropToHeightWidth', String(CROP), String(CROP), source, '--out', middle)
    for (const [scale, size] of Object.entries(SCALES)) {
      const file = join(OUT, `Default@${scale}~universal~anyany${suffix}.png`)
      sips('--resampleHeightWidth', String(size), String(size), middle, '--out', file)
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
console.log(`iOS launch screen: ${OUT} written at ${Object.values(SCALES).join(', ')}px`)
