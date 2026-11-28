// @vitest-environment jsdom
// Scan (phone app), and Review's Tell us. A fake camera and a memory settings repository; no
// real camera, network or storage.

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { FillDialog } from '../FillDialog'
import type { WiredMethodId } from '../import-methods'
import { CAMERA_BLOCKED, SCAN_TIP } from '../ScanStep'

afterEach(() => {
  setWide(false)
  vi.restoreAllMocks()
})

/** A camera stream with one track that records being stopped. */
function fakeCamera() {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream
  return { stop, getCamera: vi.fn(async () => stream) }
}

function memorySettings(dismissed = false) {
  let prefs = { theme: 'system' as const, scanTipDismissed: dismissed }
  return {
    getUserPrefs: vi.fn(async () => prefs),
    updateUserPrefs: vi.fn(async (change: Partial<typeof prefs>) => {
      prefs = { ...prefs, ...change }
      return prefs
    }),
    getHouseholdPrefs: vi.fn(),
    updateHouseholdPrefs: vi.fn(),
    subscribe: () => () => {},
  }
}

function open({
  now = new Set<WiredMethodId>(['scan']),
  getCamera = fakeCamera().getCamera,
  settings = memorySettings(),
}: {
  now?: ReadonlySet<WiredMethodId>
  getCamera?: () => Promise<MediaStream>
  settings?: ReturnType<typeof memorySettings>
} = {}) {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  render(
    <FillDialog
      repository={createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })}
      settings={settings as never}
      items={[]}
      householdId="household-example"
      today="2026-11-28"
      onClose={() => {}}
      onAddEach={() => {}}
      nowMethods={now}
      getCamera={getCamera}
    />,
  )
  return screen.getByRole('dialog', { name: 'Fill my shelves' })
}

describe('Scan in the phone app', () => {
  it('the Scan card is a working method and opens the camera screen', async () => {
    const user = userEvent.setup()
    const dialog = open()
    const card = within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' })
    expect(card.hasAttribute('aria-disabled')).toBe(false)
    await user.click(card)
    expect(within(dialog).getByRole('heading', { name: 'Scan' })).toBeTruthy()
    expect(within(dialog).getByRole('radiogroup', { name: 'What are you scanning?' })).toBeTruthy()
    expect(
      (within(dialog).getByRole('radio', { name: 'Receipt' }) as HTMLInputElement).checked,
    ).toBe(true)
  })

  it('shows the tip until Got it, then remembers it', async () => {
    const user = userEvent.setup()
    const settings = memorySettings()
    const dialog = open({ settings })
    await user.click(within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' }))
    expect(await within(dialog).findByText(SCAN_TIP)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Got it' }))
    expect(within(dialog).queryByText(SCAN_TIP)).toBeNull()
    expect(settings.updateUserPrefs).toHaveBeenCalledWith({ scanTipDismissed: true })
  })

  it('does not show the tip to someone who already pressed Got it', async () => {
    const user = userEvent.setup()
    const dialog = open({ settings: memorySettings(true) })
    await user.click(within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' }))
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Take picture' })).toBeTruthy(),
    )
    expect(within(dialog).queryByText(SCAN_TIP)).toBeNull()
  })

  it('Done is off until there is a scan', async () => {
    const user = userEvent.setup()
    const dialog = open()
    await user.click(within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' }))
    expect(within(dialog).getByRole('button', { name: 'Done' }).hasAttribute('disabled')).toBe(true)
  })

  it('a blocked camera shows the calm card, and Back to the other ways returns', async () => {
    const user = userEvent.setup()
    const dialog = open({ getCamera: () => Promise.reject(new Error('NotAllowedError')) })
    await user.click(within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' }))
    expect(await within(dialog).findByText(CAMERA_BLOCKED)).toBeTruthy()
    expect(dialog.textContent).not.toMatch(/NotAllowed|error/i)
    await user.click(within(dialog).getByRole('button', { name: 'Back to the other ways' }))
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
  })

  it('stops the camera when the screen closes', async () => {
    const user = userEvent.setup()
    const camera = fakeCamera()
    const dialog = open({ getCamera: camera.getCamera })
    await user.click(within(dialog).getByRole('button', { name: 'Scan receipts and barcodes' }))
    await act(async () => {})
    await user.click(within(dialog).getByRole('button', { name: 'Back to Fill my shelves' }))
    expect(camera.stop).toHaveBeenCalled()
  })
})

describe('Review', () => {
  it('Tell us opens a mailto: draft with the reference', async () => {
    const user = userEvent.setup()
    const dialog = open({ now: new Set<WiredMethodId>(['paste']) })
    await user.click(within(dialog).getByRole('button', { name: 'Paste or upload orders' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Order text' }), 'Invented order')
    await user.click(within(dialog).getByRole('button', { name: 'Read my orders' }))
    const link = await within(dialog).findByRole('link', { name: 'Tell us' })
    const href = link.getAttribute('href') ?? ''
    expect(href.startsWith('mailto:')).toBe(true)
    expect(decodeURIComponent(href)).toMatch(/Shelfie review feedback \(Ref E-[0-9A-Z]{4}\)/)
  })
})
