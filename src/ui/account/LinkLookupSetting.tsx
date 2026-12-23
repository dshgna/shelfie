import { useEffect, useState } from 'react'
import { Switch } from 'react-aria-components'
import type { SettingsRepository } from '../../storage/settings-repository'
import { FOCUS } from '../auth/styles'

export function LinkLookupSetting({ settings }: { settings: SettingsRepository }) {
  const [on, setOn] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    settings.getUserPrefs().then(
      (prefs) => {
        if (active) setOn(prefs.linkLookup)
      },
      () => {
        if (active) {
          setOn(false)
          setError("Couldn't load this setting. Try again.")
        }
      },
    )
    return () => {
      active = false
    }
  }, [settings])

  const change = async (next: boolean) => {
    if (on === null) return
    setError('')
    setOn(next)
    try {
      await settings.updateUserPrefs({ linkLookup: next })
    } catch (cause) {
      console.error('Shelfie: could not save the link lookup setting', cause)
      setOn(!next)
      setError("Couldn't save this setting. Try again.")
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-ink/15 pt-3">
      <Switch
        isSelected={on === true}
        isDisabled={on === null}
        onChange={(next) => void change(next)}
        className={`group flex min-h-[44px] cursor-default items-center justify-between gap-3 rounded-xl text-[15px] font-semibold text-ink ${FOCUS}`}
      >
        Look up links online
        <span
          aria-hidden="true"
          className="flex h-7 w-12 flex-none items-center rounded-full border border-edge bg-surface-2 p-0.5 group-data-selected:border-accent group-data-selected:bg-accent"
        >
          <span className="size-5.5 rounded-full bg-surface shadow-sm shadow-ink/20 transition-transform group-data-selected:translate-x-5 motion-reduce:transition-none" />
        </span>
      </Switch>
      <p className="m-0 text-sm text-muted">
        Off by default. When on, Shelfie sends the product link to read its public page. It keeps
        only the item details.
      </p>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
