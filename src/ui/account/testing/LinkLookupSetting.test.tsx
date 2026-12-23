// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultUserPrefs } from '../../../domain/user'
import type { SettingsRepository } from '../../../storage/settings-repository'
import { LinkLookupSetting } from '../LinkLookupSetting'

afterEach(cleanup)

describe('LinkLookupSetting', () => {
  it('starts off and persists the explicit opt-in', async () => {
    let prefs = defaultUserPrefs()
    const settings: SettingsRepository = {
      getUserPrefs: vi.fn(async () => ({ ...prefs })),
      updateUserPrefs: vi.fn(async (change) => {
        prefs = { ...prefs, ...change }
        return { ...prefs }
      }),
      getHouseholdPrefs: vi.fn(async () => ({ reorderDefaultShare: 0.9 })),
      updateHouseholdPrefs: vi.fn(async () => ({ reorderDefaultShare: 0.9 })),
      subscribe: vi.fn(() => () => {}),
    }
    const user = userEvent.setup()
    render(<LinkLookupSetting settings={settings} />)
    const toggle = await screen.findByRole('switch', { name: 'Look up links online' })
    await waitFor(() => expect((toggle as HTMLInputElement).disabled).toBe(false))
    expect((toggle as HTMLInputElement).checked).toBe(false)
    await user.click(toggle)
    await waitFor(() => expect((toggle as HTMLInputElement).checked).toBe(true))
    expect(settings.updateUserPrefs).toHaveBeenCalledWith({ linkLookup: true })
  })
})
