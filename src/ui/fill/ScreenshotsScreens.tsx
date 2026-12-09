// Upload screenshots (design 2c, 8 Dec 2026), web and phone, both working on the same state
// (screenshots.ts). Choosing files prepares each picture on the device (type check, scaled down,
// re-saved as JPEG); Read sends them, one per request, to Shelfie's ai-import function. Errors are
// calm and keep the pictures for another try. Thumbnails are drawn on canvases from in-memory
// bitmaps: no image URL, nothing written anywhere.
// - Web: the title and lines in the jar's bubble, the method row, a drop zone with Choose files,
//   "N screenshots" with a thumbnail grid (each with ×), and "Read N screenshots".
// - Phone: the method row, "Upload from Photos" (the phone's photo picker), the thumbnails, the tip
//   and privacy lines, and "Read N screenshots" kept in view at the bottom.

import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { Button, DropZone, FileTrigger, Text, type DropItem } from 'react-aria-components'
import { ACCEPTED_TYPES } from '../../lib/ai-import/images'
import { BUTTON, FOCUS } from '../fields'
import {
  Icon,
  ImportScreen,
  JarBubble,
  MainAction,
  MethodRow,
  PANEL,
  PhoneMethodRow,
  PrivacyNote,
  SECONDARY_LG,
} from './ImportLayout'
import type { ImportMethod, ImportMethodId } from './import-methods'
import type { Picture, Screenshots } from './screenshots'

export const SHOTS_TITLE = 'Upload screenshots of your orders.'
export const SHOTS_TIP =
  'Best: screenshots that show item names and quantities. Crop out addresses and card numbers.'
export const SHOTS_PRIVACY =
  'Your screenshots are sent to Shelfie to be read. Shelfie keeps only the items it finds, not the pictures.'

const ACCEPT = [...ACCEPTED_TYPES]

export function readLabel(count: number): string {
  return count === 0 ? 'Read screenshots' : `Read ${count} screenshot${count === 1 ? '' : 's'}`
}

/** A picture's thumbnail, drawn from its in-memory bitmap. */
function Thumb({ picture }: { picture: Picture }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const thumb = picture.thumb
    const element = canvas.current
    if (!thumb || !element) return
    element.width = thumb.width
    element.height = thumb.height
    element.getContext('2d')?.drawImage(thumb, 0, 0)
  }, [picture.thumb])
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="absolute inset-0 size-full rounded-xl object-cover object-top"
    />
  )
}

function ThumbGrid({ shots, columns }: { shots: Screenshots; columns: string }) {
  return (
    <ul
      aria-label="Screenshots to read"
      className={`m-0 grid list-none gap-3 p-0 pt-2 pr-2 ${columns}`}
    >
      {shots.pictures.map((picture, index) => (
        <li
          key={picture.key}
          className="relative aspect-[9/16] rounded-xl border border-ink/15 bg-ink/6"
        >
          <Thumb picture={picture} />
          <span className="sr-only">
            Screenshot {index + 1}
            {picture.items ? `, read: ${picture.items.length} items` : ''}
          </span>
          {picture.items && (
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-accent text-surface"
            >
              <Icon name="check" size={14} />
            </span>
          )}
          <Button
            aria-label={`Remove screenshot ${index + 1}`}
            isDisabled={shots.busy}
            onPress={() => shots.remove(picture.key)}
            className={`absolute -top-4 -right-4 grid size-[44px] place-items-center rounded-full data-disabled:opacity-50 ${FOCUS}`}
          >
            <span className="grid size-7 place-items-center rounded-full border-2 border-surface bg-ink text-surface">
              <Icon name="close" size={14} />
            </span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** What was left out of the last choice, the progress, and the last error. */
function Messages({ shots }: { shots: Screenshots }) {
  return (
    <>
      <p aria-live="polite" className="m-0 text-[13px] text-muted empty:hidden">
        {shots.note}
      </p>
      <p aria-live="polite" className="m-0 text-sm font-semibold text-ink empty:hidden">
        {shots.progress}
      </p>
      {shots.error && (
        <p role="alert" className="m-0 text-sm font-semibold text-danger">
          {shots.error}
        </p>
      )}
    </>
  )
}

function Picker({ shots, children }: { shots: Screenshots; children: ReactNode }) {
  return (
    <FileTrigger
      acceptedFileTypes={ACCEPT}
      allowsMultiple
      onSelect={(list) => {
        if (list) void shots.add([...list])
      }}
    >
      {children}
    </FileTrigger>
  )
}

export function WebScreenshotsScreen({
  methods,
  headingRef,
  shots,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  headingRef: RefObject<HTMLHeadingElement | null>
  shots: Screenshots
  onChoose: (id: ImportMethodId) => void
}) {
  const fromDrop = async (items: readonly DropItem[]) => {
    const files = await Promise.all(
      items.flatMap((item) => (item.kind === 'file' ? [item.getFile()] : [])),
    )
    await shots.add(files)
  }
  const count = shots.pictures.length
  return (
    <ImportScreen
      bubble={
        <JarBubble
          title={SHOTS_TITLE}
          lines={SHOTS_TIP}
          note={SHOTS_PRIVACY}
          headingRef={headingRef}
        />
      }
      row={<MethodRow methods={methods} current="screenshots" onChoose={onChoose} />}
    >
      <section className={PANEL}>
        <DropZone
          aria-label="Drop screenshots here"
          getDropOperation={(types) =>
            ACCEPT.some((type) => types.has(type)) || types.has('Files') ? 'copy' : 'cancel'
          }
          onDrop={(event) => void fromDrop(event.items)}
          className={({ isDropTarget }) =>
            `flex flex-col items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-accent p-7 text-center ${
              isDropTarget ? 'bg-accent/12' : 'bg-accent/6'
            } ${FOCUS}`
          }
        >
          <span className="flex text-accent">
            <Icon name="image" size={34} />
          </span>
          <Text slot="label" className="text-[17px] leading-[1.2] font-semibold">
            Drop screenshots here
          </Text>
          <span className="text-sm leading-[1.3] text-muted">or</span>
          <Picker shots={shots}>
            <Button isDisabled={shots.busy} className={SECONDARY_LG}>
              Choose files
            </Button>
          </Picker>
          <span className="text-[13px] leading-[1.3] text-muted">
            PNG or JPG, up to 10 at a time
          </span>
        </DropZone>
        {count > 0 && (
          <>
            <b className="text-[15px] leading-[1.2] font-semibold">
              {count} screenshot{count === 1 ? '' : 's'}
            </b>
            <ThumbGrid shots={shots} columns="grid-cols-4 lg:grid-cols-6" />
          </>
        )}
        <Messages shots={shots} />
      </section>
      <MainAction
        label={readLabel(count)}
        onPress={() => void shots.read()}
        isDisabled={count === 0 || shots.busy}
      />
    </ImportScreen>
  )
}

export function PhoneScreenshotsScreen({
  methods,
  headingRef,
  shots,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  headingRef: RefObject<HTMLHeadingElement | null>
  shots: Screenshots
  onChoose: (id: ImportMethodId) => void
}) {
  const count = shots.pictures.length
  return (
    <div className="flex flex-1 flex-col gap-3">
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        {SHOTS_TITLE}
      </h2>
      <PhoneMethodRow methods={methods} current="screenshots" onChoose={onChoose} />
      <section className={PANEL}>
        <Picker shots={shots}>
          <Button
            isDisabled={shots.busy}
            className={`flex min-h-[44px] flex-col items-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-accent bg-accent/6 px-4 py-6 text-center data-disabled:opacity-50 ${FOCUS}`}
          >
            <span className="flex text-accent">
              <Icon name="image" size={28} />
            </span>
            <span className="text-[17px] leading-[1.2] font-semibold text-accent">
              Upload from Photos
            </span>
            <span className="text-sm text-muted">Choose one or more screenshots</span>
          </Button>
        </Picker>
        {count > 0 && (
          <>
            <b className="text-[15px] leading-[1.2] font-semibold">
              {count} screenshot{count === 1 ? '' : 's'}
            </b>
            <ThumbGrid shots={shots} columns="grid-cols-3" />
          </>
        )}
        <PrivacyNote>{SHOTS_TIP}</PrivacyNote>
        <PrivacyNote>{SHOTS_PRIVACY}</PrivacyNote>
        <Messages shots={shots} />
      </section>
      {/* Kept in view at the bottom of the scrolling body, over what scrolls behind it. */}
      <div className="sticky bottom-0 -mx-4 mt-auto -mb-4 bg-bg px-4 py-3">
        <Button
          onPress={() => void shots.read()}
          isDisabled={count === 0 || shots.busy}
          className={`${BUTTON} min-h-[52px] w-full border-accent bg-accent text-base text-surface hover:opacity-90 data-disabled:opacity-50`}
        >
          {readLabel(count)}
        </Button>
      </div>
    </div>
  )
}
