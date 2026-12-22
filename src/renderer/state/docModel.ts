// The document model: the one way the UI changes a document. Every change
// goes to the engine as an EditOp, one after the other per document, and the
// model keeps what the UI needs to know about it: whether there are unsaved
// changes, whether undo and redo can do anything, and which pages look
// different now (their revisions, which the page cache keys go by). The undo
// history itself is the engine's (MuPDF's journal); this layer only drives
// it. Free of DOM and window.api so it can be tested in Node.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import type { EngineClient } from '../engine/client'
import { withTextLanguage } from '../engine/ops'
import type { DocInfo, EditFailure, EditOp, EditResult, EditState, HistoryAction } from '../engine/types'

export interface DocEditState {
  dirty: boolean
  canUndo: boolean
  canRedo: boolean
  /** page → revision; bumped when that page changed. */
  revs: Readonly<Record<number, number>>
  /**
   * Revision every page has at least. Bumped by replay and by every step that
   * changed the page layout: the pages may have moved, gone or come, so
   * whatever was loaded by page index (text, links, outline, search hits,
   * field pages) is loaded again when it changes.
   */
  allRev: number
  /**
   * Bumped only when the page order changed: pages moved, went or came (the
   * page count or `origins` changed), so a page number taken before names
   * another page now. Not by a rotation, which changes the layout but leaves
   * every page where it was, and not by a save (`epoch`).
   */
  orderRev: number
  /** Bumped by every rebase: annotation ids may have changed. */
  epoch: number
  /** True while a save holds the document. */
  saving: boolean
  /**
   * Edits, undos, redos and replays asked for and not finished yet. They
   * count as unsaved changes from the moment they are asked for (see
   * `DocModel.isUnsaved`): a close right after one must ask.
   */
  pending: number
  /**
   * The engine's history length (`EditState.revision`) as of the last action:
   * a recovery log of this document should have this many entries. Already
   * up to date when `onAction` is called.
   */
  revision: number
  /** A step in effect changed the page tree: the next save is a full rewrite (`EditState.rewrite`). */
  rewrite: boolean
  /**
   * For every current page its index in the base document (null for a new
   * page), as of the last step that changed the layout; null: the pages are
   * as in the base document.
   */
  origins: (number | null)[] | null
}

export const EMPTY_EDIT_STATE: DocEditState = {
  dirty: false,
  canUndo: false,
  canRedo: false,
  revs: {},
  allRev: 0,
  orderRev: 0,
  epoch: 0,
  saving: false,
  pending: 0,
  revision: 0,
  rewrite: false,
  origins: null
}

/** The revision of a page: what its bitmaps are cached under. */
export function pageRev(s: DocEditState, page: number): number {
  return Math.max(s.revs[page] ?? 0, s.allRev)
}

/**
 * What became of an edit. 'gone': the document was closed meanwhile (or the
 * engine no longer knows it); 'failed': the engine could not do it (it
 * stopped, say); 'stale': a save rebased the document after the edit was
 * asked for, so the ids in it may name nothing now (it was not sent). None
 * of them changed the document.
 */
export type EditOutcome =
  | { ok: true; result: EditResult }
  | { ok: false; reason: EditFailure | 'gone' | 'failed' | 'stale' }

export interface DocModelDeps {
  engine: Pick<EngineClient, 'edit' | 'undo' | 'redo' | 'replay'>
  /**
   * `'all'`: every page looks different now; `'layout'`: the pages may also
   * have moved, gone or come, so what was loaded by page index (text, links,
   * outline) goes too.
   */
  evictPages(docId: string, pages: number[] | 'all' | 'layout'): void
  /**
   * Every action the engine added to a document's history, in order
   * (auto-recovery listens): also an edit that failed after it had begun,
   * which the engine logs as `failed`.
   */
  onAction?(docId: string, action: HistoryAction): void
  /** The page count or sizes changed (an edit, undo or redo of a page op): the document as it is now. */
  onInfo?(docId: string, info: DocInfo): void
  /**
   * The document's page count as last told (on opening, then by `onInfo`).
   * It tells whether a layout step on a document as in its base changed the
   * page order (`orderRev`); without it every such step counts as one.
   */
  pageCount?(docId: string): number | undefined
  /**
   * The interface language: free text and field values of Han characters
   * typed in a Chinese interface are marked Chinese in the edit itself
   * (see withTextLanguage), so that the log replays them the same.
   */
  interfaceLanguage?(): string
}

export interface DocModel {
  store: UseBoundStore<StoreApi<{ docs: Record<string, DocEditState> }>>
  /** Never rejects. Refused ('stale') when a save rebases the document before its turn comes. */
  edit(docId: string, op: EditOp): Promise<EditOutcome>
  /**
   * An edit whose op is still being worked out (`build` may have to load
   * something first). It is queued and counts as pending from this call on,
   * so `isUnsaved` is true at once and a save or close asked for after it
   * waits for it; the queue is held while `build` runs. Then like `edit`.
   * Null when `build` gives null (nothing to do); 'failed' when it rejects.
   */
  editLater(docId: string, build: () => Promise<EditOp | null>): Promise<EditOutcome | null>
  /** Does nothing when there is nothing to undo; never rejects (a failure is logged). */
  undo(docId: string): Promise<void>
  /** Like `undo`. */
  redo(docId: string): Promise<void>
  /**
   * Runs a recorded history on the document again (auto-recovery). Every
   * page gets a new revision; a history that changed the page layout is
   * taken in as a live page op is (origins, `onInfo`). The actions came from
   * a log already, so `onAction` is not called for them. Resolves with the
   * actions as they are to be logged from now on (their ids may have come
   * out as others, see `EditResult.actions`). Rejects when the engine
   * refuses.
   */
  replay(docId: string, actions: HistoryAction[]): Promise<HistoryAction[]>
  /**
   * Runs `job` with the document's queue held: no edit, undo or redo runs
   * in between. `saving` is true meanwhile. Passes on what `job` resolves or
   * rejects with.
   */
  exclusive<T>(docId: string, job: () => Promise<T>): Promise<T>
  /** The engine was rebased: history, dirty, revision, rewrite and origins are cleared, epoch++ and every page is evicted. */
  markSaved(docId: string): void
  /** True when the document has unsaved changes, or edits on their way that will change it. */
  isUnsaved(docId: string): boolean
  /** Resolves once everything queued for the document so far has finished; never rejects. */
  idle(docId: string): Promise<void>
  forget(docId: string): void
}

const EDIT_FAILURES: ReadonlySet<string> = new Set<EditFailure>(['locked', 'not-permitted', 'not-found', 'invalid', 'no-font'])

/** The document is not (or no longer) open in the engine. */
function isGone(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'EngineDisposedError' || error.message.startsWith('Unknown document:')
}

/** Thrown inside the queue when the document was forgotten while a job waited for the engine. */
class Forgotten extends Error {}

/** Where the engine logged an edit that failed after it had begun (see `EngineError`). */
function loggedAt(error: Error): number | null {
  const { logged, index } = error as Error & { logged?: unknown; index?: unknown }
  return logged === true && typeof index === 'number' ? index : null
}

/** `origins` of the base document's `count` pages, in order. */
const isBase = (origins: readonly (number | null)[], count: number | undefined): boolean =>
  origins.length === count && origins.every((origin, index) => origin === index)

/** Whether a layout step from `before` (null: as in the base, of `count` pages) to `after` changed the page order. */
function orderChanged(
  before: readonly (number | null)[] | null,
  after: readonly (number | null)[] | null,
  count: number | undefined
): boolean {
  if (before === null) return after !== null && !isBase(after, count)
  if (after === null) return !isBase(before, count)
  return before.length !== after.length || before.some((origin, index) => origin !== after[index])
}

export function createDocModel({ engine, evictPages, onAction, onInfo, pageCount, interfaceLanguage }: DocModelDeps): DocModel {
  const store = create<{ docs: Record<string, DocEditState> }>()(() => ({ docs: {} }))
  /** The end of each document's queue; never rejects. */
  const queues = new Map<string, Promise<void>>()
  /**
   * One token per document, replaced when it is forgotten: a job that sees
   * another token after an await belongs to a document that is gone.
   */
  const tokens = new Map<string, object>()

  const tokenOf = (docId: string): object => {
    let token = tokens.get(docId)
    if (!token) {
      token = {}
      tokens.set(docId, token)
    }
    return token
  }

  const stateOf = (docId: string): DocEditState => store.getState().docs[docId] ?? EMPTY_EDIT_STATE

  function patch(docId: string, change: (s: DocEditState) => Partial<DocEditState>): void {
    store.setState(({ docs }) => {
      const current = docs[docId] ?? EMPTY_EDIT_STATE
      return { docs: { ...docs, [docId]: { ...current, ...change(current) } } }
    })
  }

  /** Runs `job` after everything queued for the document so far. */
  function enqueue<T>(docId: string, job: (alive: () => boolean) => Promise<T>): Promise<T> {
    const token = tokenOf(docId)
    const alive = (): boolean => tokens.get(docId) === token
    const previous = queues.get(docId) ?? Promise.resolve()
    const run = previous.then(() => job(alive))
    const tail = run.then(
      () => {},
      () => {}
    )
    queues.set(docId, tail)
    void tail.then(() => {
      if (queues.get(docId) === tail) queues.delete(docId)
    })
    return run
  }

  /**
   * `enqueue` for a change to the document: it counts in `pending` from now
   * until it is finished.
   */
  function counted<T>(docId: string, job: (alive: () => boolean) => Promise<T>): Promise<T> {
    patch(docId, (s) => ({ pending: s.pending + 1 }))
    return enqueue(docId, async (alive) => {
      try {
        return await job(alive)
      } finally {
        if (alive()) patch(docId, (s) => ({ pending: Math.max(0, s.pending - 1) }))
      }
    })
  }

  /** Takes in what the engine says after an edit, undo or redo. */
  function applied(docId: string, result: EditResult): void {
    const { pages, state, info, origins } = result
    if (info) {
      // The pages moved, went or came: page revisions say nothing any more
      // (and `pages` may name pages past the new end). Every page is drawn
      // anew, above every revision so far, so no older bitmap key comes back.
      // The page count before this step, while the tab still has the old info.
      const count = pageCount?.(docId)
      patch(docId, (s) => ({
        ...flags(state),
        revs: {},
        allRev: Math.max(s.allRev, ...Object.values(s.revs)) + 1,
        orderRev: orderChanged(s.origins, origins ?? null, count) ? s.orderRev + 1 : s.orderRev,
        origins: origins ?? null
      }))
      evictPages(docId, 'layout')
      onInfo?.(docId, info)
      return
    }
    patch(docId, (s) => {
      const revs: Record<number, number> = { ...s.revs }
      for (const page of pages) revs[page] = pageRev(s, page) + 1
      return { ...flags(state), revs }
    })
    if (pages.length > 0) evictPages(docId, pages)
  }

  const flags = ({
    dirty,
    canUndo,
    canRedo,
    revision,
    rewrite
  }: EditState): Pick<DocEditState, 'dirty' | 'canUndo' | 'canRedo' | 'revision' | 'rewrite'> => ({
    dirty,
    canUndo,
    canRedo,
    revision,
    rewrite
  })

  function step(docId: string, kind: 'undo' | 'redo'): Promise<void> {
    return counted(docId, async (alive) => {
      const s = stateOf(docId)
      if (!(kind === 'undo' ? s.canUndo : s.canRedo)) return
      const result = await (kind === 'undo' ? engine.undo(docId) : engine.redo(docId))
      if (!alive()) return
      applied(docId, result)
      onAction?.(docId, { kind })
    }).catch((error: unknown) => {
      if (!isGone(error)) console.error(`The document could not ${kind}:`, error)
    })
  }

  /** `edit` and `editLater`: the op is built once the document's turn has come. */
  function queuedEdit(docId: string, build: () => Promise<EditOp | null>): Promise<EditOutcome | null> {
    const { epoch } = stateOf(docId)
    return counted(docId, async (alive): Promise<EditOutcome | null> => {
      if (stateOf(docId).epoch !== epoch) return { ok: false, reason: 'stale' }
      let op: EditOp | null
      try {
        op = await build()
      } catch (error) {
        if (!alive()) throw new Forgotten()
        console.error('The edit could not be prepared:', error)
        return { ok: false, reason: 'failed' }
      }
      if (!alive()) throw new Forgotten()
      if (op === null) return null
      const edit = interfaceLanguage ? withTextLanguage(op, interfaceLanguage()) : op
      let result: EditResult
      try {
        result = await engine.edit(docId, edit)
      } catch (error) {
        const index = alive() && error instanceof Error && error.name === 'EditError' ? loggedAt(error) : null
        if (index !== null) {
          // The engine logged the failed op (it used up object numbers, and
          // MuPDF dropped the redo steps when it began): log it here too.
          patch(docId, () => ({ canRedo: false, revision: index + 1 }))
          onAction?.(docId, { kind: 'op', op: edit, created: [], failed: true })
        }
        throw error
      }
      if (!alive()) throw new Forgotten()
      // An edit that would change nothing is not applied (and not logged by the engine).
      if (result.pages.length === 0 && result.created.length === 0) return { ok: true, result }
      applied(docId, result)
      onAction?.(docId, { kind: 'op', op: edit, created: [...result.created] })
      return { ok: true, result }
    }).catch((error: unknown): EditOutcome => {
      if (error instanceof Forgotten || isGone(error)) return { ok: false, reason: 'gone' }
      if (error instanceof Error && error.name === 'EditError' && EDIT_FAILURES.has(error.message)) {
        return { ok: false, reason: error.message as EditFailure }
      }
      console.error('The edit failed:', error)
      return { ok: false, reason: 'failed' }
    })
  }

  return {
    store,

    edit(docId, op) {
      return queuedEdit(docId, async () => op) as Promise<EditOutcome>
    },

    editLater: (docId, build) => queuedEdit(docId, build),

    undo: (docId) => step(docId, 'undo'),
    redo: (docId) => step(docId, 'redo'),

    replay(docId, actions) {
      return counted(docId, async (alive) => {
        const result = await engine.replay(docId, actions)
        const now = result.actions ?? actions
        if (!alive()) return now
        // Pages moved, went or came: taken in as after a live page op.
        if (result.info) {
          applied(docId, result)
          return now
        }
        const { state } = result
        patch(docId, (s) => ({
          ...flags(state),
          // Above every page's revision, so that every page is drawn anew.
          allRev: Math.max(s.allRev, ...Object.values(s.revs)) + 1,
          // Not known: the history may have moved pages.
          orderRev: s.orderRev + 1
        }))
        // The history may hold page ops: the pages may have moved.
        evictPages(docId, 'layout')
        return now
      })
    },

    exclusive(docId, job) {
      return enqueue(docId, async (alive) => {
        patch(docId, () => ({ saving: true }))
        try {
          return await job()
        } finally {
          if (alive()) patch(docId, () => ({ saving: false }))
        }
      })
    },

    markSaved(docId) {
      // Revisions stay as they are: they never go back, so no bitmap cached
      // under an older key can come back.
      patch(docId, (s) => ({
        dirty: false,
        canUndo: false,
        canRedo: false,
        revision: 0,
        rewrite: false,
        origins: null,
        epoch: s.epoch + 1
      }))
      evictPages(docId, 'all')
    },

    isUnsaved(docId) {
      const s = store.getState().docs[docId]
      return s !== undefined && (s.dirty || s.pending > 0)
    },

    idle: (docId) => queues.get(docId) ?? Promise.resolve(),

    forget(docId) {
      tokens.delete(docId)
      queues.delete(docId)
      store.setState(({ docs }) => {
        if (!(docId in docs)) return {}
        const rest = { ...docs }
        delete rest[docId]
        return { docs: rest }
      })
    }
  }
}
