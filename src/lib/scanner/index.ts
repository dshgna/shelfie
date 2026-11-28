// Which scanner this build uses: the phone's camera in the phone app; in the e2e build only, a
// fake that "reads" the barcodes listed in the address (?scan=4006381333931,96385074) one after
// another, and answers the camera prompt from ?camera= (granted by default, or denied); none on
// the web, where Scan stays a phone-only card.

import { Capacitor } from '@capacitor/core'
import { createFakeScanner } from './fake'
import { createMlkitScanner } from './mlkit'
import type { BarcodeScannerService, CameraPermission } from './service'

export type { BarcodeScannerService, ScannedBarcode, CameraPermission } from './service'

/** The e2e build's fake: reads `codes` one by one, 400 ms apart, once started. */
export function e2eScanner(search: string): BarcodeScannerService {
  const params = new URLSearchParams(search)
  const codes = (params.get('scan') ?? '').split(',').filter(Boolean)
  const camera = params.get('camera') === 'denied' ? 'denied' : 'granted'
  const fake = createFakeScanner({ permission: 'prompt', answer: camera as CameraPermission })
  let timers: ReturnType<typeof setTimeout>[] = []
  return {
    ...fake,
    async start(onCode) {
      await fake.start(onCode)
      timers = codes.map((code, index) => setTimeout(() => fake.emit(code), 400 * (index + 1)))
    },
    async stop() {
      for (const timer of timers) clearTimeout(timer)
      timers = []
      await fake.stop()
    },
  }
}

export function scannerForBuild(
  mode: string = import.meta.env.MODE,
  native: boolean = Capacitor.isNativePlatform(),
  search: string = typeof window === 'undefined' ? '' : window.location.search,
): BarcodeScannerService | null {
  if (mode === 'e2e') return e2eScanner(search)
  if (native) return createMlkitScanner()
  return null
}
