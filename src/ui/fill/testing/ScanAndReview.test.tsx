// @vitest-environment jsdom
// Scan (phone app) with the fake scanner, and Review's Tell us. No real camera, network or
// storage: invented barcodes and products only.

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BarcodeLookupChoice } from '../../../domain/user'
import type { LookupResult } from '../../../lib/barcode/lookup'
import { createFakeScanner, type FakeScanner } from '../../../lib/scanner/fake'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { FillDialog } from '../FillDialog'
import type { WiredMethodId } from '../import-methods'
import { CAMERA_NEEDED, LOOKUP_QUESTION, SCAN_TIP } from '../ScanStep'

const GEL = '4006381333931'
const TONER = '036000291452'

afterEach(() => {
  setWide(false)
  vi.restoreAllMocks()
})

function memorySettings(choice: BarcodeLookupChoice = 'on', tipDismissed = false) {
  let prefs = {
    theme: 'system' as const,
    scanTipDismissed: tipDismissed,
    barcodeLookup: choice,
  }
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

const found = (name: string): LookupResult => ({
  status: 'found',
  name,
  source: 'beauty',
  category: { category: 'skincare', group: 'Step 2 · Water Cleanser', sure: true },
})

function open({
  scanner = createFakeScanner(),
  settings = memorySettings(),
  lookup = vi.fn(async (code: string) =>
    found(code === GEL ? 'Invented Gel Cleanser' : 'Invented Toner'),
  ),
  now = new Set<WiredMethodId>(['scan']),
}: {
  scanner?: FakeScanner
  settings?: ReturnType<typeof memorySettings>
  lookup?: (code: string) => Promise<LookupResult>
  now?: ReadonlySet<WiredMethodId>
} = {}) {
  const view = render(
    <FillDialog
      repository={createMemoryItemRepository({ now: () => '2026-11-28T09:00:00.000Z' })}
      settings={settings as never}
      items={[]}
      householdId="household-example"
      today="2026-11-28"
      onClose={() => {}}
      onAddEach={() => {}}
      nowMethods={now}
      scanner={scanner}
      lookup={lookup}
    />,
  )
  return {
    dialog: screen.getByRole('dialog', { name: 'Fill my shelves' }),
    scanner,
    settings,
    lookup,
    view,
  }
}

async function openScan(dialog: HTMLElement) {
  const user = userEvent.setup()
  await user.click(
    await within(dialog).findByRole('button', { name: 'Scan receipts and barcodes' }),
  )
  return user
}

describe('Scan in the phone app', () => {
  it('asks about online lookup first, and saves either answer', async () => {
    for (const [button, saved] of [
      ['Yes, look up barcodes', 'on'],
      ["No, I'll type names", 'off'],
    ] as const) {
      const { dialog, settings, scanner, view } = open({ settings: memorySettings('ask') })
      const user = await openScan(dialog)
      expect(await within(dialog).findByText(LOOKUP_QUESTION)).toBeTruthy()
      expect(scanner.running).toBe(false) // the camera waits for the answer
      await user.click(within(dialog).getByRole('button', { name: button }))
      expect(settings.updateUserPrefs).toHaveBeenCalledWith({ barcodeLookup: saved })
      await act(async () => {})
      expect(scanner.running).toBe(true)
      view.unmount()
    }
  })

  it('a refused camera shows the calm screen, without asking again', async () => {
    const scanner = createFakeScanner({ permission: 'prompt', answer: 'denied' })
    const { dialog } = open({ scanner })
    const user = await openScan(dialog)
    expect(await within(dialog).findByText(CAMERA_NEEDED)).toBeTruthy()
    expect(scanner.requests).toBe(1)
    await user.click(within(dialog).getByRole('button', { name: 'Open Settings' }))
    expect(scanner.settingsOpened).toBe(1)
    await user.click(within(dialog).getByRole('button', { name: 'Add items another way' }))
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
  })

  it('shows the tip once; "?" brings it back', async () => {
    const { dialog, settings } = open()
    const user = await openScan(dialog)
    expect(await within(dialog).findByText(SCAN_TIP)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Got it' }))
    expect(within(dialog).queryByText(SCAN_TIP)).toBeNull()
    expect(settings.updateUserPrefs).toHaveBeenCalledWith({ scanTipDismissed: true })
    await user.click(within(dialog).getByRole('button', { name: 'Show the scanning tip' }))
    expect(within(dialog).getByText(SCAN_TIP)).toBeTruthy()
  })

  it('Receipt is disabled and the shutter does nothing (barcodes are read automatically)', async () => {
    const { dialog } = open()
    await openScan(dialog)
    const receipt = await within(dialog).findByRole('radio', { name: 'Receipt, Planned' })
    expect((receipt as HTMLInputElement).disabled).toBe(true)
    expect(
      (within(dialog).getByRole('radio', { name: 'Barcode' }) as HTMLInputElement).checked,
    ).toBe(true)
    expect(
      within(dialog)
        .getByRole('button', { name: 'Take picture (for receipts, planned)' })
        .hasAttribute('disabled'),
    ).toBe(true)
  })

  it('two different barcodes are "2 scanned", announced with the name', async () => {
    const { dialog, scanner } = open()
    await openScan(dialog)
    await act(async () => {})
    act(() => scanner.emit(GEL))
    act(() => scanner.emit(TONER))
    await act(async () => {})
    expect(within(dialog).getByText('2 scanned')).toBeTruthy()
    expect(within(dialog).getByText('Scanned Invented Toner, 2 scanned')).toBeTruthy()
  })

  it('the same barcode again adds 1 to its row; within 2 seconds it is ignored', async () => {
    let clock = 0
    const { dialog, scanner } = open()
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    const user = await openScan(dialog)
    await act(async () => {})
    act(() => scanner.emit(GEL))
    clock += 500
    act(() => scanner.emit(GEL)) // ignored: within 2 seconds
    clock += 3000
    act(() => scanner.emit(GEL))
    await act(async () => {})
    expect(within(dialog).getByText('2 scanned')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    await user.click(within(dialog).getByRole('tab', { name: /^All/ }))
    expect(within(dialog).getAllByRole('button', { name: /^Edit details of/ })).toHaveLength(1)
    expect(within(dialog).getByText(/2 bought/)).toBeTruthy()
  })

  it('Done is off until a scan, then passes the rows to Review', async () => {
    const { dialog, scanner } = open()
    const user = await openScan(dialog)
    await act(async () => {})
    const done = within(dialog).getByRole('button', { name: 'Done' })
    expect(done.hasAttribute('disabled')).toBe(true)
    act(() => scanner.emit(GEL))
    await act(async () => {})
    await user.click(done)
    expect(await within(dialog).findByRole('heading', { name: /Review 1 item/i })).toBeTruthy()
    await user.click(within(dialog).getByRole('tab', { name: /^All/ }))
    expect(within(dialog).getByText('Invented Gel Cleanser')).toBeTruthy()
    expect(scanner.running).toBe(false)
  })

  it('with lookups off, a scan is a flagged row named by its barcode, and nothing is looked up', async () => {
    const lookup = vi.fn(async () => found('Should not be used'))
    const { dialog, scanner } = open({ settings: memorySettings('off'), lookup })
    const user = await openScan(dialog)
    await act(async () => {})
    act(() => scanner.emit(GEL))
    await act(async () => {})
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(lookup).not.toHaveBeenCalled()
    // Flagged: it is in "To check".
    expect(within(dialog).getByRole('tab', { name: 'To check · 1' })).toBeTruthy()
    expect(within(dialog).getByText(`Barcode ${GEL}`)).toBeTruthy()
  })

  it('stops the scanner on back and on unmount', async () => {
    const { dialog, scanner, view } = open()
    const user = await openScan(dialog)
    await act(async () => {})
    expect(scanner.running).toBe(true)
    await user.click(within(dialog).getByRole('button', { name: 'Back to Fill my shelves' }))
    expect(scanner.running).toBe(false)
    await openScan(dialog)
    await act(async () => {})
    expect(scanner.running).toBe(true)
    view.unmount()
    expect(scanner.running).toBe(false)
  })
})

describe('Review', () => {
  it('Tell us opens a mailto: draft with the reference', async () => {
    const user = userEvent.setup()
    const { dialog } = open({ now: new Set<WiredMethodId>(['paste']) })
    await user.click(within(dialog).getByRole('button', { name: 'Paste or upload orders' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Order text' }), 'Invented order')
    await user.click(within(dialog).getByRole('button', { name: 'Read my orders' }))
    const link = await within(dialog).findByRole('link', { name: 'Tell us' })
    const href = link.getAttribute('href') ?? ''
    expect(href.startsWith('mailto:')).toBe(true)
    expect(decodeURIComponent(href)).toMatch(/Shelfie review feedback \(Ref E-[0-9A-Z]{4}\)/)
  })
})
