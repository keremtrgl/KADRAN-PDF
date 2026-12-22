// Auto-recovery on the page's side. Every action the document model reports
// (an edit, a failed edit the engine logged, an undo, a redo) is written as
// one JSON line to the tab's recovery log in the main process
// (main/recovery.ts), gathered for up to a second at a time. After a crash
// the log is read back and replayed onto the very file it was made on, so the
// edits and their undo history come back. Free of DOM and window.api so it
// can be tested in Node; App.tsx gives it the real main process.
//
// When nothing is written:
// - auto-recovery is off (turning it off removes the logs of the open
//   documents at once, see `watchAutoRecovery`);
// - the document is encrypted (also any opened with a password): its notes
//   are never put on disk unencrypted (the user's decision);
// - the history did not start with this log: a log begins only at the first
//   action since the document was opened or saved (revision 1), never in the
//   middle (after auto-recovery was turned on again, say);
// - the main process refused the log, stopped it (too long), or a request
//   failed, or an action went missing (the count no longer matches the
//   revision): a log with a gap is never replayed, so it is marked
//   incomplete and nothing more is sent for that tab until a save or close.
//
// Pages inserted from another PDF (`insert-pdf`) are replayed from that PDF's
// bytes, which the main process keeps beside the log (`recoveryAddSource`),
// once per log and before the first line that inserts from it. When they
// cannot be kept (the engine no longer has them, the main process refuses
// them: too many sources, too large), the log stops as above: a line that
// could not be replayed is never written.
//
// The log is of the tab's base (Tab.base): the file the engine's history
// applies to, which a save moves only when the engine could take the
// written file over. Then `clear` drops the log, and the next action begins
// a new one on the new base.
import type { Api, FileStamp, OverlayFontId, RecoveryOffer, SourceId } from '../../shared/ipc'
import { isRecord, pathKey } from '../../shared/util'
import type { EngineClient } from '../engine/client'
import { canonicalAction } from '../engine/ops'
import type { HistoryAction } from '../engine/types'
import type { DocModel } from './docModel'
import { readyFont } from './overlayFonts'
import { useSettings } from './settings'
import type { Tab } from './tabs'

/** What the writer needs to know of a tab: the file its history applies to, and whether it is encrypted. */
export type RecoveryTab = Pick<Tab, 'base' | 'info'>

/** Bytes as base64 (btoa takes a "binary string"; built in slices to keep the arguments small). */
function toBase64(bytes: Uint8Array): string {
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += 0x8000) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)))
  }
  return btoa(parts.join(''))
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * One line of a recovery log: the action as JSON, a stamp's image bytes as
 * `{"$b64": "..."}` (never as a list of numbers). JSON never holds a raw
 * line break.
 */
export function encodeAction(action: HistoryAction): string {
  return JSON.stringify(action, (_key, value: unknown) => (value instanceof Uint8Array ? { $b64: toBase64(value) } : value))
}

/**
 * The action of one line, rebuilt from its checked fields only (as the
 * engine takes it, see `canonicalAction`); null when the line is broken or
 * not an action.
 */
export function decodeAction(line: string): HistoryAction | null {
  try {
    const raw: unknown = JSON.parse(line, (_key, value: unknown) => {
      if (isRecord(value) && typeof value.$b64 === 'string' && Object.keys(value).length === 1) return fromBase64(value.$b64)
      return value
    })
    return canonicalAction(raw)
  } catch {
    return null
  }
}

export interface RecoveryWriter {
  /**
   * Logs one action of the tab's document; `revision` is the length of its
   * history with this action (DocEditState.revision). Does nothing when it
   * must not be logged (see the top of this file).
   */
  record(docId: string, tab: RecoveryTab | undefined, action: HistoryAction, revision: number): void
  /** Writes what waits, for every document; resolves once it is on disk (or refused). Never rejects. */
  flushAll(): Promise<void>
  /** Drops what waits and removes the document's log (after a save, or when its tab closes). Never rejects. */
  clear(docId: string): Promise<void>
  /**
   * A restored tab continues under its own id with the actions replayed into
   * it. `replaces`: the log the new one takes the place of (the offer's), not
   * counted against the main process's limit. `revision`: the document's
   * history length after the replay (DocEditState.revision), which the next
   * action follows on from; the number of actions by default. (A replayed
   * edit that fails before it begins is not in the engine's history.)
   * `sources`: those the actions insert pages from, registered with the
   * engine for this document: the new log is a new folder, so they are kept
   * in it again (before its lines), and a later insert from one of them
   * knows it is there. Resolves true once the new log is on disk, or when
   * the tab is not logged at all (nothing to keep); false when it could not
   * be written. Never rejects.
   */
  adopt(
    docId: string,
    tab: RecoveryTab,
    actions: HistoryAction[],
    options?: { replaces?: string; revision?: number; sources?: SourceId[] }
  ): Promise<boolean>
}

export interface RecoveryWriterDeps {
  api: Pick<Api, 'recoveryStart' | 'recoveryAppend' | 'recoveryClear' | 'recoveryStop' | 'recoveryAddSource'>
  /** The bytes of a source registered with the engine for the document (EngineClient.sourceBytes). */
  sourceBytes(docId: string, id: SourceId): Promise<Uint8Array | null>
  /** The setting (Settings.autoRecovery) as it is now. */
  enabled(): boolean
  /** How long actions are gathered before they are written; 1000 ms. */
  debounceMs?: number
  /** Runs `fn` after `ms`; returns a cancel function. setTimeout by default. */
  schedule?(fn: () => void, ms: number): () => void
}

const defaultSchedule = (fn: () => void, ms: number): (() => void) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

/**
 * A log of this page: lines not written yet, how many actions it holds
 * (written or waiting), and whether it was stopped. A stopped log stays
 * until the document is saved or closed, so nothing more is written for it:
 * a log never begins, or goes on, in the middle of a history.
 */
interface Log {
  lines: string[]
  count: number
  cancel: (() => void) | null
  off: boolean
  /** A start was asked for: the main process may hold a log to remove. */
  started: boolean
  /** The start request went out. */
  sent: boolean
  /** The sources kept beside the log, or on their way there. */
  sources: Set<SourceId>
}

/** The file the tab's history applies to, when its edits may be logged at all. */
function loggable(tab: RecoveryTab | undefined): { path: string; stamp: FileStamp } | null {
  // Encrypted, or not known to be otherwise: never on disk.
  if (!tab?.base || tab.info?.encrypted !== false) return null
  return tab.base
}

/** The source an action inserts pages from (a failed insert's too: the replay runs it again). */
function sourceOf(action: HistoryAction): SourceId | null {
  return action.kind === 'op' && action.op.type === 'insert-pdf' ? action.op.source : null
}

export function createRecoveryWriter({
  api,
  enabled,
  sourceBytes,
  debounceMs = 1000,
  schedule = defaultSchedule
}: RecoveryWriterDeps): RecoveryWriter {
  const logs = new Map<string, Log>()
  /**
   * The end of each document's line of requests to the main process, kept
   * apart from `logs`: a log begun after a clear must wait for that clear.
   */
  const chains = new Map<string, Promise<void>>()

  function then(docId: string, job: () => Promise<void>): Promise<void> {
    const next = (chains.get(docId) ?? Promise.resolve()).then(job).catch(() => {
      // The start and append jobs stop their log themselves; what is left
      // here (a stop or a clear that failed, the page going away) only
      // loses lines.
      console.error('The recovery log could not be written.')
    })
    chains.set(docId, next)
    void next.then(() => {
      if (chains.get(docId) === next) chains.delete(docId)
    })
    return next
  }

  function stop(log: Log): void {
    log.off = true
    log.lines = []
    log.cancel?.()
    log.cancel = null
  }

  /** Stops the log and marks it incomplete in the main process: it is never replayed. */
  function stopIncomplete(docId: string, log: Log): void {
    if (log.off) return
    stop(log)
    void then(docId, async () => {
      // A log stopped before its start went out was never begun there.
      if (log.sent) await api.recoveryStop(docId)
    })
  }

  function begin(docId: string, base: { path: string; stamp: FileStamp }, lines: string[], replaces?: string): Log {
    const log: Log = { lines, count: lines.length, cancel: null, off: false, started: true, sent: false, sources: new Set() }
    logs.set(docId, log)
    const meta = { id: docId, path: base.path, stamp: base.stamp, ...(replaces === undefined ? {} : { replaces }) }
    void then(docId, async () => {
      if (logs.get(docId) !== log || log.off) return
      log.sent = true
      let ok = false
      try {
        ok = await api.recoveryStart(meta)
      } catch {
        console.error('The recovery log could not be begun.')
      }
      if (!ok) stop(log)
    })
    return log
  }

  /**
   * Sends the source's bytes to be kept beside the log, after what was asked
   * for before (its start) and before the lines that come later. When that
   * fails the log stops, so the lines that need the source never go out.
   */
  function keepSource(docId: string, log: Log, id: SourceId): void {
    log.sources.add(id)
    void then(docId, async () => {
      if (log.off || logs.get(docId) !== log) return
      let ok = false
      try {
        const bytes = await sourceBytes(docId, id)
        if (log.off || logs.get(docId) !== log) return
        ok = bytes !== null && (await api.recoveryAddSource(docId, id, bytes))
      } catch {
        console.error('The pages inserted from another file could not be kept for recovery.')
      }
      if (!ok) stopIncomplete(docId, log)
    })
  }

  function flush(docId: string): Promise<void> {
    const log = logs.get(docId)
    if (!log) return chains.get(docId) ?? Promise.resolve()
    log.cancel?.()
    log.cancel = null
    if (log.off || log.lines.length === 0) return chains.get(docId) ?? Promise.resolve()
    const lines = log.lines
    log.lines = []
    return then(docId, async () => {
      if (log.off || logs.get(docId) !== log) return
      let ok = false
      try {
        ok = await api.recoveryAppend(docId, lines)
      } catch {
        console.error('The recovery log could not be written.')
      }
      if (!ok) stopIncomplete(docId, log)
    })
  }

  function clear(docId: string): Promise<void> {
    const log = logs.get(docId)
    if (!log) return chains.get(docId) ?? Promise.resolve()
    stop(log)
    logs.delete(docId)
    if (!log.started) return chains.get(docId) ?? Promise.resolve()
    return then(docId, () => api.recoveryClear(docId))
  }

  return {
    record(docId, tab, action, revision) {
      if (!enabled()) {
        void clear(docId)
        return
      }
      const base = loggable(tab)
      if (!base) return
      let log = logs.get(docId)
      if (!log) {
        // Only the first action of a history begins a log: one begun later
        // would miss what came before, and replay into something else. The
        // document stays unlogged until its next save or close.
        if (revision !== 1) {
          logs.set(docId, { lines: [], count: 0, cancel: null, off: true, started: false, sent: false, sources: new Set() })
          return
        }
        log = begin(docId, base, [])
      }
      if (log.off) return
      if (log.count + 1 !== revision) {
        // An action the log did not get: what it holds no longer adds up.
        stopIncomplete(docId, log)
        return
      }
      const source = sourceOf(action)
      if (source !== null && !log.sources.has(source)) keepSource(docId, log, source)
      log.count++
      log.lines.push(encodeAction(action))
      const current = log
      log.cancel ??= schedule(() => {
        current.cancel = null
        void flush(docId)
      }, debounceMs)
    },

    async flushAll() {
      await Promise.all([...logs.keys()].map(flush))
    },

    clear,

    async adopt(docId, tab, actions, { replaces, revision, sources = [] } = {}) {
      // The new log replaces any of this id in the main process (a start
      // empties the folder), so an old one is only dropped here.
      const old = logs.get(docId)
      if (old) {
        stop(old)
        logs.delete(docId)
      }
      const base = loggable(tab)
      if (!enabled() || !base || actions.length === 0) {
        await (chains.get(docId) ?? Promise.resolve())
        return true
      }
      const log = begin(docId, base, actions.map(encodeAction), replaces)
      log.count = revision ?? actions.length
      for (const source of sources) keepSource(docId, log, source)
      await flush(docId)
      return !log.off && logs.get(docId) === log
    }
  }
}

/**
 * Removes the logs of the open documents (`openIds`) as soon as
 * auto-recovery is turned off in the settings store, not only at their next
 * action. The logs a crash left (offered by RecoveryDialog) are not touched.
 * Returns a function that stops watching.
 */
export function watchAutoRecovery(writer: Pick<RecoveryWriter, 'clear'>, openIds: () => readonly string[]): () => void {
  return useSettings.subscribe(({ settings }, { settings: before }) => {
    if (before.autoRecovery && !settings.autoRecovery) {
      for (const id of openIds()) void writer.clear(id)
    }
  })
}

/** What restoring an offer needs (App.tsx gives it the tabs, the model and the main process). */
export interface RestoreDeps {
  api: Pick<Api, 'recoveryRead' | 'recoveryReadSource' | 'recoveryClear' | 'fontsRead'>
  /** Where the log's sources (and the Windows fonts its overlays name) are registered before the replay. */
  engine: Pick<EngineClient, 'addSource' | 'addFont'>
  tabs(): Tab[]
  /** Opens the file in a tab, or makes the tab that has it the active one. */
  open(path: string): Promise<void>
  /** Resolves with the tab once it is no longer loading; undefined when it was closed. */
  settled(id: string): Promise<Tab | undefined>
  model: Pick<DocModel, 'replay' | 'isUnsaved'> & {
    /** How long the document's history is (DocEditState.revision): undone edits count. */
    history(id: string): number
  }
  writer: Pick<RecoveryWriter, 'adopt'>
  close(id: string): void
}

/**
 * 'busy': the file is open in a tab that has edits of its own (two logs
 * never go into one document); 'failed': the log could not be read, does not
 * fit the file, or the engine refused it. Either way the log is kept.
 */
export type RestoreOutcome = 'restored' | 'busy' | 'failed'

const sameStamp = (a: FileStamp, b: FileStamp): boolean => a.size === b.size && a.mtimeMs === b.mtimeMs && a.ino === b.ino

/**
 * Brings an offer's edits back: the file is opened (or the clean tab that
 * has it already is used), the sources the log keeps are read back from its
 * side files (never from where they came from, which may have changed since)
 * and registered for the tab, the Windows fonts its overlays name are
 * readied, the whole log is replayed into it, and the log then goes on
 * under that tab's id (with the ids its notes have now, when an earlier
 * version of the app numbered them otherwise). A line that does not decode is a gap: nothing is
 * replayed then; so too a source that cannot be read back or registered,
 * or a font Windows no longer has. A replay the engine refuses leaves no half state behind: the
 * tab is closed (and one that was open before opens afresh). Never rejects.
 */
export async function restoreOffer(offer: RecoveryOffer, deps: RestoreDeps): Promise<RestoreOutcome> {
  let lines: string[] | null
  let sources: SourceId[] = []
  try {
    const read = await deps.api.recoveryRead(offer.id)
    lines = read?.lines ?? null
    sources = read?.sources ?? []
  } catch {
    lines = null
  }
  if (!lines || lines.length === 0) return 'failed'
  const actions: HistoryAction[] = []
  for (const line of lines) {
    const action = decodeAction(line)
    if (!action) return 'failed'
    actions.push(action)
  }

  const key = pathKey(offer.path)
  const find = (): Tab | undefined => deps.tabs().find((t) => pathKey(t.path) === key)
  const existed = find() !== undefined
  await deps.open(offer.path)
  const opened = find()
  const tab = opened && (await deps.settled(opened.id))
  if (!tab) return 'failed'
  if (tab.status === 'ready' && (deps.model.isUnsaved(tab.id) || deps.model.history(tab.id) > 0)) return 'busy'
  const fits =
    tab.status === 'ready' &&
    tab.info?.encrypted === false &&
    tab.base !== undefined &&
    pathKey(tab.base.path) === key &&
    sameStamp(tab.base.stamp, offer.stamp)
  if (!fits || !(await registerSources(offer.id, tab.id, sources, deps)) || !(await readyFonts(actions, deps))) {
    // A clean tab that was open before is left as it was (a source more in
    // the engine changes nothing in it).
    if (!existed) deps.close(tab.id)
    return 'failed'
  }
  let replayed: HistoryAction[]
  try {
    replayed = await deps.model.replay(tab.id, actions)
  } catch {
    deps.close(tab.id)
    if (existed) await deps.open(offer.path)
    return 'failed'
  }
  // The offer's log goes only once the tab's own log holds the same edits.
  const adopted = await deps.writer.adopt(tab.id, tab, replayed, {
    replaces: offer.id,
    revision: deps.model.history(tab.id),
    sources
  })
  if (adopted) {
    try {
      await deps.api.recoveryClear(offer.id)
    } catch {
      // Offered again at the next start, where its file is open with edits: refused as busy.
    }
  }
  return 'restored'
}

/** Reads each source of log `logId` back and registers it for document `docId`; false when one fails. */
async function registerSources(logId: string, docId: string, sources: SourceId[], deps: RestoreDeps): Promise<boolean> {
  for (const source of sources) {
    try {
      const bytes = await deps.api.recoveryReadSource(logId, source)
      if (!bytes || !(await deps.engine.addSource(docId, source, bytes)).ok) return false
    } catch {
      return false
    }
  }
  return true
}

/** Readies every Windows font an overlay op of `actions` names (see `readyFont`); false when one cannot be. */
async function readyFonts(actions: HistoryAction[], deps: RestoreDeps): Promise<boolean> {
  const fonts = new Set<OverlayFontId>()
  for (const action of actions) if (action.kind === 'op' && action.op.type === 'overlay' && action.op.font) fonts.add(action.op.font)
  for (const font of fonts) if (!(await readyFont(font, deps))) return false
  return true
}
