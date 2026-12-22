// What the renderer opens when it starts, keeping the session and the
// recent list in step with its tabs, and noticing a page that hangs. Free of
// Electron so it can be unit tested; index.ts and ipc.ts wire it up.
import { resolve } from 'node:path'
import type { TabState } from '../shared/ipc'
import { isRecord } from '../shared/util'
import { isLocalDrivePath, pdfPathsFromArgv } from './files'
import type { SessionEntry } from './session'

/** One open tab as the renderer reports it. */
export type ReportedTab = TabState

export interface TabsReport {
  tabs: ReportedTab[]
  /** Index into `tabs`, or -1. */
  active: number
}

/** Windows paths are case-insensitive. */
const key = (path: string): string => path.toLowerCase()

export interface PathQueue {
  push(paths: string[]): void
  /** Puts `paths` before the ones already waiting. */
  unshift(paths: string[]): void
  /** The waiting paths, in order; the queue is empty afterwards. */
  take(): string[]
  /** Whether any path waits. */
  waiting(): boolean
}

/**
 * Paths that wait for the renderer to ask for them: those from the command
 * line, and those a second instance passed while the page was not ready. The
 * renderer asks on every load, so a reload never loses them.
 */
export function createPathQueue(initial: string[] = []): PathQueue {
  let items = [...initial]
  return {
    push: (paths) => {
      items.push(...paths)
    },
    unshift: (paths) => {
      items = [...paths, ...items]
    },
    take: () => {
      const taken = items
      items = []
      return taken
    },
    waiting: () => items.length > 0
  }
}

/**
 * True when a command line names a PDF that is not there (a shortcut to a
 * file since moved or deleted): `pdfPathsFromArgv` leaves it out, and the
 * user is told. The program itself (the first argument) and switches do not
 * count.
 */
export function namesMissingPdf(argv: string[], cwd: string): boolean {
  const there = new Set(pdfPathsFromArgv(argv, cwd))
  return argv.slice(1).some((arg) => !arg.startsWith('-') && /\.pdf$/i.test(arg) && !there.has(resolve(cwd, arg)))
}

export interface StartupChoice {
  /** The files to open now; none means the Welcome screen. */
  open: string[]
  /** The session as it should be saved (files that are gone are left out). */
  session: string[]
  /** Of these, the 'unreachable' ones (see createTabTracker, setAbsent); null when the session was not used. */
  absent: string[] | null
}

/**
 * A session file as start finds it: there; gone from a drive that is there
 * (dropped from the session); or on a drive that is not there now, does not
 * answer, or cannot be looked at (a USB stick, a mapped drive offline: not
 * opened, but kept in the session for when it is back).
 */
export type FileState = 'present' | 'missing' | 'unreachable'

/** How long start waits for a drive's first answer (sessionFileStates). */
export const DRIVE_LIMIT_MS = 2000

interface StatLike {
  isFile(): boolean
  isDirectory(): boolean
}

/** A promise's value, or 'late' once `ms` passed. */
async function within<T>(promise: Promise<T>, ms: number): Promise<T | 'late'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), ms)
  })
  try {
    return await Promise.race([promise, late])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The state of each session file (see FileState), asynchronously and with a
 * time limit, so a slow or dead mapped drive does not hold up the start. Each
 * drive's root is asked once, within `limitMs`; a drive that is not there,
 * or does not answer, makes every file on it 'unreachable' without asking
 * after any of them. A path that is not on a drive is 'missing'.
 */
export async function sessionFileStates(
  paths: readonly string[],
  deps: { stat(path: string): Promise<StatLike>; limitMs?: number }
): Promise<Map<string, FileState>> {
  const limit = deps.limitMs ?? DRIVE_LIMIT_MS
  const roots = new Map<string, Promise<boolean>>()
  const rootThere = (drive: string): Promise<boolean> => {
    let known = roots.get(drive)
    if (!known) {
      known = within(
        deps.stat(`${drive}\\`).then(
          (info) => info.isDirectory(),
          () => false
        ),
        limit
      ).then((answer) => answer === true)
      roots.set(drive, known)
    }
    return known
  }
  const stateOf = async (path: string): Promise<FileState> => {
    if (!isLocalDrivePath(path)) return 'missing'
    if (!(await rootThere(path.slice(0, 2).toUpperCase()))) return 'unreachable'
    const answer = await within(
      deps.stat(path).then(
        (info): FileState => (info.isFile() ? 'present' : 'missing'),
        (error: NodeJS.ErrnoException): FileState =>
          error?.code === 'ENOENT' || error?.code === 'ENOTDIR' ? 'missing' : 'unreachable'
      ),
      limit
    )
    return answer === 'late' ? 'unreachable' : answer
  }
  const states = await Promise.all(paths.map(stateOf))
  return new Map(paths.map((path, i) => [path, states[i]!]))
}

/**
 * Files named on the app's own command line win and are the only ones
 * opened. Otherwise the last session is restored when the setting allows it
 * (files that have gone missing are skipped without a word and dropped from
 * the session; those on a drive that is not there now are skipped but kept,
 * see FileState), followed by any
 * queued files, e.g. from a second instance that came during startup; a file
 * is opened once even when it is in both.
 */
export function chooseStartupPaths({
  queued,
  commandLine,
  restoreTabs,
  session,
  exists
}: {
  queued: string[]
  /** True when the app's own command line named PDFs. */
  commandLine: boolean
  restoreTabs: boolean
  session: string[]
  exists(path: string): FileState
}): StartupChoice {
  if ((commandLine && queued.length > 0) || !restoreTabs) return { open: queued, session, absent: null }
  const present = session.filter((path) => exists(path) === 'present')
  const kept = session.filter((path) => exists(path) !== 'missing')
  const absent = session.filter((path) => exists(path) === 'unreachable')
  const seen = new Set<string>()
  const open = [...present, ...queued].filter((p) => {
    const k = key(p)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  return { open, session: kept, absent }
}

/**
 * What a page that asks for its startup paths gets (chooseStartupPaths). The
 * drives of the session are asked only when the session is used: a file the
 * command line names opens at once, however long a dead drive would take.
 */
export async function startupChoice({
  queue,
  commandLine,
  restoreTabs,
  session,
  stat,
  ready
}: {
  queue: PathQueue
  commandLine: boolean
  restoreTabs: boolean
  session: string[]
  stat(path: string): Promise<StatLike>
  /** Called when the drives have answered, just before the queue is taken. */
  ready(): void
}): Promise<StartupChoice> {
  const used = restoreTabs && !(commandLine && queue.waiting())
  // Asynchronous and time-limited: a slow or dead mapped drive does not hold
  // up the start, and a drive that is not there keeps its tabs in the session
  // for when it is back (FileState).
  const states = used ? await sessionFileStates(session, { stat }) : new Map<string, FileState>()
  ready()
  return chooseStartupPaths({
    queued: queue.take(),
    commandLine,
    restoreTabs: used,
    session,
    exists: (path) => states.get(path) ?? 'missing'
  })
}

/** The most tabs a report is taken with; any after them are left out. */
export const MAX_REPORTED_TABS = 500
/** The longest path Windows can name (in UTF-16 code units). */
export const MAX_PATH_LENGTH = 32_767

/**
 * Checks a report from the renderer, which is untrusted. Tabs with a bad
 * shape, or a path that is too long, not on a local drive or not allowed,
 * are dropped, and only the first MAX_REPORTED_TABS are looked at. Returns
 * null when the report as a whole is not one.
 */
export function parseTabsReport(x: unknown, isAllowed: (path: string) => boolean): TabsReport | null {
  if (!isRecord(x) || !Array.isArray(x.tabs)) return null
  const tabs: ReportedTab[] = []
  let active = -1
  x.tabs.slice(0, MAX_REPORTED_TABS).forEach((t: unknown, index) => {
    if (!isRecord(t)) return
    const { path, page, opened, dirty } = t
    if (typeof path !== 'string' || path.length > MAX_PATH_LENGTH) return
    if (!isLocalDrivePath(path) || !isAllowed(path)) return
    if (typeof page !== 'number' || !Number.isInteger(page) || page < 0) return
    if (typeof opened !== 'boolean') return
    if (index === x.active) active = tabs.length
    // Anything but true counts as saved. The question before closing reads
    // every tab's mark through reportsUnsaved, not this list.
    tabs.push({ path, page, opened, dirty: dirty === true })
  })
  return { tabs, active }
}

/**
 * True when any tab of a report says it has unsaved changes; null when `x`
 * is not a report. Every tab counts, also those `parseTabsReport` leaves out
 * (a file on a network share, one past MAX_REPORTED_TABS): the question
 * before closing must not miss a document because it is not remembered in
 * the session. Like `parseTabsReport`, anything but true counts as saved.
 */
export function reportsUnsaved(x: unknown): boolean | null {
  if (!isRecord(x) || !Array.isArray(x.tabs)) return null
  return x.tabs.some((t: unknown) => isRecord(t) && t.dirty === true)
}

export interface TabTrackerDeps {
  touchRecent(path: string, page: number): void
  /** Several files at once, in order (the last one ends up in front), with one write. */
  touchRecentMany(entries: { path: string; lastPage: number }[]): void
  /** The open tabs, and the session's files that are kept besides them (see setAbsent and sessionToSave). */
  setSession(paths: string[], absent: SessionEntry[]): void
  /** Whether files on a drive that is not there are to be kept: only while tabs are reopened at start. */
  keepsAbsent(): boolean
  /** Runs `fn` after a while; returns a function that cancels it. */
  schedule(fn: () => void, ms: number): () => void
}

/**
 * The session to save: the open tabs, `writable` as main knows them, then the
 * files kept besides them (`absent`), as they were. A tab whose file could not
 * be opened keeps what an absent entry says of that very path: the page names
 * the tabs, so one that only looks the same (another case, a letter that
 * folds to the same one) gets nothing of it, and the entry stays. At most MAX_REPORTED_TABS
 * absent files are kept, the ones that joined last first, so that files whose
 * drive never comes back cannot pile up.
 */
export function sessionToSave(
  tabs: string[],
  absent: SessionEntry[],
  isWritable: (path: string) => boolean
): SessionEntry[] {
  // By the exact path, never by `key`: this decides what may be written.
  const known = new Map(absent.map((entry) => [entry.path, entry.writable]))
  const open = tabs.map((path) => ({ path, writable: isWritable(path) || known.get(path) === true }))
  const inTabs = new Set(tabs)
  return [...open, ...absent.filter((entry) => !inTabs.has(entry.path)).slice(0, MAX_REPORTED_TABS)]
}

/** How long page changes are gathered before they are written to the recent list. */
export const PAGE_WRITE_DELAY_MS = 1000

export interface TabTracker {
  report(next: TabsReport): void
  /** Another page takes over: that it has no tabs yet does not mean that the user closed them. */
  newPage(): void
  /**
   * The session's files on a drive that is not there now: saved with every
   * session from now on, so they open once the drive is back. One goes when
   * the user opened it (from then on its tab counts); all go when the user
   * closes every tab, or when a session is saved while tabs are not to be
   * reopened (keepsAbsent).
   */
  setAbsent(entries: SessionEntry[]): void
  /** The paths of the last reported tabs, in tab order. */
  paths(): string[]
  /** Writes page changes that are still waiting. */
  flush(): void
  /** For closing: writes every opened tab's page (the active one last) and the session. */
  close(): void
}

/**
 * Follows the renderer's tabs. The renderer reports every change at once and
 * this side does the writing, so closing the app never waits on the page:
 * the session is saved when the set of tabs changes, a file is put on the
 * recent list as soon as it opens, and the page being read is written a
 * moment after the user stops turning pages, and again on close.
 */
export function createTabTracker({
  touchRecent,
  touchRecentMany,
  setSession,
  keepsAbsent,
  schedule
}: TabTrackerDeps): TabTracker {
  let current: TabsReport = { tabs: [], active: -1 }
  /** What was last saved; null until the first save, so the first report always writes. */
  let saved: string[] | null = null
  let absent: SessionEntry[] = []
  /** The page now loaded has had a document open. */
  let hadOpen = false
  /** Page changes not yet written, by path key. */
  const dirty = new Map<string, ReportedTab>()
  let cancel: (() => void) | null = null

  const sameList = (a: string[], b: string[]): boolean =>
    a.length === b.length && a.every((p, i) => key(p) === key(b[i]))

  function saveSession(paths: string[]): void {
    saved = paths
    if (!keepsAbsent()) absent = []
    setSession(paths, absent)
  }

  function flush(): void {
    cancel?.()
    cancel = null
    const waiting = [...dirty.values()]
    dirty.clear()
    if (waiting.length > 0) touchRecentMany(waiting.map((t) => ({ path: t.path, lastPage: t.page })))
  }

  return {
    report(next) {
      const before = new Map(current.tabs.map((t) => [key(t.path), t]))
      current = next
      for (const tab of next.tabs) {
        if (!tab.opened) continue
        const prev = before.get(key(tab.path))
        if (!prev?.opened) {
          // Just opened: on the list now, so the Welcome screen shows it.
          dirty.delete(key(tab.path))
          touchRecent(tab.path, tab.page)
        } else if (prev.page !== tab.page) {
          dirty.set(key(tab.path), tab)
          if (!cancel) {
            cancel = schedule(() => {
              cancel = null
              flush()
            }, PAGE_WRITE_DELAY_MS)
          }
        }
      }
      // Exact paths: an entry carries a write permission (see sessionToSave).
      const opened = new Set(next.tabs.filter((t) => t.opened).map((t) => t.path))
      if (opened.size > 0) {
        hadOpen = true
        absent = absent.filter((entry) => !opened.has(entry.path))
      } else if (next.tabs.length === 0 && hadOpen) {
        absent = []
      }
      const paths = next.tabs.map((t) => t.path)
      if (saved === null || !sameList(paths, saved)) saveSession(paths)
    },
    newPage() {
      hadOpen = false
    },
    setAbsent(entries) {
      absent = entries
    },
    paths: () => current.tabs.map((t) => t.path),
    flush,
    close() {
      cancel?.()
      cancel = null
      dirty.clear()
      // No report yet (the page failed to load, or the app closed while it
      // started): what is saved is still the last session, so keep it.
      if (saved === null) return
      const { tabs, active } = current
      const order = tabs.filter((_, i) => i !== active)
      if (active >= 0) order.push(tabs[active])
      const opened = order.filter((t) => t.opened).map((t) => ({ path: t.path, lastPage: t.page }))
      if (opened.length > 0) touchRecentMany(opened)
      saveSession(tabs.map((t) => t.path))
    }
  }
}

/** How long a page that stopped answering is given to come back by itself. */
export const HANG_KILL_MS = 10_000

export interface HangWatch {
  /** The page stopped answering. */
  unresponsive(): void
  /** The page answers again. */
  responsive(): void
}

/**
 * Notices a page that hangs. One that stays unresponsive for HANG_KILL_MS
 * has its process ended by `kill`; the app then brings it back with its
 * tabs, as after a crash. A page that answers again in time is left alone,
 * and so is one for which `canKill` says no (its developer tools are open:
 * a page held at a breakpoint is not hung).
 */
export function createHangWatch({
  schedule,
  kill,
  canKill
}: {
  /** Runs `fn` after a while; returns a function that cancels it. */
  schedule(fn: () => void, ms: number): () => void
  kill(): void
  canKill(): boolean
}): HangWatch {
  let cancel: (() => void) | null = null
  return {
    unresponsive() {
      if (cancel) return
      cancel = schedule(() => {
        cancel = null
        if (canKill()) kill()
      }, HANG_KILL_MS)
    },
    responsive() {
      cancel?.()
      cancel = null
    }
  }
}
