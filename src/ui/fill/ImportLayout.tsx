// The parts every web Fill my shelves screen shares (design, 8 Dec 2026): the 104px jar with its
// speech bubble (each screen's title and instructions, which are off the page itself), the method
// row (Paste, Screenshot, Add item, Email, Store, on tinted tiles like the Choose cards), the white
// panels, the main action at the bottom right, and the small icons.

import type { ReactNode, RefObject } from 'react'
import { Button } from 'react-aria-components'
import { BUTTON, FOCUS } from '../fields'
import { Mascot } from '../Mascot'
import { PlanLabel } from '../PlanLabel'
import type { ImportMethod, ImportMethodId, MethodIcon as MethodIconName } from './import-methods'

export const PANEL = 'flex flex-col gap-3 rounded-[18px] border border-ink/15 bg-surface p-4'
export const PRIMARY_LG = `${BUTTON} min-h-[48px] gap-2 border-accent bg-accent text-base text-surface hover:opacity-90 data-disabled:opacity-50`
export const SECONDARY_LG = `${BUTTON} min-h-[48px] gap-2 border-edge bg-surface text-base text-ink hover:bg-surface-2 data-disabled:opacity-50`
/** The method's tinted icon tile (Choose cards and the method row). */
export const TILE = 'grid flex-none place-items-center bg-accent/12 text-accent'

const STROKE =
  'flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

/** A method's line icon (also on the scan screen's method row). */
export function MethodIcon({ name, size = 24 }: { name: MethodIconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={STROKE}>
      {name === 'copy' && (
        <>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
        </>
      )}
      {name === 'image' && (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <circle cx="9" cy="10" r="1.8" />
          <path d="M20.5 16l-5-5-8.5 8.5" />
        </>
      )}
      {name === 'pencil' && <path d="M4 20l1-4 11-11 3 3-11 11-4 1zM14 7l3 3" />}
      {name === 'mail' && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
        </>
      )}
      {name === 'store' && (
        <>
          <path d="M4 9l1.5-4.5h13L20 9M4 9h16v1.5a2.7 2.7 0 01-5.3 0 2.7 2.7 0 01-5.4 0 2.7 2.7 0 01-5.3 0z" />
          <path d="M5.5 12v7.5h13V12M10 19.5v-4.5h4v4.5" />
        </>
      )}
      {name === 'camera' && (
        <>
          <path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
          <circle cx="12" cy="13" r="3.5" />
        </>
      )}
    </svg>
  )
}

export type IconName =
  'file' | 'upload' | 'close' | 'check-circle' | 'sparkle' | 'minus' | 'plus' | 'check' | 'image'

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={STROKE}>
      {name === 'file' && (
        <>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
          <path d="M9 13h6M9 17h4" />
        </>
      )}
      {name === 'upload' && (
        <>
          <path d="M12 16V4M7.5 8.5L12 4l4.5 4.5" />
          <path d="M5 20h14" />
        </>
      )}
      {name === 'close' && <path d="M6 6l12 12M18 6L6 18" />}
      {name === 'check-circle' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12.5l2.6 2.6L16 9.5" />
        </>
      )}
      {name === 'sparkle' && (
        <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2 2M15.5 15.5l2 2M17.5 6.5l-2 2M8.5 15.5l-2 2" />
      )}
      {name === 'minus' && <path d="M5 12h14" />}
      {name === 'plus' && <path d="M12 5v14M5 12h14" />}
      {name === 'check' && <path d="M5 12.5l4.5 4.5L19 7.5" />}
      {name === 'image' && (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="9" cy="10" r="2" />
          <path d="M21 16l-5-5-9 9" />
        </>
      )}
    </svg>
  )
}

/**
 * The jar and its speech bubble. On an import screen the title is the screen's heading (h2,
 * focused when the screen opens); on Choose a method it is plain text.
 */
export function JarBubble({
  title,
  lines,
  note,
  headingRef,
}: {
  title: string
  /** Under the title, 17px muted. */
  lines?: ReactNode
  /** A third, smaller line (Upload screenshots). */
  note?: ReactNode
  /** Makes the title an h2 that takes focus. */
  headingRef?: RefObject<HTMLHeadingElement | null>
}) {
  const titleClass = 'm-0 text-[22px] leading-[1.3] font-semibold text-ink outline-none'
  return (
    <div className="flex flex-none items-end gap-3.5">
      <Mascot mood="happy" gauge={80} onLedge className="w-[104px] flex-none" />
      <div className="mb-[22px] min-w-0 flex-1 rounded-[20px_20px_20px_6px] border border-ink/15 bg-surface px-[22px] py-4">
        {headingRef ? (
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            {title}
          </h2>
        ) : (
          <p className={titleClass}>{title}</p>
        )}
        {lines && <p className="m-0 mt-1 text-[17px] leading-[1.35] text-muted">{lines}</p>}
        {note && <p className="m-0 mt-1.5 text-[15px] leading-[1.4] text-muted">{note}</p>}
      </div>
    </div>
  )
}

/** The web method row: every method but Scan (phone only), the open one outlined. */
export function MethodRow({
  methods,
  current,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  current: ImportMethodId
  onChoose: (id: ImportMethodId) => void
}) {
  return (
    <section className="flex-none rounded-[18px] border border-ink/15 bg-surface px-4 py-3.5">
      <nav aria-label="Import method">
        <ul className="m-0 flex list-none gap-1.5 p-0">
          {methods
            .filter((method) => !method.phoneOnly)
            .map((method) => {
              const open = method.id === current
              const planned = method.status === 'planned'
              return (
                <li key={method.id} className="min-w-0 flex-1">
                  <Button
                    aria-current={open ? 'page' : undefined}
                    aria-label={planned ? `${method.short}, Planned` : method.short}
                    onPress={() => {
                      if (!open) onChoose(method.id)
                    }}
                    className={`flex h-full w-full min-w-0 flex-col items-center gap-[5px] rounded-[14px] bg-surface px-1 py-2.5 text-center hover:bg-surface-2 ${
                      open ? 'border-2 border-accent' : 'border border-ink/15'
                    } ${FOCUS}`}
                  >
                    <span className={`${TILE} size-10 rounded-[10px]`}>
                      <MethodIcon name={method.icon} size={22} />
                    </span>
                    <span
                      className={`max-w-full truncate text-xs leading-[1.2] text-ink ${
                        open ? 'font-bold' : 'font-semibold'
                      }`}
                    >
                      {method.short}
                    </span>
                    {planned && <PlanLabel now={false} />}
                  </Button>
                </li>
              )
            })}
        </ul>
      </nav>
    </section>
  )
}

/**
 * The phone method row (design 2c, phone): all six methods, small, the open one outlined. A
 * planned method is greyed out, aria-disabled and does nothing (the phone has no screens for them).
 */
export function PhoneMethodRow({
  methods,
  current,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  current: ImportMethodId
  onChoose: (id: ImportMethodId) => void
}) {
  return (
    <nav aria-label="Import method" className="flex-none">
      <ul className="m-0 grid list-none grid-cols-6 gap-1 p-0">
        {methods.map((method) => {
          const open = method.id === current
          const planned = method.status === 'planned'
          return (
            <li key={method.id} className="min-w-0">
              <button
                type="button"
                aria-current={open ? 'page' : undefined}
                aria-disabled={planned || undefined}
                aria-label={planned ? `${method.short}, Planned` : method.short}
                onClick={() => {
                  if (!open && !planned) onChoose(method.id)
                }}
                className={`flex min-h-[56px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-surface px-0.5 py-1.5 ${
                  open ? 'border-2 border-accent' : 'border border-ink/15'
                } ${planned ? 'cursor-default text-muted opacity-60' : 'text-ink'} ${FOCUS}`}
              >
                <MethodIcon name={method.icon} size={18} />
                <span
                  className={`max-w-full truncate text-[11px] leading-none ${
                    open ? 'font-bold' : 'font-semibold'
                  }`}
                >
                  {method.short}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The grey line with a tick that says what happens to what's sent. */
export function PrivacyNote({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 flex gap-2 text-[13px] leading-[1.4] text-muted">
      <span className="flex-none text-accent">
        <Icon name="check-circle" size={16} />
      </span>
      {children}
    </p>
  )
}

/**
 * The screen's main action, bottom right. A planned method's action can't be pressed and says
 * Planned beside it.
 */
export function MainAction({
  label,
  onPress,
  isDisabled = false,
  planned = false,
  sparkle = true,
}: {
  label: string
  onPress?: () => void
  isDisabled?: boolean
  planned?: boolean
  sparkle?: boolean
}) {
  return (
    <div className="flex flex-none items-center justify-end gap-3">
      {planned && <PlanLabel now={false} />}
      <Button
        onPress={onPress}
        isDisabled={isDisabled || planned}
        className={`${PRIMARY_LG} border-0`}
      >
        {sparkle && <Icon name="sparkle" />}
        {label}
      </Button>
    </div>
  )
}

/** A screen's layout: the bubble, the method row, its panels and its action, 16px apart. */
export function ImportScreen({
  bubble,
  row,
  children,
}: {
  bubble: ReactNode
  row: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex w-full flex-col gap-4">
      {bubble}
      {row}
      {children}
    </div>
  )
}
