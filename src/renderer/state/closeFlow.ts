// What happens to unsaved changes when a tab closes, the window closes or
// the app quits: the user is asked (UnsavedDialog) to save them, let them go
// or stay. Nothing is lost without that question: a save that fails or whose
// Save As is cancelled keeps the tab (and the window) open, and changes made
// while the saves ran are asked about again. Free of DOM and window.api so
// it can be tested in Node; App.tsx gives it the real tabs, saves and dialog.
import type { SaveOutcome } from './saveFlow'

/** The user's answer to UnsavedDialog. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel'

export interface CloseFlowDeps {
  /** The open tabs, in tab order. */
  tabs(): { id: string; name: string }[]
  /** Unsaved changes, edits still on their way included (DocModel.isUnsaved). */
  isDirty(id: string): boolean
  /** The length of the document's history; it grows with every edit, undo and redo (DocEditState.revision). */
  revision(id: string): number
  /** The save of the tab that is running, if any (see SaveRunner.inFlight). */
  inFlight(id: string): Promise<SaveOutcome> | undefined
  /** Sends the edits the user has begun but not sent yet: a drag going on, arrow-key moves (commitGestures). */
  flush(): void
  /** Resolves once the edits queued for the document so far are done (DocModel.idle); never rejects. */
  idle(id: string): Promise<void>
  /** Saves the tab to its own file (Save; it may become Save As). Never rejects. */
  save(id: string): Promise<SaveOutcome>
  /** Shows UnsavedDialog for the named documents. */
  ask(names: string[]): Promise<UnsavedChoice>
  /** Closing waits for a save that is running: tell the user, or the close looks dead. */
  waiting(): void
}

/**
 * True when the file now holds the changes. 'saved-not-reloaded' counts: the
 * file was written, only the open document could not be moved onto it (the
 * user was told to close and reopen it), so closing loses nothing.
 */
export function wroteChanges(outcome: SaveOutcome): boolean {
  return outcome === 'saved' || outcome === 'saved-not-reloaded'
}

/** Waits for a running save; how it ended is looked at afterwards, through `isDirty`. */
async function settle(save: Promise<SaveOutcome> | undefined): Promise<void> {
  if (save) await save.catch(() => undefined)
}

/**
 * Whether the tabs `pick` names may close. Edits the user has begun are
 * sent first, and running saves and queued edits are waited for: only then
 * is it known what is unsaved. One question covers every tab with unsaved
 * changes; Save saves them one after the other and stops at the first that
 * does not write its file. The window stays usable while the saves run, so
 * afterwards everything is looked at again: a change made meanwhile is
 * asked about too. A tab whose file holds its changes although it still
 * counts as unsaved ('saved-not-reloaded') is not asked about again unless
 * it changed since. Rejects when the question fails: the caller keeps the
 * tabs.
 */
async function confirmClose(pick: () => { id: string; name: string }[], deps: CloseFlowDeps): Promise<boolean> {
  /** Tabs written although still unsaved, with their revision then. */
  const written = new Map<string, number>()
  for (;;) {
    deps.flush()
    const ids = pick().map((t) => t.id)
    const saving = ids.map((id) => deps.inFlight(id)).filter((save) => save !== undefined)
    if (saving.length > 0) deps.waiting()
    await Promise.all(saving.map(settle))
    await Promise.all(ids.map((id) => deps.idle(id)))
    const dirty = pick().filter((t) => deps.isDirty(t.id) && written.get(t.id) !== deps.revision(t.id))
    if (dirty.length === 0) return true
    const choice = await deps.ask(dirty.map((t) => t.name))
    if (choice === 'discard') return true
    if (choice === 'cancel') return false
    for (const tab of dirty) {
      const outcome = await deps.save(tab.id)
      if (!wroteChanges(outcome)) return false
      if (outcome === 'saved-not-reloaded') written.set(tab.id, deps.revision(tab.id))
    }
  }
}

/** Whether the tab may close (see `confirmClose`). */
export function confirmTabClose(id: string, deps: CloseFlowDeps): Promise<boolean> {
  return confirmClose(() => deps.tabs().filter((t) => t.id === id), deps)
}

/** Whether the window may close, or the app quit (see `confirmClose`). */
export function confirmWindowClose(deps: CloseFlowDeps): Promise<boolean> {
  return confirmClose(() => deps.tabs(), deps)
}
