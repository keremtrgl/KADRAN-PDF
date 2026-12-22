// The page actions of the organizer (and the tools panel): they build the
// page ops and send them through the document model, or make a new file
// from some pages. Each gives what became of it: the model's outcome, a
// message for the user (an i18n key), or null when there is nothing to say
// (cancelled, say). `withNotices` shows those messages.
import type { EngineClient } from '../engine/client'
import type { EditOp, PageTurn } from '../engine/types'
import type { DocModel, EditOutcome } from '../state/docModel'
import type { Tab } from '../state/tabs'
import type { Api, PickedPdf } from '../../shared/ipc'

/** A message for the user: an i18n key and what goes into it. */
export interface Notice {
  key: string
  values?: Record<string, string>
  /** The path of a file just written, which the message offers to open. */
  open?: string
}

export type PageActionResult = EditOutcome | Notice | null

export interface PageActions {
  /** Turns `pages` clockwise by `by` (270 turns them left). */
  rotate(docId: string, pages: number[], by: PageTurn): Promise<PageActionResult>
  /** Never every page: one must remain. No question asked: it can be undone. */
  remove(docId: string, pages: number[]): Promise<PageActionResult>
  /** See `move-pages`: `to` is where the first moved page ends up. */
  move(docId: string, pages: number[], to: number): Promise<PageActionResult>
  /** A blank page at `at`, as large as page `like` (the last page when not given). */
  insertBlank(docId: string, at: number, like?: number): Promise<PageActionResult>
  /** Asks for a PDF and puts all its pages in at `at`. */
  insertFromFile(docId: string, at: number): Promise<PageActionResult>
  /**
   * `pages` as a new PDF, saved where the user chooses. From an encrypted
   * document the extract dialog opens instead: its output is not encrypted
   * unless the user asks for a password there [KS-4].
   */
  extract(docId: string, pages: number[]): Promise<PageActionResult>
}

export interface PageActionDeps {
  model: Pick<DocModel, 'editLater' | 'idle' | 'store'>
  engine: Pick<EngineClient, 'addSource' | 'extract'>
  api: Pick<Api, 'pickPdfs' | 'saveExport'>
  /** The document's tab: its file name, path and what it permits. */
  tab(docId: string): Pick<Tab, 'name' | 'path' | 'info'> | undefined
  t(key: string, values?: Record<string, string>): string
  /** Opens the extract dialog (Task 14) for pages of an encrypted document. */
  openExtractDialog(docId: string, pages: number[]): void
}

const ascending = (pages: number[]): number[] => [...new Set(pages)].sort((a, b) => a - b)

/** A file name without its .pdf extension: what new files are named after. */
export const stem = (name: string): string => name.replace(/\.pdf$/i, '')

/**
 * The message for a new file that `saveExport` wrote (`done`, with its
 * name), or for why it did not; null when the user cancelled the dialog.
 */
export function savedNotice(result: Awaited<ReturnType<Api['saveExport']>>, done: string): Notice | null {
  if (result.ok) return { key: done, values: { name: result.path.split(/[\\/]/).pop() ?? '' } }
  return result.reason === 'cancelled' ? null : { key: `pages.saveError.${result.reason}` }
}

const PICK_FAILURES: Record<Extract<PickedPdf, { ok: false }>['reason'], string> = {
  'too-large': 'pages.insert.tooLarge',
  unreadable: 'pages.insert.unreadable',
  'not-pdf': 'pages.insert.notPdf'
}

const SOURCE_FAILURES = {
  encrypted: 'pages.insert.encrypted',
  corrupt: 'pages.insert.corrupt',
  'too-many': 'pages.insert.tooMany',
  // All the sources of the document together, not this file alone.
  'too-large': 'pages.insert.tooLargeTotal'
} as const

const isStale = (outcome: EditOutcome | null): boolean => outcome !== null && !outcome.ok && outcome.reason === 'stale'

export function createPageActions(deps: PageActionDeps): PageActions {
  const { model } = deps
  const info = (docId: string) => deps.tab(docId)?.info ?? null
  /** The owner does not permit page ops: said before anything is asked. */
  const refused = (docId: string): Notice | null =>
    info(docId)?.permissions.pages === true ? null : { key: 'pages.disabled.restricted' }

  /** The document's page order revision (`orderRev`): it changes whenever pages move, go or come, not on a rotation. */
  const layoutOf = (docId: string): number => model.store.getState().docs[docId]?.orderRev ?? 0

  /**
   * Sends a page op. Its page numbers are those of the page order shown when
   * it was asked for: when that order has changed by the document's turn (a
   * key repeat, a quick double click, sent before the first op landed), the
   * op would hit other pages than the user meant, so it is dropped (null),
   * without a message: the list shows the new order at once. A save that
   * rebased the document in between refuses it ('stale'); page numbers stay
   * as they were across a save, so it is sent once more.
   */
  async function send(docId: string, op: EditOp): Promise<PageActionResult> {
    const no = refused(docId)
    if (no) return no
    const layout = layoutOf(docId)
    const build = async (): Promise<EditOp | null> => (layoutOf(docId) === layout ? op : null)
    const outcome = await model.editLater(docId, build)
    return isStale(outcome) ? model.editLater(docId, build) : outcome
  }

  return {
    rotate: (docId, pages, by) => send(docId, { type: 'rotate-pages', pages: ascending(pages), by }),

    async remove(docId, pages) {
      const count = info(docId)?.pageCount ?? 0
      const list = ascending(pages)
      if (list.length >= count) return { key: 'pages.keepOne' }
      return send(docId, { type: 'delete-pages', pages: list })
    },

    move: (docId, pages, to) => send(docId, { type: 'move-pages', pages: ascending(pages), to }),

    insertBlank(docId, at, like) {
      const sizes = info(docId)?.pageSizes ?? []
      const size = (like === undefined ? undefined : sizes[like]) ?? sizes[sizes.length - 1]
      if (!size) return Promise.resolve(null)
      return send(docId, { type: 'insert-blank', at, size: { width: size.width, height: size.height } })
    },

    async insertFromFile(docId, at) {
      const no = refused(docId)
      if (no) return no
      const picked = await deps.api.pickPdfs(false)
      if (picked === 'cancelled' || picked.length === 0) return null
      const file = picked[0]
      if (!file.ok) return { key: PICK_FAILURES[file.reason] }
      let notice: Notice | null = null
      // The source is registered once the document's turn has come, right
      // before the op, so no save (whose rebase forgets every source) comes
      // in between. Its bytes go over to the worker then (a refused edit
      // never got that far, so they are still here when it is sent again).
      const build = async (): Promise<EditOp | null> => {
        const added = await deps.engine.addSource(docId, file.id, file.bytes)
        if (!added.ok) {
          notice = { key: SOURCE_FAILURES[added.reason] }
          return null
        }
        const pages = Array.from({ length: added.pageCount }, (_, k) => k)
        return { type: 'insert-pdf', at, source: file.id, pages }
      }
      let outcome = await model.editLater(docId, build)
      if (isStale(outcome)) outcome = await model.editLater(docId, build)
      return notice ?? outcome
    },

    async extract(docId, pages) {
      const tab = deps.tab(docId)
      if (!tab?.info) return null
      if (!tab.info.permissions.owner) return { key: 'pages.disabled.owner' }
      const list = ascending(pages)
      if (tab.info.encrypted) {
        deps.openExtractDialog(docId, list)
        return null
      }
      const name = deps.t('pages.extract.fileName', { name: stem(tab.name) })
      let result: Awaited<ReturnType<Api['saveExport']>>
      try {
        // The edits on their way go in first.
        await model.idle(docId)
        const bytes = await deps.engine.extract(docId, list, null)
        result = await deps.api.saveExport('pdf', name, bytes, tab.path)
      } catch (error) {
        console.error('The pages could not be extracted:', error)
        return { key: 'pages.extract.failed' }
      }
      const notice = savedNotice(result, 'pages.extract.done')
      return notice && result.ok ? { ...notice, open: result.path } : notice
    }
  }
}

/** The message for an outcome: none for a success, a cancel, or an edit that came too late. */
export function noticeOf(result: PageActionResult): Notice | null {
  if (result === null) return null
  if ('key' in result) return result
  if (result.ok) return null
  switch (result.reason) {
    case 'gone':
    case 'stale':
      return null
    case 'not-permitted':
      return { key: 'pages.disabled.restricted' }
    case 'no-font':
      return { key: 'pages.overlay.noFont' }
    default:
      return { key: 'pages.failed' }
  }
}

/** The same actions, each showing its message (`noticeOf`) when it is done. */
export function withNotices(actions: PageActions, show: (notice: Notice) => void): PageActions {
  const wrap =
    <A extends unknown[]>(run: (...args: A) => Promise<PageActionResult>) =>
    async (...args: A): Promise<PageActionResult> => {
      const result = await run(...args)
      const notice = noticeOf(result)
      if (notice) show(notice)
      return result
    }
  return {
    rotate: wrap(actions.rotate),
    remove: wrap(actions.remove),
    move: wrap(actions.move),
    insertBlank: wrap(actions.insertBlank),
    insertFromFile: wrap(actions.insertFromFile),
    extract: wrap(actions.extract)
  }
}
