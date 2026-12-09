// The ways to fill your shelves, as the first step of Fill my shelves (Choose a method) shows them.
// Names and lines are from the design canvas's "Fill My Shelves" screen (28 Nov 2026).
//
// Every method is 'planned' until its feature ships: a planned method is greyed out, says
// Planned, and can't be chosen (phone) or ticked (web). Switching one on is changing its status
// here to 'now'. Only methods that work can be 'now' (the WiredMethodId type): Scan opens the
// camera, Paste or upload orders the Orders step, Upload screenshots its screen (read by the
// ai-import function), Add each item the item editor (phone) or its own screen (web). Connect
// email and Connect to a store have web screens (design, 8 Dec 2026) reachable from the method
// row, but nothing on them works yet, so their type allows only 'planned'.
//
// Upload screenshots is on in every build (8 Dec 2026). The others stay Planned until they ship.
//
// Scan is on in the phone app only (Capacitor.isNativePlatform()): on the web, at any width, it
// stays Planned and points to the app (owner, 28 Nov 2026).

import { Capacitor } from '@capacitor/core'

export type WiredMethodId = 'scan' | 'paste' | 'screenshots' | 'add'
export type PlannedOnlyMethodId = 'email' | 'store'
export type ImportMethodId = WiredMethodId | PlannedOnlyMethodId
export type MethodStatus = 'now' | 'planned'
export type MethodIcon = 'copy' | 'image' | 'pencil' | 'mail' | 'store' | 'camera'

interface MethodBase {
  name: string
  /** The one-word label on the scan screen's method row (singular). */
  short: string
  /** The one line under the name. */
  line: string
  /** On the web, where it differs (Scan points to the phone app). */
  webLine?: string
  icon: MethodIcon
  /** Only works in the phone app (the camera). */
  phoneOnly: boolean
}

export type ImportMethod =
  | (MethodBase & { id: WiredMethodId; status: MethodStatus })
  | (MethodBase & { id: PlannedOnlyMethodId; status: 'planned' })

/** In the design's order: the phone shows Scan first; the web grid ends with it. */
export const IMPORT_METHODS: readonly ImportMethod[] = [
  {
    id: 'scan',
    short: 'Scan',
    name: 'Scan receipts and barcodes',
    line: 'Point at a receipt or a product barcode.',
    webLine: 'In the Shelfie phone app.',
    icon: 'camera',
    phoneOnly: true,
    status: 'planned',
  },
  {
    id: 'paste',
    short: 'Paste',
    name: 'Paste or upload orders',
    line: 'Paste an order email, or upload a PDF receipt or invoice.',
    icon: 'copy',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'screenshots',
    short: 'Screenshot',
    name: 'Upload screenshots',
    line: 'Choose screenshots of your orders from Photos.',
    icon: 'image',
    phoneOnly: false,
    status: 'now',
  },
  {
    id: 'add',
    short: 'Add item',
    name: 'Add each item',
    line: 'Type items in one at a time.',
    icon: 'pencil',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'email',
    short: 'Email',
    name: 'Connect email',
    line: 'Shelfie reads order receipts from Gmail or Outlook.',
    icon: 'mail',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'store',
    short: 'Store',
    name: 'Connect to a store',
    line: 'Shelfie reads your order history from a shop account.',
    icon: 'store',
    phoneOnly: false,
    status: 'planned',
  },
]

const WIRED: readonly WiredMethodId[] = ['scan', 'paste', 'screenshots', 'add']

/** Methods on by themselves in this build: Scan in the phone app. */
export function builtInMethods(native: boolean): Set<WiredMethodId> {
  return new Set<WiredMethodId>(native ? ['scan'] : [])
}

/** The methods for a layout: the phone shows Scan first; the web shows it last, pointing to the app. */
export function methodsFor(
  wide: boolean,
  now: ReadonlySet<WiredMethodId> = new Set(),
  methods: readonly ImportMethod[] = IMPORT_METHODS,
): ImportMethod[] {
  const withStatus = methods.map((method): ImportMethod => {
    if (method.id === 'scan' || method.id === 'paste' || method.id === 'add') {
      return now.has(method.id) ? { ...method, status: 'now' } : method
    }
    return method
  })
  if (!wide) return withStatus
  const scan = withStatus.filter((method) => method.phoneOnly)
  return [...withStatus.filter((method) => !method.phoneOnly), ...scan]
}

/**
 * The web Choose a method's bottom bar (8 Dec 2026): "2 selected:" in bold, then the names and,
 * for more than one, "You'll do them one after another."
 */
export function selectedSummary(names: readonly string[]): { count: string; rest: string } {
  if (names.length === 0) return { count: 'Nothing selected yet.', rest: '' }
  const list = `${names.join(', ')}.`
  return {
    count: `${names.length} selected:`,
    rest: names.length === 1 ? list : `${list} You'll do them one after another.`,
  }
}

/**
 * The order the ticked methods run in: the web grid's order, with Add each item last (it is
 * offered on Done, "Next: Add each item", after the others have been reviewed and added).
 */
export function runOrder(ticked: ReadonlySet<ImportMethodId>): ImportMethodId[] {
  const inGrid = methodsFor(true)
    .map((method) => method.id)
    .filter((id) => ticked.has(id))
  return [...inGrid.filter((id) => id !== 'add'), ...inGrid.filter((id) => id === 'add')]
}

/**
 * The e2e build only (Vite mode 'e2e'): `?methods=scan,paste,add` switches those methods on, so
 * Scan, the Orders, Review and Done flow and Add each item can be tested in a browser. Ignored in
 * every other mode, and only wired methods can be named.
 */
export function methodOverrides(mode: string, search: string): Set<WiredMethodId> {
  if (mode !== 'e2e') return new Set()
  const listed = new URLSearchParams(search).get('methods') ?? ''
  return new Set(
    listed
      .split(',')
      .map((id) => id.trim())
      .filter((id): id is WiredMethodId => (WIRED as readonly string[]).includes(id)),
  )
}

/** This build's switched-on methods: Scan in the phone app, plus the e2e build's switch. */
export function currentMethodOverrides(): Set<WiredMethodId> {
  return new Set([
    ...builtInMethods(Capacitor.isNativePlatform()),
    ...methodOverrides(
      import.meta.env.MODE,
      typeof window === 'undefined' ? '' : window.location.search,
    ),
  ])
}
