// Upload screenshots' state, shared by the web and phone screens and held by FillDialog, so it
// survives a switch between methods. Pictures are prepared as they are chosen (type check, scaled
// down, re-saved as JPEG: src/lib/ai-import/images.ts) and stay in memory only. Read sends them
// one at a time and remembers each one's items, so after an error the pictures stay and Read
// again sends only the ones not read yet. When every picture is read, the items go to Review and
// the pictures are dropped. Nothing about the pictures or the replies is logged.

import { useEffect, useRef, useState } from 'react'
import type { IsoDate } from '../../domain/dates'
import { MAX_SCREENSHOTS, type Prepare, type PreparedScreenshot } from '../../lib/ai-import/images'
import { rowsFromItems, type ImportItem } from '../../lib/ai-import/items'
import type { ReadResult, ReadScreenshot } from '../../lib/ai-import/read'

export interface Picture extends PreparedScreenshot {
  key: string
  /** Its items, once read. */
  items?: ImportItem[]
}

export interface Screenshots {
  pictures: readonly Picture[]
  /** About the last files chosen: what was left out and why. */
  note: string
  /** The last Read's problem, calm, with the pictures kept. */
  error: string
  /** "Getting screenshot 2 of 6 ready…" while preparing, "Reading screenshot 2 of 3…" while reading. */
  progress: string
  reading: boolean
  /** Preparing or reading: Read, the picker and the × buttons wait. */
  busy: boolean
  add: (files: readonly File[]) => Promise<void>
  remove: (key: string) => void
  read: () => Promise<void>
  clear: () => void
}

/** The line shown when reading stops, keeping the pictures for another try. */
export function readErrorText(result: Extract<ReadResult, { ok: false }>, number: number): string {
  switch (result.error) {
    case 'rate_limited':
      return `Shelfie is busy reading screenshots. Try again in ${
        result.retryAfterSeconds !== undefined && result.retryAfterSeconds < 120
          ? `${result.retryAfterSeconds} seconds`
          : 'a little while'
      }. Your screenshots are still here.`
    case 'unreadable':
      return `I couldn't read screenshot ${number}. Try a clearer one, or remove it and read the rest.`
    case 'unavailable':
      return "Reading screenshots isn't working right now. Try again later. Your screenshots are still here."
    case 'network':
      return "Couldn't reach Shelfie. Check your connection and press Read again. Your screenshots are still here."
    default:
      return `Something went wrong with screenshot ${number}. Press Read to try again. Your screenshots are still here.`
  }
}

export const NO_ITEMS =
  "I couldn't find any items in those screenshots. Try screenshots that show the item names, or add the items another way."

function leftOutNote(counts: { type: number; open: number; extra: number }): string {
  const parts: string[] = []
  if (counts.type > 0) {
    parts.push(
      `${counts.type} file${counts.type === 1 ? " wasn't a PNG or JPG" : "s weren't PNG or JPG"} screenshot${counts.type === 1 ? '' : 's'}, so I left ${counts.type === 1 ? 'it' : 'them'} out.`,
    )
  }
  if (counts.open > 0) {
    parts.push(
      `${counts.open} picture${counts.open === 1 ? " couldn't" : "s couldn't"} be opened, so I left ${counts.open === 1 ? 'it' : 'them'} out.`,
    )
  }
  if (counts.extra > 0) parts.push(`Up to ${MAX_SCREENSHOTS} screenshots at a time.`)
  return parts.join(' ')
}

function release(picture: Picture) {
  picture.thumb?.close()
}

export function useScreenshots({
  prepare,
  readOne,
  today,
  onRows,
}: {
  prepare: Prepare
  readOne: ReadScreenshot
  today: IsoDate
  /** All the pictures' items, as raw rows for Review. */
  onRows: (rows: Record<string, unknown>[]) => void
}): Screenshots {
  const [pictures, setPictures] = useState<Picture[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [reading, setReading] = useState(false)
  const [preparing, setPreparing] = useState(false)
  // The latest pictures, for the reading loop between renders.
  const current = useRef<Picture[]>([])
  const nextKey = useRef(0)
  const set = (next: Picture[]) => {
    current.current = next
    setPictures(next)
  }

  // Let the thumbnails go when the dialog closes.
  useEffect(() => () => current.current.forEach(release), [])

  // Each picture shows as soon as it is ready, with a line saying how far along it is.
  const add = async (files: readonly File[]) => {
    if (reading || preparing) return
    setError('')
    setNote('')
    const room = MAX_SCREENSHOTS - current.current.length
    const counts = { type: 0, open: 0, extra: Math.max(0, files.length - room) }
    const chosen = files.slice(0, Math.max(0, room))
    setPreparing(true)
    try {
      for (const [index, file] of chosen.entries()) {
        if (chosen.length > 1) {
          setProgress(`Getting screenshot ${index + 1} of ${chosen.length} ready…`)
        }
        const result = await prepare(file)
        if (result.ok) {
          set([...current.current, { ...result.picture, key: `shot-${nextKey.current++}` }])
        } else if (result.error === 'not_an_image') counts.type += 1
        else counts.open += 1
      }
    } finally {
      setProgress('')
      setPreparing(false)
      setNote(leftOutNote(counts))
    }
  }

  const remove = (key: string) => {
    const gone = current.current.find((picture) => picture.key === key)
    if (gone) release(gone)
    set(current.current.filter((picture) => picture.key !== key))
    setError('')
  }

  const clear = () => {
    current.current.forEach(release)
    set([])
    setNote('')
    setError('')
    setProgress('')
  }

  const read = async () => {
    if (reading || preparing || current.current.length === 0) return
    setReading(true)
    setError('')
    setNote('')
    try {
      const total = current.current.length
      for (let index = 0; index < total; index += 1) {
        const picture = current.current[index]
        if (!picture || picture.items) continue
        setProgress(`Reading screenshot ${index + 1} of ${total}…`)
        const result = await readOne(picture.jpeg)
        if (!result.ok) {
          setError(readErrorText(result, index + 1))
          return
        }
        set(
          current.current.map((other) =>
            other.key === picture.key ? { ...other, items: result.items } : other,
          ),
        )
      }
      const items = current.current.flatMap((picture) => picture.items ?? [])
      if (items.length === 0) {
        setError(NO_ITEMS)
        return
      }
      // Read: the items go on to Review, and the pictures are dropped.
      current.current.forEach(release)
      set([])
      onRows(rowsFromItems(items, today))
    } finally {
      setProgress('')
      setReading(false)
    }
  }

  return {
    pictures,
    note,
    error,
    progress,
    reading,
    busy: reading || preparing,
    add,
    remove,
    read,
    clear,
  }
}
