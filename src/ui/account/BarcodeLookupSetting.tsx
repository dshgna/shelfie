// "Look up barcodes online" in Account settings (CLAUDE.md rule 7: opt-in, default off). The same
// choice the scan screen asks about the first time; saved in the user's prefs on this device.

import { useEffect, useState } from 'react'
import { Switch } from 'react-aria-components'
import type { SettingsRepository } from '../../storage/settings-repository'
import { FOCUS } from '../auth/styles'
import { LOOKUP_EXPLAINED } from '../fill/ScanStep'

export const LOOKUP_ATTRIBUTION =
  'Product data from Open Food Facts, Open Beauty Facts, Open Pet Food Facts and Open Products Facts, available under the Open Database License (ODbL).'

export function BarcodeLookupSetting({ settings }: { settings: SettingsRepository }) {
  const [on, setOn] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    settings.getUserPrefs().then(
      (prefs) => {
        if (active) setOn(prefs.barcodeLookup === 'on')
      },
      () => {
        if (active) setOn(false)
      },
    )
    return () => {
      active = false
    }
  }, [settings])

  const change = (next: boolean) => {
    setOn(next)
    void settings.updateUserPrefs({ barcodeLookup: next ? 'on' : 'off' }).catch(() => setOn(!next))
  }

  return (
    <div className="flex flex-col gap-2 border-t border-ink/15 pt-3">
      <Switch
        isSelected={on === true}
        isDisabled={on === null}
        onChange={change}
        className={`group flex min-h-[44px] cursor-default items-center justify-between gap-3 rounded-xl text-[15px] font-semibold text-ink ${FOCUS}`}
      >
        Look up barcodes online
        <span
          aria-hidden="true"
          className="flex h-7 w-12 flex-none items-center rounded-full border border-edge bg-surface-2 p-0.5 group-data-selected:border-accent group-data-selected:bg-accent"
        >
          <span className="size-5.5 rounded-full bg-surface shadow-sm shadow-ink/20 transition-transform group-data-selected:translate-x-5 motion-reduce:transition-none" />
        </span>
      </Switch>
      <p className="m-0 text-sm text-muted">
        {LOOKUP_EXPLAINED} Shelfie&apos;s lookup keeps no record of the barcode.{' '}
        <a
          href="https://openfoodfacts.org"
          target="_blank"
          rel="noopener noreferrer"
          className={`font-semibold text-accent underline underline-offset-2 ${FOCUS}`}
        >
          About Open Food Facts
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
      <p className="m-0 text-xs text-muted">{LOOKUP_ATTRIBUTION}</p>
    </div>
  )
}
