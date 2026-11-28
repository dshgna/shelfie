import { useEffect, useState } from 'react'
import { appBasePath, currentBuild, isResetPasswordPath } from './app-paths'
import { useAuth } from './auth/useAuth'
import { startOfToday } from './domain/dates'
import { createDexieItemRepository } from './storage/dexie-repository'
import { createDexieBarcodeCache } from './storage/dexie-barcode-cache'
import { createDexieSettingsRepository } from './storage/dexie-settings-repository'
import type { BarcodeCacheStore } from './storage/barcode-cache'
import { openUserProfile } from './storage/firstRun'
import type { ItemRepository } from './storage/repository'
import type { SettingsRepository } from './storage/settings-repository'
import { AccountSettings, PrivacySettings } from './ui/account/AccountSettings'
import { ACCOUNT_MENU_ID } from './ui/account/AccountMenu'
import { AppShell } from './ui/AppShell'
import { AuthScreens, type AuthView } from './ui/auth/AuthScreens'
import { Loading } from './ui/Loading'
import { seedExamplesForE2e } from './ui/seed'
import { recordStep } from './ui/steps'
import { Unavailable } from './ui/Unavailable'

/** The reset email's link opens /app/reset-password/ (with or without the trailing slash). */
function onResetPath(): boolean {
  return isResetPasswordPath(window.location.pathname, currentBuild())
}

/** Supabase puts an error in the URL hash when a reset link has expired or was already used. */
function resetLinkFailed(): boolean {
  return /(^|[#&])error(_code)?=/.test(window.location.hash)
}

/** Leaves the reset address (and its hash) for the app's own address, without a reload. */
function leaveResetPath() {
  window.history.replaceState(null, '', appBasePath(currentBuild()))
}

/**
 * An account is required (no guest mode). Signed out, every address under /app/ shows the sign-in
 * screens; signed in, they never show, except Reset password when the reset link was opened.
 */
export default function App() {
  const { status, user, signOut } = useAuth()
  const [resetting, setResetting] = useState(onResetPath)
  // After signing out in this visit, open on Sign in rather than Create account.
  const [hasSignedIn, setHasSignedIn] = useState(false)
  useEffect(() => {
    if (status === 'signedIn') setHasSignedIn(true)
  }, [status])

  if (status === 'loading') return <Loading />
  if (status === 'unavailable') return <Unavailable kind="settings" />

  if (status === 'signedIn' && user) {
    if (resetting) {
      return (
        <AuthScreens
          initialView="reset"
          accountEmail={user.email}
          onResetDone={() => {
            leaveResetPath()
            setResetting(false)
          }}
          onResetBack={() => {
            leaveResetPath()
            setResetting(false)
            void signOut()
          }}
        />
      )
    }
    // Keyed by account, so a different account starts from a fresh state.
    return <SignedInApp key={user.id} userId={user.id} />
  }

  let initialView: AuthView = hasSignedIn ? 'signIn' : 'create'
  let notice: string | undefined
  if (resetting) {
    initialView = 'forgot'
    if (resetLinkFailed()) notice = 'That link has expired or was already used. Send a new one.'
  }
  return <AuthScreens key={initialView} initialView={initialView} notice={notice} />
}

/**
 * Opens the account's own database (shelfie-<userId>) and makes sure it has a local profile, then
 * shows the shelves, read and written through the Dexie item repository for the profile's
 * household. One repository is created and shared, as repository.ts asks. Real accounts start with
 * empty shelves; only the e2e build puts invented examples in (seed.ts). The database is closed
 * (not deleted) on sign-out, so the data stays on the device.
 */
function SignedInApp({ userId }: { userId: string }) {
  const [shelves, setShelves] = useState<{
    repository: ItemRepository
    settings: SettingsRepository
    barcodeCache: BarcodeCacheStore
    householdId: string
  } | null>(null)
  const [screen, setScreen] = useState<'shelves' | 'account' | 'privacy'>('shelves')
  const [failure, setFailure] = useState<unknown>(null)

  useEffect(() => {
    let closed = false
    let close = () => {}
    openUserProfile(userId, { now: () => new Date(), newId: () => crypto.randomUUID() })
      .then(async ({ db, household }) => {
        if (closed) {
          db.close()
          return
        }
        close = () => db.close()
        const repository = createDexieItemRepository(db, { now: () => new Date().toISOString() })
        await seedExamplesForE2e(repository, household.id, startOfToday(new Date()))
        const settings = createDexieSettingsRepository(db, { userId, householdId: household.id })
        const barcodeCache = createDexieBarcodeCache(db)
        if (!closed) setShelves({ repository, settings, barcodeCache, householdId: household.id })
      })
      .catch((error: unknown) => {
        if (!closed) setFailure(error)
      })
    return () => {
      closed = true
      close()
    }
  }, [userId])

  // The error screen's "Last steps" (steps.ts): screen names only.
  useEffect(() => {
    if (screen === 'account') recordStep('Account settings')
    if (screen === 'privacy') recordStep('Privacy')
  }, [screen])

  if (failure) throw failure
  if (!shelves) return <Loading />
  return (
    <>
      {/* The shelves stay mounted (hidden) while Account settings is open, so nothing is lost. */}
      <div hidden={screen !== 'shelves'}>
        <AppShell
          repository={shelves.repository}
          settings={shelves.settings}
          barcodeCache={shelves.barcodeCache}
          householdId={shelves.householdId}
          onOpenAccount={() => setScreen('account')}
        />
      </div>
      {screen === 'account' && (
        <AccountSettings
          settings={shelves.settings}
          onClose={() => {
            setScreen('shelves')
            // Back to the menu button that opened Account settings, once it is shown again.
            requestAnimationFrame(() => document.getElementById(ACCOUNT_MENU_ID)?.focus())
          }}
          onOpenPrivacy={() => setScreen('privacy')}
        />
      )}
      {screen === 'privacy' && <PrivacySettings onBack={() => setScreen('account')} />}
    </>
  )
}
