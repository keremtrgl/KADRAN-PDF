// Where the conversion dialogs open. App loads this module (and what it
// imports from this folder) the first time a conversion is asked for
// (React.lazy): nothing App loads at its start may import from here, types
// aside.
import { useEffect } from 'react'
import type { DialogTab } from '../pages/dialogKit'
import type { Tab } from '../state/tabs'
import { ImageExportDialog } from './ImageExportDialog'
import { ImagesToPdfDialog } from './ImagesToPdfDialog'
import { PdfToWordDialog } from './PdfToWordDialog'
import type { ConvertDeps } from './run'
import { TextExportDialog } from './TextExportDialog'
import { WordToPdfDialog } from './WordToPdfDialog'

/** The conversions the tools panel (all of them) and the welcome screen (those without a document) offer. */
export type ConvertKind = 'image' | 'text' | 'word' | 'images-to-pdf' | 'word-to-pdf'

type DocKind = 'image' | 'text' | 'word'

export type ConvertRequest = { kind: DocKind; docId: string } | { kind: 'images-to-pdf' } | { kind: 'word-to-pdf' }

/** The document's tab, as the conversion dialogs read it. */
export type ConvertTab = DialogTab & Pick<Tab, 'currentPage'>

/** What a dialog that converts the open document is given. */
export interface ConvertDialogProps {
  docId: string
  tab: ConvertTab
  /** The organizer's selected pages. */
  selected: number[]
  deps: ConvertDeps
  onClose(): void
}

export interface ConvertDialogsProps extends Pick<ConvertDialogProps, 'selected' | 'deps' | 'onClose'> {
  request: ConvertRequest
  /** The document's tab, while it is open and loaded. */
  tab(docId: string): Partial<ConvertTab> | undefined
}

/** What a dialog that needs no open document is given. */
export type FreeDialogProps = Pick<ConvertDialogProps, 'deps' | 'onClose'>

const DOC_DIALOGS: Record<DocKind, (props: ConvertDialogProps) => React.JSX.Element> = {
  image: ImageExportDialog,
  text: TextExportDialog,
  word: PdfToWordDialog
}

export default function ConvertDialogs({ request, tab, ...props }: ConvertDialogsProps): React.JSX.Element | null {
  const { deps, onClose } = props
  const docId = 'docId' in request ? request.docId : undefined
  const found = docId === undefined ? undefined : tab(docId)
  const doc =
    found?.info && found.name !== undefined && found.path !== undefined && found.currentPage !== undefined
      ? (found as ConvertTab)
      : undefined
  // The document went: the request is let go.
  const gone = docId !== undefined && doc === undefined
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (request.kind === 'images-to-pdf') return <ImagesToPdfDialog deps={deps} onClose={onClose} />
  if (request.kind === 'word-to-pdf') return <WordToPdfDialog deps={deps} onClose={onClose} />
  if (!doc) return null
  const Shown = DOC_DIALOGS[request.kind]
  return <Shown key={request.docId} docId={request.docId} tab={doc} {...props} />
}
