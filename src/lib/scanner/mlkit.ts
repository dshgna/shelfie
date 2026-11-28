// The phone's camera through @capacitor-mlkit/barcode-scanning (8.x), as its README describes:
// startScan renders the camera behind the web view, the `barcodesScanned` event gives the codes,
// and the body class `barcode-scanner-active` makes the page transparent so the camera shows
// (see "Hide all WebView elements during a scan"; the CSS is in src/styles.css). stop() removes
// the class and the listeners and stops the camera, and is called on back, Done, unmount, when
// the app goes to the background (the page's visibilitychange, which the native web views fire on
// pause: @capacitor/app isn't a dependency), and on any error.

import { BarcodeFormat, BarcodeScanner, LensFacing } from '@capacitor-mlkit/barcode-scanning'
import type { BarcodeScannerService, CameraPermission } from './service'

export const SCANNER_ACTIVE_CLASS = 'barcode-scanner-active'

const FORMATS = [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE]

function permission(state: string): CameraPermission {
  if (state === 'granted' || state === 'limited') return 'granted'
  if (state === 'denied') return 'denied'
  return 'prompt'
}

export function createMlkitScanner(): BarcodeScannerService {
  let running = false
  const onHidden = () => {
    if (document.visibilityState === 'hidden') void stop()
  }

  const stop = async () => {
    document.body.classList.remove(SCANNER_ACTIVE_CLASS)
    const wasRunning = running
    running = false
    document.removeEventListener('visibilitychange', onHidden)
    await BarcodeScanner.removeAllListeners().catch(() => {})
    if (wasRunning) await BarcodeScanner.stopScan().catch(() => {})
  }

  return {
    async isSupported() {
      try {
        return (await BarcodeScanner.isSupported()).supported
      } catch {
        return false
      }
    },
    async checkPermission() {
      return permission((await BarcodeScanner.checkPermissions()).camera)
    },
    async requestPermission() {
      return permission((await BarcodeScanner.requestPermissions()).camera)
    },
    async start(onCode) {
      await stop()
      try {
        await BarcodeScanner.addListener('barcodesScanned', (event) => {
          for (const barcode of event.barcodes) {
            if (barcode.rawValue) onCode({ value: barcode.rawValue, format: barcode.format })
          }
        })
        await BarcodeScanner.addListener('scanError', () => void stop())
        // The camera stops when the app goes to the background.
        document.addEventListener('visibilitychange', onHidden)
        document.body.classList.add(SCANNER_ACTIVE_CLASS)
        running = true
        await BarcodeScanner.startScan({ formats: FORMATS, lensFacing: LensFacing.Back })
      } catch (error) {
        await stop()
        throw error
      }
    },
    stop,
    async setTorch(on) {
      if (on) await BarcodeScanner.enableTorch()
      else await BarcodeScanner.disableTorch()
    },
    async openSettings() {
      await BarcodeScanner.openSettings()
    },
  }
}
