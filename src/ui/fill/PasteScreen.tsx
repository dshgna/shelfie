// Paste or upload orders, web (design 2b, 8 Dec 2026): a text box for pasted order text, or PDFs
// dropped or chosen (receipts, invoices, order confirmations, up to 10), then "Read my orders".
// The title and instructions are in the jar's bubble; the text box keeps a hidden label. The PDFs
// stay in memory only (File objects held by FillDialog) and are dropped when the dialog closes.
// Reading is still the mock in read-orders.ts, which reads neither the text nor the PDFs.

import { useState, type RefObject } from 'react'
import {
  Button,
  DropZone,
  FileTrigger,
  Label,
  Text,
  TextArea,
  TextField,
  type DropItem,
} from 'react-aria-components'
import { FOCUS } from '../fields'
import {
  Icon,
  ImportScreen,
  JarBubble,
  MainAction,
  MethodRow,
  PANEL,
  PrivacyNote,
  TILE,
} from './ImportLayout'
import type { ImportMethod, ImportMethodId } from './import-methods'

export const PASTE_TITLE = 'Paste or upload your orders.'
export const PASTE_LINE = 'Copy from the item list down. Several orders at once is fine.'
export const PASTE_PRIVACY =
  'Your text and PDFs are sent to Shelfie to be read. Shelfie keeps only the items it finds.'
export const MAX_PDFS = 10

export interface PdfFile {
  key: string
  name: string
  size: number
  file: File
}

/** "120 KB", "1.4 MB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const isPdf = (file: File) =>
  file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

export function PasteScreen({
  methods,
  headingRef,
  text,
  pdfs,
  onText,
  onPdfs,
  onRead,
  onChoose,
}: {
  methods: readonly ImportMethod[]
  headingRef: RefObject<HTMLHeadingElement | null>
  text: string
  pdfs: readonly PdfFile[]
  onText: (text: string) => void
  onPdfs: (pdfs: PdfFile[]) => void
  onRead: () => void
  onChoose: (id: ImportMethodId) => void
}) {
  const [limitNote, setLimitNote] = useState('')

  const addFiles = (files: readonly File[]) => {
    const fresh = files.filter(isPdf).map((file, index) => ({
      key: `${file.name}-${file.size}-${file.lastModified}-${pdfs.length + index}`,
      name: file.name,
      size: file.size,
      file,
    }))
    const all = [...pdfs, ...fresh]
    setLimitNote(all.length > MAX_PDFS ? `Up to ${MAX_PDFS} PDFs, so I kept the first ten.` : '')
    onPdfs(all.slice(0, MAX_PDFS))
  }

  const fromDrop = async (items: readonly DropItem[]) => {
    const files = await Promise.all(
      items.flatMap((item) => (item.kind === 'file' ? [item.getFile()] : [])),
    )
    addFiles(files)
  }

  return (
    <ImportScreen
      bubble={<JarBubble title={PASTE_TITLE} lines={PASTE_LINE} headingRef={headingRef} />}
      row={<MethodRow methods={methods} current="paste" onChoose={onChoose} />}
    >
      <section className={PANEL}>
        <TextField value={text} onChange={onText} className="flex flex-col gap-1.5">
          <Label className="sr-only">Paste or upload your orders</Label>
          <TextArea
            rows={7}
            maxLength={40000}
            placeholder="Paste an order confirmation email, or your order history page"
            className={`w-full resize-y rounded-[14px] border border-edge bg-surface px-3 py-2.5 text-[max(1rem,16px)] leading-[1.45] text-ink ${FOCUS}`}
          />
        </TextField>
        <div
          aria-hidden="true"
          className="flex items-center gap-2.5 text-[13px] leading-none font-semibold text-muted"
        >
          <span className="h-px flex-1 bg-ink/15" />
          or
          <span className="h-px flex-1 bg-ink/15" />
        </div>
        <div className="flex flex-col gap-2">
          <DropZone
            aria-label="Drop PDFs here"
            getDropOperation={(types) =>
              types.has('application/pdf') || types.has('Files') ? 'copy' : 'cancel'
            }
            onDrop={(event) => void fromDrop(event.items)}
            className={({ isDropTarget }) =>
              `flex flex-wrap items-center justify-center gap-3.5 rounded-[14px] border-2 border-dashed p-[18px] ${
                isDropTarget ? 'border-accent bg-accent/12' : 'border-edge bg-bg/50'
              } ${FOCUS}`
            }
          >
            <span className="flex text-accent">
              <Icon name="file" size={28} />
            </span>
            <Text slot="label" className="text-base leading-[1.3] font-medium text-ink">
              Drop PDFs here or
            </Text>
            <FileTrigger
              acceptedFileTypes={['application/pdf']}
              allowsMultiple
              onSelect={(list) => {
                if (list) addFiles([...list])
              }}
            >
              <Button
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-accent bg-surface px-4 text-[15px] font-semibold text-accent hover:bg-surface-2 ${FOCUS}`}
              >
                <Icon name="upload" />
                Choose files
              </Button>
            </FileTrigger>
          </DropZone>
          <span className="text-[13px] leading-[1.35] text-muted">
            Receipts, invoices or order confirmations. Up to {MAX_PDFS} PDFs.
          </span>
          <p aria-live="polite" className="m-0 text-[13px] text-muted empty:hidden">
            {limitNote}
          </p>
        </div>
        {pdfs.length > 0 && (
          <ul aria-label="PDFs to read" className="m-0 flex list-none flex-col gap-2 p-0">
            {pdfs.map((pdf) => (
              <li
                key={pdf.key}
                className="flex items-center gap-2.5 rounded-xl border border-ink/15 bg-surface py-2 pr-1.5 pl-3"
              >
                <span className={`${TILE} size-9 rounded-[10px]`}>
                  <Icon name="file" size={18} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="truncate text-sm leading-[1.2] font-semibold text-ink">
                    {pdf.name}
                  </b>
                  <span className="text-[13px] leading-[1.2] text-muted">
                    PDF · {fileSize(pdf.size)}
                  </span>
                </span>
                <Button
                  aria-label={`Remove ${pdf.name}`}
                  onPress={() => onPdfs(pdfs.filter((other) => other.key !== pdf.key))}
                  className={`grid size-[44px] flex-none place-items-center rounded-[10px] text-ink hover:bg-surface-2 ${FOCUS}`}
                >
                  <Icon name="close" size={18} />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <PrivacyNote>{PASTE_PRIVACY}</PrivacyNote>
      </section>
      <MainAction
        label="Read my orders"
        onPress={onRead}
        isDisabled={text.trim() === '' && pdfs.length === 0}
      />
    </ImportScreen>
  )
}
