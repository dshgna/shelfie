import { describe, expect, it } from 'vitest'
import {
  DETAILS_FOOTER,
  MAX_MAILTO_LENGTH,
  REF_ALPHABET,
  REF_SHAPE,
  buildDetails,
  componentPath,
  describeUserAgent,
  formatTime,
  mailtoHref,
  makeRef,
  reportFor,
  scrubMessage,
  type ReportEnvironment,
} from '../error-report'

// Invented values only.
const ENV: ReportEnvironment = {
  version: '1.2.3',
  native: false,
  platform: 'web',
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
}
const NOW = new Date(Date.UTC(2026, 10, 28, 9, 5))
const STACK = `
    at Broken (https://homeshelfie.com/app/assets/index-abc.js:1:2)
    at ItemRow (https://homeshelfie.com/app/assets/index-abc.js:3:4)
    at Shelves (https://homeshelfie.com/app/assets/index-abc.js:5:6)
    at AppShell (https://homeshelfie.com/app/assets/index-abc.js:7:8)`

describe('makeRef', () => {
  it('is E- and 4 Crockford base32 characters', () => {
    for (let i = 0; i < 200; i += 1) expect(makeRef()).toMatch(REF_SHAPE)
  })

  it('never uses I, L, O or U, and can use every other character', () => {
    expect(REF_ALPHABET).toHaveLength(32)
    expect(REF_ALPHABET).not.toMatch(/[ILOU]/)
    const seen = new Set<string>()
    for (let byte = 0; byte < 256; byte += 1) {
      seen.add(makeRef((bytes) => bytes.fill(byte)).charAt(2))
    }
    expect([...seen].sort().join('')).toBe([...REF_ALPHABET].sort().join(''))
  })
})

describe('buildDetails', () => {
  it('a crash: every line, in the design order', () => {
    const details = buildDetails({
      ref: 'E-7F3K',
      kind: 'crash',
      error: new TypeError("Cannot read properties of undefined (reading 'quantity')"),
      componentStack: STACK,
      steps: ['Shelves', 'Item details'],
      now: NOW,
      env: ENV,
    })
    expect(details.split('\n')).toEqual([
      'Details for the Shelfie team (please keep):',
      'Ref: E-7F3K',
      'App: Shelfie 1.2.3 (web build)',
      'Device: Web, Chrome 142 on macOS',
      'Time: 28 Nov 2026, 09:05 UTC',
      'Problem: The page failed to draw',
      "Error: TypeError: Cannot read properties of undefined (reading 'quantity')",
      'Where: Shelves > ItemRow > Broken',
      'Last steps: Shelves · Item details',
      DETAILS_FOOTER,
    ])
  })

  it('missing settings: no Error or Where line', () => {
    const details = buildDetails({
      ref: 'E-7F3K',
      kind: 'settings',
      steps: [],
      now: NOW,
      env: {
        ...ENV,
        native: true,
        platform: 'ios',
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      },
    })
    expect(details).toContain('App: Shelfie 1.2.3 (native build)')
    expect(details).toContain('Device: iOS, iOS 26.1')
    expect(details).toContain('Problem: This build is missing its settings')
    expect(details).not.toMatch(/^(Error|Where|Last steps):/m)
  })

  it('keeps at most the last 5 steps', () => {
    const details = buildDetails({
      ref: 'E-7F3K',
      kind: 'settings',
      steps: ['Sign in', 'Shelves', 'Shopping', 'Shelves', 'Fill My Shelves', 'Review'],
      now: NOW,
      env: ENV,
    })
    expect(details).toContain('Last steps: Shelves · Shopping · Shelves · Fill My Shelves · Review')
  })

  it('cuts the error message at 200 characters', () => {
    const details = buildDetails({
      ref: 'E-7F3K',
      kind: 'crash',
      error: new Error('x'.repeat(500)),
      steps: [],
      now: NOW,
      env: ENV,
    })
    const line = details.split('\n').find((l) => l.startsWith('Error: Error: ')) ?? ''
    expect(line.length - 'Error: Error: '.length).toBeLessThanOrEqual(200)
  })
})

describe('privacy', () => {
  it('never includes an email address, a URL or a query string from the error message', () => {
    const error = new Error(
      'Failed for person@example.test at https://e2e-fake.supabase.co/rest/v1/items?select=name&id=eq.42 and www.example.test/a and /app/?code=abc#access_token=xyz',
    )
    const { details, href } = reportFor(
      { ref: 'E-7F3K', kind: 'crash', error, componentStack: STACK, steps: [], now: NOW, env: ENV },
      'help@example.test',
    )
    for (const text of [details, decodeURIComponent(href.split('?')[1] ?? '')]) {
      expect(text).not.toContain('person@example.test')
      expect(text).not.toContain('example.test/a')
      expect(text).not.toMatch(/supabase|https?:|select=|access_token|code=abc|index-abc/)
    }
    expect(details).toContain(
      'Error: Error: Failed for [email] at [link] and [link] and /app/[link]',
    )
  })

  it('scrubMessage replaces emails, links and query strings', () => {
    expect(scrubMessage('a@b.co then capacitor://localhost/x?y=1 done')).toBe(
      '[email] then [link] done',
    )
  })

  it('a non-error name is not trusted', () => {
    const odd = new Error('boom')
    odd.name = 'person@example.test'
    const details = buildDetails({
      ref: 'E-7F3K',
      kind: 'crash',
      error: odd,
      steps: [],
      now: NOW,
      env: ENV,
    })
    expect(details).toContain('Error: Error: boom')
    expect(details).not.toContain('example.test')
  })
})

describe('the mailto: link', () => {
  it('has the subject with the ref and the details in the body, encoded', () => {
    const href = mailtoHref('Ref: E-7F3K', 'E-7F3K', 'help@example.test')
    expect(href.startsWith('mailto:help@example.test?subject=')).toBe(true)
    const params = new URLSearchParams(href.split('?')[1])
    expect(params.get('subject')).toBe("Shelfie can't start (Ref E-7F3K)")
    expect(params.get('body')).toBe(
      'Hi Shelfie,\n\nWhat were you doing when it stopped? (optional)\n\n\nRef: E-7F3K',
    )
  })

  it('stays under 1,900 characters: the message is trimmed first, then the steps', () => {
    const steps = ['Sign in', 'Shelves', 'Fill My Shelves', 'Review', 'Item details']
    const long = reportFor(
      {
        ref: 'E-7F3K',
        kind: 'crash',
        error: new Error('é'.repeat(5000)),
        componentStack: STACK,
        steps,
        now: NOW,
        env: ENV,
      },
      'help@example.test',
    )
    expect(long.href.length).toBeLessThan(MAX_MAILTO_LENGTH)
    // A short message keeps every step.
    const short = reportFor(
      { ref: 'E-7F3K', kind: 'crash', error: new Error('boom'), steps, now: NOW, env: ENV },
      'help@example.test',
    )
    expect(short.details).toContain(`Last steps: ${steps.join(' · ')}`)
    expect(short.details).toContain('Error: Error: boom')
  })
})

describe('small helpers', () => {
  it('componentPath keeps three component names, innermost last', () => {
    expect(componentPath(STACK)).toBe('Shelves > ItemRow > Broken')
    expect(componentPath('\n    in Broken\n    in div\n    in App')).toBe('App > Broken')
    expect(componentPath(undefined)).toBe('')
  })

  it('describeUserAgent gives a short name', () => {
    expect(describeUserAgent(ENV.userAgent, 'web')).toBe('Chrome 142 on macOS')
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
        'android',
      ),
    ).toBe('Android 15')
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
        'web',
      ),
    ).toBe('Safari 26.1 on macOS')
    expect(describeUserAgent('', 'web')).toBe('unknown')
  })

  it('formatTime is dd Mmm yyyy, HH:mm UTC', () => {
    expect(formatTime(NOW)).toBe('28 Nov 2026, 09:05 UTC')
  })
})
