// Where the page dialogs open (App renders this once): the dialog asked for
// last, on the document it was asked for. It goes when that document does.
import { useEffect } from 'react'
import { CompressDialog } from './CompressDialog'
import type { DialogTab, PageDialogDeps } from './dialogKit'
import { ExtractDialog } from './ExtractDialog'
import { MergeDialog } from './MergeDialog'
import { OverlayDialog, type OverlayKind } from './OverlayDialog'
import { ProtectDialog } from './ProtectDialog'
import { SplitDialog } from './SplitDialog'

// Each request gets a dialog of its own (its key): a job of an earlier
// dialog of the same kind, still running, then closes nothing (useJob).
const requestKeys = new WeakMap<PageDialogRequest, number>()
let nextKey = 0
function keyOf(request: PageDialogRequest): number {
  let key = requestKeys.get(request)
  if (key === undefined) {
    key = nextKey++
    requestKeys.set(request, key)
  }
  return key
}

/** The dialogs the tools panel opens. */
export type PageDialogKind = 'merge' | 'split' | 'compress' | 'protect' | OverlayKind

export type PageDialogRequest =
  | { kind: PageDialogKind; docId: string }
  /** Pages of an encrypted document (see `PageActionDeps.openExtractDialog`), strictly ascending. */
  | { kind: 'extract'; docId: string; pages: number[] }

export interface PageDialogsProps {
  request: PageDialogRequest | null
  /** The document's tab, while it is open and loaded. */
  tab(docId: string): Partial<DialogTab> | undefined
  deps: PageDialogDeps
  onClose(): void
}

export function PageDialogs({ request, tab, deps, onClose }: PageDialogsProps): React.JSX.Element | null {
  const found = request ? tab(request.docId) : undefined
  const doc = found?.info && found.name !== undefined && found.path !== undefined ? (found as DialogTab) : undefined
  const gone = request !== null && doc === undefined
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (!request || !doc) return null
  const key = keyOf(request)
  const props = { docId: request.docId, tab: doc, deps, onClose }
  switch (request.kind) {
    case 'merge':
      return <MergeDialog key={key} {...props} />
    case 'split':
      return <SplitDialog key={key} {...props} />
    case 'extract':
      return <ExtractDialog key={key} {...props} pages={request.pages} />
    case 'compress':
      return <CompressDialog key={key} {...props} />
    case 'protect':
      return <ProtectDialog key={key} {...props} />
    default:
      return <OverlayDialog key={key} {...props} kind={request.kind} />
  }
}
