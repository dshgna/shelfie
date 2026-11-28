// A scanner with no camera, for tests and the e2e build. Tests call `emit` to "read" a barcode;
// the e2e build reads them from the address (`?scan=` in scannerForBuild).

import type { BarcodeScannerService, CameraPermission, ScannedBarcode } from './service'

export interface FakeScannerOptions {
  supported?: boolean
  /** What checkPermission says before asking. */
  permission?: CameraPermission
  /** What the prompt answers. */
  answer?: CameraPermission
}

export type FakeScanner = BarcodeScannerService & {
  emit: (value: string, format?: string) => void
  readonly running: boolean
  readonly stops: number
  readonly requests: number
  readonly settingsOpened: number
}

export function createFakeScanner({
  supported = true,
  permission = 'prompt',
  answer = 'granted',
}: FakeScannerOptions = {}): FakeScanner {
  let state: CameraPermission = permission
  let listener: ((barcode: ScannedBarcode) => void) | null = null
  let stops = 0
  let requests = 0
  let settingsOpened = 0
  return {
    get running() {
      return listener !== null
    },
    get stops() {
      return stops
    },
    get requests() {
      return requests
    },
    get settingsOpened() {
      return settingsOpened
    },
    emit(value, format = 'EAN_13') {
      listener?.({ value, format })
    },
    isSupported: async () => supported,
    checkPermission: async () => state,
    async requestPermission() {
      requests += 1
      if (state === 'prompt') state = answer
      return state
    },
    async start(onCode) {
      listener = onCode
    },
    async stop() {
      stops += 1
      listener = null
    },
    setTorch: async () => {},
    async openSettings() {
      settingsOpened += 1
    },
  }
}
