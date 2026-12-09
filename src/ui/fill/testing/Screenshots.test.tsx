// @vitest-environment jsdom
// Upload screenshots, web and phone, with a fake prepare (no canvas) and a fake reader (no
// network). Invented file names and products only.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Prepare } from '../../../lib/ai-import/images'
import type { ReadResult, ReadScreenshot } from '../../../lib/ai-import/read'
import { createMemoryItemRepository } from '../../../storage/memory-repository'
import { setWide } from '../../auth/testing/helpers'
import { FillDialog } from '../FillDialog'
import { SHOTS_PRIVACY, SHOTS_TIP, SHOTS_TITLE } from '../ScreenshotsScreens'
import { NO_ITEMS } from '../screenshots'

afterEach(() => setWide(false))

const png = (name: string) => new File(['invented'], name, { type: 'image/png' })

/** Prepares every file except those named *.txt (not an image). */
const prepare: Prepare = vi.fn(async (file: File) =>
  file.name.endsWith('.txt')
    ? { ok: false as const, error: 'not_an_image' as const }
    : {
        ok: true as const,
        picture: {
          jpeg: new Blob(['jpeg'], { type: 'image/jpeg' }),
          width: 10,
          height: 20,
          thumb: null,
        },
      },
)

const toner: ReadResult = {
  ok: true,
  items: [{ name: 'Rice Water Toner', brand: 'Fernleaf', size: '200 ml', count: 1 }],
}
const soap: ReadResult = {
  ok: true,
  items: [{ name: 'Oat Shampoo', brand: 'Little Hill', size: '250 ml', count: 2 }],
}

function open(wide: boolean, answers: ReadResult[]) {
  setWide(wide)
  const queue = [...answers]
  const readScreenshot: ReadScreenshot = vi.fn(async () => {
    const next = queue.shift()
    if (!next) throw new Error('unexpected read')
    return next
  })
  render(
    <FillDialog
      repository={createMemoryItemRepository({ now: () => '2026-12-09T09:00:00.000Z' })}
      items={[]}
      householdId="household-example"
      today="2026-12-09"
      onClose={() => {}}
      onAddEach={() => {}}
      nowMethods={new Set()}
      scanner={null}
      prepareScreenshot={prepare}
      readScreenshot={readScreenshot}
    />,
  )
  return {
    dialog: screen.getByRole('dialog', { name: 'Fill my shelves' }),
    readScreenshot,
    user: userEvent.setup(),
  }
}

const fileInput = (dialog: HTMLElement) => {
  const input = dialog.querySelector<HTMLInputElement>('input[type=file]')
  if (!input) throw new Error('no file input')
  return input
}

describe('Upload screenshots on the web', () => {
  async function openScreen(answers: ReadResult[]) {
    const view = open(true, answers)
    await view.user.click(within(view.dialog).getByRole('checkbox', { name: 'Upload screenshots' }))
    await view.user.click(within(view.dialog).getByRole('button', { name: 'Continue' }))
    return view
  }

  it('shows the design: the bubble, the drop zone, PNG or JPG only', async () => {
    const { dialog } = await openScreen([])
    expect(within(dialog).getByRole('heading', { name: SHOTS_TITLE })).toBe(document.activeElement)
    expect(within(dialog).getByText(SHOTS_TIP)).toBeTruthy()
    expect(within(dialog).getByText(SHOTS_PRIVACY)).toBeTruthy()
    expect(fileInput(dialog).accept).toBe('image/png,image/jpeg,image/webp')
    expect(fileInput(dialog).multiple).toBe(true)
    const read = within(dialog).getByRole('button', { name: 'Read screenshots' })
    expect((read as HTMLButtonElement).disabled).toBe(true)
  })

  it('reads each picture, one request each, then opens Review with all the items', async () => {
    const { dialog, user, readScreenshot } = await openScreen([toner, soap])
    await user.upload(fileInput(dialog), [png('one.png'), png('two.png')])
    const list = within(dialog).getByRole('list', { name: 'Screenshots to read' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    await user.click(within(dialog).getByRole('button', { name: 'Read 2 screenshots' }))
    expect(await within(dialog).findByRole('heading', { name: 'Review 2 Items' })).toBeTruthy()
    expect(readScreenshot).toHaveBeenCalledTimes(2)
  })

  it('leaves out what is not a PNG or JPG, and keeps ten at most', async () => {
    const { dialog } = await openScreen([])
    // A dropped or mislabelled file isn't filtered by the picker: the app checks it itself.
    const user = userEvent.setup({ applyAccept: false })
    await user.upload(fileInput(dialog), [png('one.png'), new File(['x'], 'notes.txt')])
    expect(
      within(dialog).getByText("1 file wasn't a PNG or JPG screenshot, so I left it out."),
    ).toBeTruthy()
    await user.upload(
      fileInput(dialog),
      Array.from({ length: 12 }, (_, i) => png(`shot-${i}.png`)),
    )
    const list = within(dialog).getByRole('list', { name: 'Screenshots to read' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
    expect(within(dialog).getByText('Up to 10 screenshots at a time.')).toBeTruthy()
  })

  it('a failed read keeps the pictures; Read again sends only the ones not read yet', async () => {
    const { dialog, user, readScreenshot } = await openScreen([
      toner,
      { ok: false, error: 'network' },
      soap,
    ])
    await user.upload(fileInput(dialog), [png('one.png'), png('two.png')])
    await user.click(within(dialog).getByRole('button', { name: 'Read 2 screenshots' }))
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(
      /Couldn't reach Shelfie.*Your screenshots are still here\./,
    )
    const list = within(dialog).getByRole('list', { name: 'Screenshots to read' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText(/Screenshot 1, read: 1 items/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Read 2 screenshots' }))
    expect(await within(dialog).findByRole('heading', { name: 'Review 2 Items' })).toBeTruthy()
    expect(readScreenshot).toHaveBeenCalledTimes(3)
  })

  it('says so calmly when no items were found, and keeps the pictures', async () => {
    const { dialog, user } = await openScreen([{ ok: true, items: [] }])
    await user.upload(fileInput(dialog), [png('one.png')])
    await user.click(within(dialog).getByRole('button', { name: 'Read 1 screenshot' }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(NO_ITEMS)
    expect(within(dialog).getByRole('button', { name: 'Remove screenshot 1' })).toBeTruthy()
  })

  it('a removed picture is gone', async () => {
    const { dialog, user } = await openScreen([])
    await user.upload(fileInput(dialog), [png('one.png'), png('two.png')])
    await user.click(within(dialog).getByRole('button', { name: 'Remove screenshot 1' }))
    expect(within(dialog).getByRole('button', { name: 'Read 1 screenshot' })).toBeTruthy()
  })
})

describe('Upload screenshots on the phone', () => {
  it('opens from its card, with Upload from Photos, the two lines and Read at the bottom', async () => {
    const { dialog, user } = open(false, [toner])
    await user.click(within(dialog).getByRole('button', { name: 'Upload screenshots' }))
    expect(within(dialog).getByRole('heading', { name: SHOTS_TITLE })).toBe(document.activeElement)
    expect(within(dialog).getByRole('button', { name: /Upload from Photos/ })).toBeTruthy()
    expect(within(dialog).getByText(SHOTS_TIP)).toBeTruthy()
    expect(within(dialog).getByText(SHOTS_PRIVACY)).toBeTruthy()
    const nav = within(dialog).getByRole('navigation', { name: 'Import method' })
    expect(within(nav).getAllByRole('button')).toHaveLength(6)
    expect(
      within(nav).getByRole('button', { name: 'Email, Planned' }).getAttribute('aria-disabled'),
    ).toBe('true')

    await user.upload(fileInput(dialog), [png('one.png')])
    await user.click(within(dialog).getByRole('button', { name: 'Read 1 screenshot' }))
    expect(await within(dialog).findByRole('heading', { name: 'Review 1 item' })).toBeTruthy()
  })

  it('Back returns to Choose a method', async () => {
    const { dialog, user } = open(false, [])
    await user.click(within(dialog).getByRole('button', { name: 'Upload screenshots' }))
    await user.click(within(dialog).getByRole('button', { name: 'Back to Choose a method' }))
    expect(within(dialog).getByText('How do you want to fill your shelves?')).toBeTruthy()
  })
})
