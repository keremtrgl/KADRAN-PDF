// The user opens a file that is open in a tab already (from Explorer, the
// recent list, the open dialog, or dropped). When another program has
// changed it, the tab takes the new version: a second document is opened
// beside the old one, and only once it is there does a new tab take the old
// one's place. Until then, and whenever the new version cannot be shown,
// the old tab stays exactly as it is. Files are not watched. Free of DOM
// and window.api so it can be tested in Node.
import type { StoreApi } from 'zustand'
import type { Api, FileStamp } from '../../shared/ipc'
import { sameStamp } from '../../shared/stamp'
import type { EngineClient } from '../engine/client'
import type { DocInfo } from '../engine/types'
import { clampPage } from './docLoader'
import type { Tab, TabsState } from './tabs'

/**
 * What the user is told about a file that changed on disk (`reopen.*`):
 * 'loaded': the new version is shown; and why the tab still shows the old
 * one: 'unsaved' (it has unsaved changes), 'password' (the new one needs
 * one), 'notPdf' (it is no PDF any more), 'notLoaded' (it cannot be read
 * now, or is still being written, or the document is in use).
 */
export type ReopenNotice = 'loaded' | 'unsaved' | 'password' | 'notPdf' | 'notLoaded'

export interface ReopenDeps {
  store: Pick<StoreApi<TabsState>, 'getState'>
  api: Pick<Api, 'fileStamp' | 'readFile'>
  engine: Pick<EngineClient, 'open' | 'close'>
  /** True when the tab has anything the user could lose: unsaved changes, edits on their way or begun, or to be recovered. */
  isUnsaved(id: string): boolean
  /** True while something works with the tab's document (a save, a print job, a dialog about it). */
  isBusy(id: string): boolean
  /** Puts `tab` in the place of the tab `id`, whose document is then closed. */
  swap(id: string, tab: Tab): void
  tell(notice: ReopenNotice, tab: Tab): void
  wait?(ms: number): Promise<void>
}

/** A new version that cannot be loaded yet is tried this often, this long apart. */
const TRIES = 3
const RETRY_MS = 500

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Whether `bytes` have a PDF's header, and its end (a file still being written has not). */
function shapeOf(bytes: Uint8Array): { header: boolean; end: boolean } {
  const has = (part: Uint8Array, word: string): boolean => new TextDecoder('latin1').decode(part).includes(word)
  return { header: has(bytes.subarray(0, 1024), '%PDF-'), end: has(bytes.subarray(-2048), '%%EOF') }
}

export function createReopener({ store, api, engine, isUnsaved, isBusy, swap, tell, wait = sleep }: ReopenDeps): {
  /** The user opened the files of these open tabs again. Never rejects. */
  check(ids: readonly string[]): Promise<void>
} {
  const running = new Map<string, Promise<void>>()
  const tabOf = (id: string): Tab | undefined => store.getState().tabs.find((t) => t.id === id)

  const letGo = (id: string): void => {
    engine.close(id).catch((error: unknown) => console.error('A document could not be closed:', error))
  }

  /** The tab's file as it is now; null when it cannot be looked at. */
  async function stampOf(path: string): Promise<FileStamp | null> {
    const now = await api.fileStamp(path).catch(() => null)
    return now?.ok ? now.stamp : null
  }

  /** What came of one try; null when there is nothing to do or to say. */
  async function tryLoad(tab: Tab): Promise<ReopenNotice | null> {
    const { id, path, stamp: old } = tab
    /** Why the tab must stay as it is at this moment: undefined when it need not, null when it moved on by itself. */
    const held = (): ReopenNotice | null | undefined => {
      const now = tabOf(id)
      if (now?.status !== 'ready' || now.path !== path || now.stamp !== old) return null
      if (isUnsaved(id)) return 'unsaved'
      return isBusy(id) ? 'notLoaded' : undefined
    }

    const before = await stampOf(path)
    if (before && old && sameStamp(before, old)) return null
    let stays = held()
    if (stays !== undefined) return stays
    if (!before) return 'notLoaded'

    const file = await api.readFile(path).catch(() => null)
    if (!file?.ok) return 'notLoaded'
    const after = await stampOf(path)
    if (!after || !sameStamp(after, file.stamp)) return 'notLoaded'

    // Looked at first: the engine takes the bytes over.
    const { header, end } = shapeOf(file.bytes)
    const empty = file.bytes.length === 0
    const newId = crypto.randomUUID()
    let info: DocInfo
    try {
      const opened = await engine.open(newId, file.bytes)
      if (!opened.ok) {
        if (opened.reason === 'password-required') return 'password'
        return empty || (header && !end) ? 'notLoaded' : 'notPdf'
      }
      info = opened.info
    } catch (error) {
      // Says nothing about the file; the app tells when the engine is gone for good.
      console.error('The new version could not be opened:', error)
      return null
    }
    // The first part of a file that is still being written, "repaired".
    const partOnly = info.repaired && !end && !tab.info?.repaired
    // From here to the swap nothing is awaited: no edit can come between.
    stays = held()
    const now = tabOf(id)
    if (partOnly || stays !== undefined || !now) {
      letGo(newId)
      return stays === undefined ? 'notLoaded' : stays
    }
    swap(id, {
      ...now,
      id: newId,
      info,
      stamp: file.stamp,
      base: { path, stamp: file.stamp },
      currentPage: clampPage(now.currentPage, info.pageCount)
    })
    return 'loaded'
  }

  /** Loads the tab's file anew, as for a tab just opened. */
  function startOver(tab: Tab): void {
    swap(tab.id, {
      ...tab,
      id: crypto.randomUUID(),
      status: 'loading',
      error: undefined,
      info: undefined,
      stamp: undefined,
      base: undefined
    })
  }

  async function checkTab(id: string): Promise<void> {
    const tab = tabOf(id)
    if (!tab) return
    if (tab.status === 'error') {
      // The file may be there again, or whole. An engine that stopped has its own way back.
      if (tab.error !== 'engine-stopped' && !isBusy(id)) startOver(tab)
      return
    }
    if (tab.status === 'needs-password') {
      const stamp = await stampOf(tab.path)
      const now = tabOf(id)
      const changed = stamp && now?.stamp && !sameStamp(stamp, now.stamp)
      if (changed && now.status === 'needs-password' && !isBusy(id)) startOver(now)
      return
    }
    for (let n = 1; ; n++) {
      const now = tabOf(id)
      if (now?.status !== 'ready') return
      const outcome = await tryLoad(now)
      // Closed, or saved, meanwhile: there is nothing to say about the old version.
      if (outcome !== 'loaded' && tabOf(id)?.stamp !== now.stamp) return
      const again = outcome === 'notLoaded' || outcome === 'notPdf'
      if (!again || n >= TRIES) {
        if (outcome) tell(outcome, now)
        return
      }
      await wait(RETRY_MS)
    }
  }

  return {
    async check(ids) {
      for (const id of new Set(ids)) {
        let run = running.get(id)
        if (!run) {
          run = checkTab(id)
            .catch((error: unknown) => console.error('A file opened again could not be checked:', error))
            .finally(() => running.delete(id))
          running.set(id, run)
        }
        await run
      }
    }
  }
}
