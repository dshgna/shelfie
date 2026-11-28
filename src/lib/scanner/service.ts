// The barcode scanner, behind one small interface, so the scan screen works the same with the
// phone's camera (mlkit.ts, @capacitor-mlkit/barcode-scanning) and with a fake in tests and the
// e2e build (fake.ts). Barcodes are decoded on the phone; no camera image leaves it or is saved.

export type CameraPermission = 'granted' | 'denied' | 'prompt'

export interface ScannedBarcode {
  /** The barcode's digits as read. */
  value: string
  /** EAN_13, EAN_8, UPC_A or UPC_E. */
  format: string
}

export interface BarcodeScannerService {
  /** Whether this device can scan (a camera, in the phone app). */
  isSupported(): Promise<boolean>
  checkPermission(): Promise<CameraPermission>
  /** Asks once; the answer is final until the person changes it in Settings. */
  requestPermission(): Promise<CameraPermission>
  /** Starts the camera behind the page and calls `onCode` for each barcode read. */
  start(onCode: (barcode: ScannedBarcode) => void): Promise<void>
  /** Stops the camera and listeners. Safe to call when not started. */
  stop(): Promise<void>
  setTorch(on: boolean): Promise<void>
  /** The app's page in the phone's Settings, to allow the camera there. */
  openSettings(): Promise<void>
}

/** The formats scanned: product barcodes only. */
export const PRODUCT_FORMATS = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'] as const
