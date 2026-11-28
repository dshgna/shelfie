// The ways to fill your shelves, as the first step of Fill my shelves (Choose a method) shows them.
// Names and lines are from the design canvas's "Fill My Shelves" screen (28 Nov 2026).
//
// Every method is 'planned' until its feature ships: a planned method is greyed out, says
// Planned, is aria-disabled and does nothing when pressed. Switching one on is changing its status
// here to 'now'. Only methods whose screen exists can be 'now' (the WiredMethodId type): Paste or
// upload orders opens the Orders step, Add each item opens the item editor. The others have no
// screen yet, so their type allows only 'planned'.

export type WiredMethodId = 'paste' | 'add'
export type PlannedOnlyMethodId = 'scan' | 'screenshots' | 'email' | 'store'
export type ImportMethodId = WiredMethodId | PlannedOnlyMethodId
export type MethodStatus = 'now' | 'planned'
export type MethodIcon = 'copy' | 'image' | 'pencil' | 'mail' | 'store' | 'camera'

interface MethodBase {
  name: string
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
    name: 'Scan receipts and barcodes',
    line: 'Point at a receipt or a product barcode.',
    webLine: 'In the Shelfie phone app.',
    icon: 'camera',
    phoneOnly: true,
    status: 'planned',
  },
  {
    id: 'paste',
    name: 'Paste or upload orders',
    line: 'Paste an order email, or upload a PDF receipt or invoice.',
    icon: 'copy',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'screenshots',
    name: 'Upload screenshots',
    line: 'Choose screenshots of your orders from Photos.',
    icon: 'image',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'add',
    name: 'Add each item',
    line: 'Type items in one at a time.',
    icon: 'pencil',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'email',
    name: 'Connect email',
    line: 'Shelfie reads order receipts from Gmail or Outlook.',
    icon: 'mail',
    phoneOnly: false,
    status: 'planned',
  },
  {
    id: 'store',
    name: 'Connect to a store',
    line: 'Shelfie reads your order history from a shop account.',
    icon: 'store',
    phoneOnly: false,
    status: 'planned',
  },
]

const WIRED: readonly WiredMethodId[] = ['paste', 'add']

/** The methods for a layout: the phone shows Scan first; the web shows it last, pointing to the app. */
export function methodsFor(
  wide: boolean,
  now: ReadonlySet<WiredMethodId> = new Set(),
  methods: readonly ImportMethod[] = IMPORT_METHODS,
): ImportMethod[] {
  const withStatus = methods.map((method): ImportMethod => {
    if (method.id === 'paste' || method.id === 'add') {
      return now.has(method.id) ? { ...method, status: 'now' } : method
    }
    return method
  })
  if (!wide) return withStatus
  const scan = withStatus.filter((method) => method.phoneOnly)
  return [...withStatus.filter((method) => !method.phoneOnly), ...scan]
}

/**
 * The e2e build only (Vite mode 'e2e'): `?methods=paste,add` switches those methods on, so the
 * Orders, Review and Done flow and Add each item can still be tested before they ship. Ignored in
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

/** This build's switched-on methods (none outside the e2e build). */
export function currentMethodOverrides(): Set<WiredMethodId> {
  return methodOverrides(
    import.meta.env.MODE,
    typeof window === 'undefined' ? '' : window.location.search,
  )
}
