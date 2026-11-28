// @vitest-environment jsdom
// The one error screen (design canvas "Error Screens", 28 Nov 2026): a render error and a build
// without Supabase settings both show it. The sleepy jar and one sentence, no wordmark, a way to
// send the details (privacy-safe, error-report.ts) and a reference. No technical text on screen.

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { AuthProvider } from '../../auth/AuthProvider'
import { ConfigurationError } from '../../auth/errors'
import { fakeAuthService } from '../auth/testing/helpers'
import { REF_SHAPE } from '../error-report'
import { ErrorBoundary } from '../ErrorBoundary'
import { clearSteps, recordStep } from '../steps'
import { COPIED_FOR_MS, UNAVAILABLE_MESSAGE, Unavailable } from '../Unavailable'

// An invented address: the real one hasn't been chosen, so the app ships with none.
const SUPPORT = 'help@example.test'

beforeEach(() => clearSteps())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function Broken(): never {
  throw new Error('Invented render failure for person@example.test')
}

function shownRef(): string {
  const ref = screen.getByText(/^Ref E-/).textContent ?? ''
  return ref.replace(/^Ref /, '')
}

function expectPlainScreen() {
  expect(screen.getByRole('heading', { level: 1, name: UNAVAILABLE_MESSAGE })).toBeTruthy()
  // No wordmark, and no "Still not working" line (removed in the design).
  expect(screen.queryByText('Shelfie')).toBeNull()
  const text = document.body.textContent ?? ''
  expect(text).not.toMatch(/Still not working/i)
  expect(text).not.toMatch(/VITE_|supabase|claude|Invented render failure|example\.test/i)
  expect(shownRef()).toMatch(REF_SHAPE)
}

describe('the error screen', () => {
  it('the error boundary shows it when rendering throws, and logs the error with the ref', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    expectPlainScreen()
    const ours = errors.mock.calls.find((call) => String(call[0]).startsWith('[Shelfie] Ref '))
    expect(ours?.[0]).toBe(`[Shelfie] Ref ${shownRef()}`)
    expect(ours?.[1]).toBeInstanceOf(Error)
  })

  it('the error boundary shows its children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>Invented shelves</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Invented shelves')).toBeTruthy()
  })

  it('App shows it when the build has no Supabase settings', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { service } = fakeAuthService()
    service.getSession.mockRejectedValue(new ConfigurationError('VITE_SUPABASE_URL'))
    render(
      <AuthProvider service={service}>
        <App />
      </AuthProvider>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: UNAVAILABLE_MESSAGE })).toBeTruthy()
    expectPlainScreen()
    expect(String(errors.mock.calls[0]?.[0])).toContain('VITE_SUPABASE_URL')
  })

  it('the email link opens a mailto: with the subject and the ref', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<Unavailable kind="crash" error={new Error('boom')} supportEmail={SUPPORT} />)
    const link = screen.getByRole('link', { name: 'Email us the details' })
    const href = link.getAttribute('href') ?? ''
    expect(href.startsWith(`mailto:${SUPPORT}?`)).toBe(true)
    const params = new URLSearchParams(href.split('?')[1])
    expect(params.get('subject')).toBe(`Shelfie can't start (Ref ${shownRef()})`)
    expect(params.get('body')).toContain(`Ref: ${shownRef()}`)
    expect(screen.getByText(/Opens your email app with details of the problem/)).toBeTruthy()
  })

  it('hides the email button while no support address is set, and Copy still works', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<Unavailable kind="settings" supportEmail="" />)
    expect(screen.queryByRole('link', { name: 'Email us the details' })).toBeNull()
    expect(screen.queryByText(/Opens your email app/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Copy the details instead' })).toBeTruthy()
  })

  it('Copy writes the same details as the email and says Copied for 2 seconds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    recordStep('Shelves')
    recordStep('Item details')
    const writeClipboard = vi.fn(async () => {})
    render(
      <Unavailable
        kind="crash"
        error={new Error('boom')}
        supportEmail={SUPPORT}
        writeClipboard={writeClipboard}
      />,
    )
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Copy the details instead' }))
    await act(async () => {})
    const copied = String((writeClipboard.mock.calls[0] as unknown[] | undefined)?.[0] ?? '')
    const body =
      new URLSearchParams(
        (
          screen.getByRole('link', { name: 'Email us the details' }).getAttribute('href') ?? ''
        ).split('?')[1],
      ).get('body') ?? ''
    expect(copied.startsWith('Details for the Shelfie team (please keep):')).toBe(true)
    expect(body.endsWith(copied)).toBe(true)
    expect(copied).toContain('Last steps: Shelves · Item details')
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Copied')
    act(() => vi.advanceTimersByTime(COPIED_FOR_MS))
    expect(status.textContent).toBe('')
  })

  it('says how to send the details when copying fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <Unavailable
        kind="settings"
        writeClipboard={async () => {
          throw new Error('denied')
        }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Copy the details instead' }))
    await act(async () => {})
    expect(screen.getByRole('status').textContent).toBe("Couldn't copy. Use Email us the details.")
  })

  it('keeps the same ref when it draws again', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(<Unavailable kind="settings" />)
    const first = shownRef()
    rerender(<Unavailable kind="settings" />)
    expect(shownRef()).toBe(first)
  })
})
