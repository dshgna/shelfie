// The web screens for the import methods that are still Planned (design 2e and 2f, 8 Dec 2026):
// Connect email and Connect to a store. They can't be selected on Choose a
// method, so they open only from the method row. They show the design with its invented example
// accounts and orders, and nothing on them works yet: every control is disabled and the main
// action says Planned. Nothing here reads files, connects to anything or sends anything.

import type { ReactNode, RefObject } from 'react'
import { Button, Checkbox, Input, Label, Switch, TextField } from 'react-aria-components'
import { PlanLabel } from '../PlanLabel'
import {
  Icon,
  ImportScreen,
  JarBubble,
  MainAction,
  MethodRow,
  PANEL,
  PrivacyNote,
} from './ImportLayout'
import type { ImportMethod, ImportMethodId } from './import-methods'

interface PlannedScreenProps {
  methods: readonly ImportMethod[]
  headingRef: RefObject<HTMLHeadingElement | null>
  onChoose: (id: ImportMethodId) => void
}

/** A shop or mail account's letter tile. */
function Letter({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 flex-none place-items-center rounded-xl bg-ink/6 font-display text-base leading-none font-bold text-ink"
    >
      {children}
    </span>
  )
}

function Connected() {
  return (
    <span className="inline-flex items-center gap-[5px] text-[13px] leading-none font-semibold text-sprout-deep">
      <Icon name="check-circle" size={16} />
      Connected
    </span>
  )
}

function ConnectButton({ name }: { name: string }) {
  return (
    <Button
      isDisabled
      aria-label={`Connect ${name}, Planned`}
      className="min-h-[44px] rounded-xl border border-accent bg-surface px-3.5 text-sm leading-none font-semibold text-accent data-disabled:opacity-60"
    >
      Connect
    </Button>
  )
}

/** One account or shop row: letter, name, detail line, and what's on the right. */
function AccountRow({
  letter,
  name,
  detail,
  end,
}: {
  letter: string
  name: string
  detail: string
  end: ReactNode
}) {
  return (
    <li className="flex min-h-[60px] list-none items-center gap-3 border-t border-ink/15 py-1.5">
      <Letter>{letter}</Letter>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] leading-[1.2] font-semibold">{name}</b>
        <span className="text-[13px] leading-[1.3] text-muted">{detail}</span>
      </span>
      {end}
    </li>
  )
}

/** A ticked, disabled box with a name and a detail line (orders or emails to read). */
function TickRow({ name, detail }: { name: string; detail: string }) {
  return (
    <li className="list-none">
      <Checkbox
        isDisabled
        defaultSelected
        className="flex min-h-[48px] cursor-default items-center gap-3 rounded-xl py-1"
      >
        {({ isSelected }) => (
          <>
            <span
              aria-hidden="true"
              className={`grid size-5 flex-none place-items-center rounded-[4px] border-2 ${
                isSelected ? 'border-accent bg-accent text-surface' : 'border-edge bg-surface'
              }`}
            >
              {isSelected && <Icon name="check" size={14} />}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] leading-[1.2] font-semibold text-ink">{name}</span>
              <span className="text-[13px] leading-[1.3] text-muted">{detail}</span>
            </span>
          </>
        )}
      </Checkbox>
    </li>
  )
}

export function EmailScreen({ methods, headingRef, onChoose }: PlannedScreenProps) {
  return (
    <ImportScreen
      bubble={
        <JarBubble
          title="Connect email."
          lines="Shelfie looks only for order and receipt emails from your shops, reads the items, and never keeps the emails."
          headingRef={headingRef}
        />
      }
      row={<MethodRow methods={methods} current="email" onChoose={onChoose} />}
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section aria-labelledby="email-accounts" className={PANEL}>
          <h3 id="email-accounts" className="sr-only">
            Connect email
          </h3>
          <ul className="m-0 p-0">
            <AccountRow letter="G" name="Gmail" detail="sam@example.com" end={<Connected />} />
            <AccountRow
              letter="O"
              name="Outlook"
              detail="Outlook, Hotmail or Live"
              end={<ConnectButton name="Outlook" />}
            />
            <AccountRow
              letter="i"
              name="iCloud Mail"
              detail="Apple account"
              end={<PlanLabel now={false} />}
            />
          </ul>
        </section>
        <div className="flex flex-col gap-3">
          <section className={PANEL}>
            <div className="flex flex-col gap-1.5">
              <b className="text-[15px] leading-[1.2] font-semibold">
                Order emails found since 1 Aug
              </b>
              <ul aria-label="Order emails to read" className="m-0 p-0">
                <TickRow name="Amazon" detail="6 order emails" />
                <TickRow name="Boots" detail="3 order emails" />
                <TickRow name="Tesco" detail="2 order emails" />
                <TickRow name="LookFantastic" detail="1 order email" />
              </ul>
            </div>
            <div className="border-t border-ink/15 pt-3">
              <Switch
                isDisabled
                defaultSelected
                className="flex min-h-[44px] cursor-default items-center gap-3"
              >
                {({ isSelected }) => (
                  <>
                    <span className="flex flex-1 flex-col gap-0.5">
                      <b className="text-[15px] leading-[1.2] font-semibold">
                        Check for new receipts
                      </b>
                      <span className="text-[13px] leading-[1.3] text-muted">
                        Shelfie adds new orders and asks you to review them.
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`relative h-7 w-12 flex-none rounded-full border ${
                        isSelected ? 'border-accent bg-accent' : 'border-edge bg-surface-2'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 size-[22px] rounded-full bg-surface shadow-sm ${
                          isSelected ? 'right-0.5' : 'left-0.5'
                        }`}
                      />
                    </span>
                  </>
                )}
              </Switch>
            </div>
          </section>
          <PrivacyNote>
            Shelfie reads only order emails from the shops you tick. Emails aren&apos;t kept, only
            the items found.
          </PrivacyNote>
        </div>
      </div>
      <MainAction label="Read 12 order emails" planned />
    </ImportScreen>
  )
}

export function StoreScreen({ methods, headingRef, onChoose }: PlannedScreenProps) {
  return (
    <ImportScreen
      bubble={
        <JarBubble
          title="Connect to a store."
          lines="Sign in to a shop once. Shelfie reads your order history from it. It never buys anything or changes your account."
          headingRef={headingRef}
        />
      }
      row={<MethodRow methods={methods} current="store" onChoose={onChoose} />}
    >
      <section aria-labelledby="store-shops" className={PANEL}>
        <h3 id="store-shops" className="sr-only">
          Connect to a store
        </h3>
        <ul className="m-0 p-0">
          <AccountRow letter="A" name="Amazon" detail="8 orders since 1 Aug" end={<Connected />} />
          <AccountRow
            letter="T"
            name="Tesco"
            detail="Groceries and household"
            end={<ConnectButton name="Tesco" />}
          />
          <AccountRow
            letter="B"
            name="Boots"
            detail="Health and beauty"
            end={<ConnectButton name="Boots" />}
          />
          <AccountRow
            letter="S"
            name="Sainsbury's"
            detail="Groceries and household"
            end={<ConnectButton name="Sainsbury's" />}
          />
        </ul>
        <TextField isDisabled className="flex flex-col gap-1.5">
          <Label className="text-sm leading-none font-semibold">Another shop</Label>
          <Input
            placeholder="Search shops"
            className="h-12 w-full rounded-xl border border-edge bg-surface px-3.5 text-[max(1rem,16px)] text-ink data-disabled:opacity-70"
          />
        </TextField>
      </section>
      <section className={PANEL}>
        <div className="flex flex-col gap-1.5">
          <b className="text-[15px] leading-[1.2] font-semibold">Amazon orders to read</b>
          <ul aria-label="Amazon orders to read" className="m-0 p-0">
            <TickRow name="Order 4 Nov" detail="3 items" />
            <TickRow name="Order 21 Oct" detail="2 items" />
            <TickRow name="6 older orders" detail="Since 1 Aug" />
          </ul>
        </div>
      </section>
      <PrivacyNote>
        Shelfie keeps only the items it finds. Disconnect a shop any time in Account settings.
      </PrivacyNote>
      <MainAction label="Read 8 orders" planned />
    </ImportScreen>
  )
}
