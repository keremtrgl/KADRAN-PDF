// Save and Save As for one tab. The order is what keeps a save safe:
//
// 1. the engine makes the bytes (`snapshot`) from the opened bytes and the
//    whole history; the open document does not change;
// 2. the main process writes them through a temp file (`saveFile`); a retry
//    (overwrite after "changed on disk", another target after Save As)
//    writes the very same bytes;
// 3. only then is the engine moved onto what was written (`rebase`, last: it
//    detaches the bytes), the model marked saved and the tab pointed at the
//    file.
//
// All of it runs inside the document's queue (`exclusive`), so no edit comes
// in between. A write that failed never rebases: the document stays unsaved
// with its whole history. A good write whose rebase fails leaves it so too,
// and the user is told ('saved-not-reloaded'): the file is saved, but the
// open document is still the one opened before (see Tab.base). Free of DOM and window.api so it can be tested in
// Node; App.tsx gives it the real engine, main process and dialogs.
import type { Api, FileStamp, SaveErrorCode, SaveResult } from '../../shared/ipc'
import type { Settings } from '../../shared/settings-schema'
import type { EngineClient } from '../engine/client'
import type { SaveFailure } from '../engine/types'
import type { DocEditState, DocModel } from './docModel'
import { pathKey } from '../../shared/util'
import { fileName, type Tab } from './tabs'

export type SaveMode = 'save' | 'save-as'
/**
 * 'saved-not-reloaded': the file was written, but the engine could not move
 * onto it; the document keeps its history and stays unsaved, and the user
 * is told to close and reopen it.
 */
export type SaveOutcome = 'saved' | 'saved-not-reloaded' | 'cancelled' | 'failed'

/**
 * Why a save cannot go on, as the user is asked about it. 'too-large': the
 * file is larger than the engine can save (MAX_SAVE_BYTES); 'engine': the
 * engine could not make the bytes (`repaired-after-open` means the open
 * document may have lost edits, which the user must be told);
 * 'breaks-signatures': the file is signed and the save is a full rewrite
 * (pages were removed, moved or inserted), which makes the signatures
 * invalid: asked before anything is written.
 */
export type SaveProblem =
  | { kind: 'changed-on-disk'; name: string }
  | { kind: 'error'; code: Exclude<SaveErrorCode, 'changed-on-disk'>; name: string }
  | { kind: 'open-elsewhere'; name: string }
  | { kind: 'too-large'; name: string }
  | { kind: 'engine'; reason: Exclude<SaveFailure, 'stale'>; name: string }
  | { kind: 'not-reloaded'; name: string }
  | { kind: 'breaks-signatures'; name: string }

export type SaveChoice = 'overwrite' | 'save-as' | 'continue' | 'cancel'

/**
 * What a save tells the user without asking: 'removed-content-kept', the
 * file could only be saved the safe way for a repaired file, so the content
 * of removed pages may still be inside it.
 */
export interface SaveNotice {
  kind: 'removed-content-kept'
  name: string
}

export interface SaveDeps {
  model: Pick<DocModel, 'exclusive' | 'markSaved' | 'store'>
  engine: Pick<EngineClient, 'snapshot' | 'rebase'>
  api: Pick<Api, 'saveFile' | 'showSaveDialog'>
  getTab(id: string): Tab | undefined
  updateTab(id: string, patch: Partial<Tab>): void
  /** True when another tab has this file open. */
  isOpenElsewhere(path: string, id: string): boolean
  ask(problem: SaveProblem): Promise<SaveChoice>
  /** After a save the document was moved onto (recovery clear...). */
  onSaved?(id: string, from: string, to: string): void
  /**
   * After every good write, whether or not the document could be moved onto
   * it ('saved-not-reloaded' too): the tab now names `to` (bookmarks copy).
   * `origins`: the page origins of the written document (DocEditState.origins
   * as the snapshot was made) when the document was moved onto it, so the
   * bookmarks follow its pages; null when the pages are as they were, or
   * when the document was not moved onto the file (it still goes by its
   * old base, and so do its origins).
   */
  onWritten?(id: string, from: string, to: string, origins: (number | null)[] | null): void
  /** Something the user is told once the file is written (shown as a notice). */
  notify?(notice: SaveNotice): void
  /**
   * The save mode setting as it is now (Settings.saveMode); 'in-place' when
   * not given. 'save-as' makes every Save a Save As: Ctrl+S, and Save in
   * the question about unsaved changes, ask where every time.
   */
  saveMode?(): Settings['saveMode']
}

/**
 * The largest file this app saves. A save holds the open document, a shadow
 * copy rebuilt from the opened bytes and the bytes it writes in the engine's
 * WebAssembly memory at once, about 3× the file in a heap of at most 2 GiB,
 * which the other open documents share. 400 MiB keeps that near 1.2 GiB.
 * Larger files open (up to MAX_FILE_BYTES, 512 MiB) but are not saved.
 */
export const MAX_SAVE_BYTES = 400 * 1024 ** 2

/** How often a snapshot that went stale is made and written again. */
const STALE_RETRIES = 3

/** What the user can answer to a problem, the suggested answer first. */
export function choicesFor(problem: SaveProblem): SaveChoice[] {
  switch (problem.kind) {
    case 'changed-on-disk':
      return ['overwrite', 'save-as', 'cancel']
    case 'error':
    case 'open-elsewhere':
      return ['save-as', 'cancel']
    case 'too-large':
    case 'engine':
    case 'not-reloaded':
      return ['cancel']
    case 'breaks-signatures':
      return ['continue', 'cancel']
  }
}

const ENGINE_FAILURES: ReadonlySet<string> = new Set<Exclude<SaveFailure, 'stale'>>([
  'replay-failed',
  'repair-during-save',
  'repaired-after-open',
  'save-failed'
])

function isSaveError(error: unknown, reason?: SaveFailure): error is Error {
  return error instanceof Error && error.name === 'SaveError' && (reason === undefined || error.message === reason)
}

/** The engine's reason for a snapshot that failed; anything that is not a SaveError counts as 'save-failed'. */
function engineReason(error: unknown): Exclude<SaveFailure, 'stale'> {
  if (isSaveError(error) && ENGINE_FAILURES.has(error.message)) return error.message as Exclude<SaveFailure, 'stale'>
  console.error('The document could not be prepared for saving:', error)
  return 'save-failed'
}

/**
 * The Save As dialog, asked again while the user picks a file another tab
 * has open. Null when the user gives up.
 */
async function chooseTarget(id: string, suggested: string, deps: SaveDeps): Promise<string | null> {
  for (;;) {
    let chosen: string | null
    try {
      chosen = await deps.api.showSaveDialog(suggested)
    } catch (error) {
      console.error('The Save As dialog failed:', error)
      return null
    }
    if (chosen === null) return null
    if (!deps.isOpenElsewhere(chosen, id)) return chosen
    if ((await deps.ask({ kind: 'open-elsewhere', name: fileName(chosen) })) !== 'save-as') return null
    suggested = chosen
  }
}

async function writeFile(deps: SaveDeps, req: Parameters<Api['saveFile']>[0]): Promise<SaveResult> {
  try {
    return await deps.api.saveFile(req)
  } catch (error) {
    console.error('The file could not be saved:', error)
    return { ok: false, code: 'failed' }
  }
}

/** Runs one save per tab at a time (see `createSaveRunner`). */
export interface SaveRunner {
  /** A save of a tab that is still running is not started again: its promise is returned. */
  save(id: string, mode: SaveMode): Promise<SaveOutcome>
  /** The save of the tab that is running, if any (closing a tab waits for it). */
  inFlight(id: string): Promise<SaveOutcome> | undefined
}

export function createSaveRunner(run: (id: string, mode: SaveMode) => Promise<SaveOutcome>): SaveRunner {
  const running = new Map<string, Promise<SaveOutcome>>()
  return {
    save(id, mode) {
      const current = running.get(id)
      if (current) return current
      const started = run(id, mode)
      running.set(id, started)
      const done = (): void => {
        if (running.get(id) === started) running.delete(id)
      }
      started.then(done, done)
      return started
    },
    inFlight: (id) => running.get(id)
  }
}

/**
 * Whether Save (Ctrl+S, the toolbar's Save) does something for a document
 * in this edit state: it has changes to write (or edits on their way, or
 * one begun and not sent yet, `openEdit`: text being typed into a field,
 * which a save sends first), or the 'save-as' save mode makes every save ask for a file (`saveTab`). Never
 * while a save is under way.
 */
export function canSaveNow(
  edit: Pick<DocEditState, 'dirty' | 'pending' | 'saving'>,
  saveMode: Settings['saveMode'],
  openEdit = false
): boolean {
  if (edit.saving) return false
  return saveMode === 'save-as' || edit.dirty || edit.pending > 0 || openEdit
}

/**
 * Saves the tab's document: to its own file ('save'; a document without
 * changes is not written at all) or to a file the user picks ('save-as',
 * which writes a document without changes too). In the 'save-as' save mode
 * (SaveDeps.saveMode) every save is a Save As. Never rejects.
 */
export async function saveTab(id: string, mode: SaveMode, deps: SaveDeps): Promise<SaveOutcome> {
  if (deps.saveMode?.() === 'save-as') mode = 'save-as'
  const isDirty = (): boolean => deps.model.store.getState().docs[id]?.dirty ?? false
  const tab = deps.getTab(id)
  if (tab?.status !== 'ready') return 'cancelled'
  // Edits on their way (one whose op is still being built, say) may make it dirty: the queue decides.
  const pending = (deps.model.store.getState().docs[id]?.pending ?? 0) > 0
  if (mode === 'save' && !isDirty() && !pending) return 'saved'
  if (tab.stamp && tab.stamp.size > MAX_SAVE_BYTES) {
    await deps.ask({ kind: 'too-large', name: tab.name })
    return 'failed'
  }
  let target: string | null = null
  if (mode === 'save-as') {
    target = await chooseTarget(id, tab.path, deps)
    if (target === null) return 'cancelled'
  }
  try {
    return await deps.model.exclusive(id, async () => {
      // Looked at again: the queue may have held edits, or another save.
      const current = deps.getTab(id)
      if (current?.status !== 'ready') return 'cancelled'
      if (target === null) {
        if (!isDirty()) return 'saved'
        target = current.path
      }
      // A full rewrite makes every signature in the file invalid.
      const rewrite = deps.model.store.getState().docs[id]?.rewrite ?? false
      if (rewrite && current.info?.signed && (await deps.ask({ kind: 'breaks-signatures', name: current.name })) !== 'continue') {
        return 'cancelled'
      }
      return write(id, current, target, deps)
    })
  } catch (error) {
    console.error('Saving failed:', error)
    return 'failed'
  }
}

/** Steps 1–3 of the top of this file, inside the document's queue. */
async function write(id: string, tab: Tab, firstTarget: string, deps: SaveDeps): Promise<SaveOutcome> {
  let path = firstTarget
  /** The file this tab knows, and how it was when last read or written. */
  let known: { path: string; stamp: FileStamp | null } = { path: tab.path, stamp: tab.stamp ?? null }
  const same = (a: string, b: string): boolean => pathKey(a) === pathKey(b)
  let notAllowedSeen = false
  for (let attempt = 0; ; attempt++) {
    let snapshot
    try {
      snapshot = await deps.engine.snapshot(id)
    } catch (error) {
      await deps.ask({ kind: 'engine', reason: engineReason(error), name: tab.name })
      return 'failed'
    }
    const { bytes, revision, removedContentKept } = snapshot
    // Inside the document's queue: no edit came after the snapshot.
    const origins = deps.model.store.getState().docs[id]?.origins ?? null
    const told = (): void => {
      if (removedContentKept) deps.notify?.({ kind: 'removed-content-kept', name: fileName(path) })
    }
    let overwriteChanged = false
    let stamp: FileStamp
    for (;;) {
      const expected = same(path, known.path) ? known.stamp : null
      const result = await writeFile(deps, { path, bytes, expected, overwriteChanged })
      if (result.ok) {
        stamp = result.stamp
        break
      }
      const name = fileName(path)
      if (result.code === 'changed-on-disk') {
        const choice = await deps.ask({ kind: 'changed-on-disk', name })
        if (choice === 'overwrite') {
          overwriteChanged = true
          continue
        }
        if (choice !== 'save-as') return 'cancelled'
      } else if (result.code === 'not-allowed' && same(path, tab.path) && !notAllowedSeen) {
        // Normal for a file opened from the recent list or dropped: it is
        // readable but not yet writable. Save As on the same file asks the
        // user once, and makes it writable.
        notAllowedSeen = true
      } else if ((await deps.ask({ kind: 'error', code: result.code, name })) !== 'save-as') {
        return 'cancelled'
      }
      const next = await chooseTarget(id, path, deps)
      if (next === null) return 'cancelled'
      path = next
      overwriteChanged = false
    }

    let info
    try {
      info = await deps.engine.rebase(id, bytes, revision)
    } catch (error) {
      // The file holds these bytes now, whatever comes next.
      known = { path, stamp }
      if (isSaveError(error, 'stale') && attempt < STALE_RETRIES) continue
      // The file is written but the document was not moved onto it: it
      // keeps its history and stays unsaved, so a later save writes it all
      // again (from the opened bytes, which `base` keeps naming). The tab
      // follows the file, so that save is not refused as changed on disk.
      console.error('The saved file could not be taken over:', error)
      deps.updateTab(id, { path, name: fileName(path), stamp })
      deps.onWritten?.(id, tab.path, path, null)
      await deps.ask({ kind: 'not-reloaded', name: fileName(path) })
      told()
      return 'saved-not-reloaded'
    }
    deps.model.markSaved(id)
    deps.updateTab(id, { path, name: fileName(path), stamp, base: { path, stamp }, info })
    deps.onWritten?.(id, tab.path, path, origins)
    deps.onSaved?.(id, tab.path, path)
    told()
    return 'saved'
  }
}
