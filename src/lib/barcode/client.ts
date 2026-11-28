// The app's barcode lookup: the person's opt-in (user prefs), the account's device cache, and the
// barcode-lookup edge function through the app's one Supabase client (src/auth/client.ts), whose
// functions.invoke adds the signed-in user's token. No hand-made fetch: the app never contacts
// Open Food Facts itself. Lookups are queued: one at a time, in scan order, no automatic retry.

import { getSupabaseClient } from '../../auth/client'
import type { BarcodeCacheStore } from '../../storage/barcode-cache'
import type { SettingsRepository } from '../../storage/settings-repository'
import { createLookupQueue, lookupBarcode, type Invoke, type LookupResult } from './lookup'

const invoke: Invoke = async (name, options) => {
  const { data, error } = await getSupabaseClient().functions.invoke(name, options)
  return { data, error }
}

const signedIn = async () => {
  try {
    const { data } = await getSupabaseClient().auth.getSession()
    return data.session !== null
  } catch {
    return false
  }
}

export function createAppLookup({
  settings,
  cache,
}: {
  settings: SettingsRepository | undefined
  cache: BarcodeCacheStore
}): (code: string) => Promise<LookupResult> {
  const optedIn = async () => {
    if (!settings) return false
    try {
      return (await settings.getUserPrefs()).barcodeLookup === 'on'
    } catch {
      return false
    }
  }
  return createLookupQueue((code) => lookupBarcode(code, { optedIn, signedIn, invoke, cache }))
}
