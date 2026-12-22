// Keeps the engine's documents in step with the tabs: a new tab's file is
// read and opened under the tab's id, a closed tab's document is closed.
// Free of DOM and window.api so it can be tested in Node.
import type { StoreApi } from 'zustand'
import type { Api, FileStamp } from '../../shared/ipc'
import type { EngineClient } from '../engine/client'
import type { Tab, TabsState } from './tabs'

export interface DocLoaderDeps {
  store: Pick<StoreApi<TabsState>, 'getState' | 'subscribe'>
  readFile: Api['readFile']
  engine: Pick<EngineClient, 'open' | 'close'>
  /** Called after a tab with an open document was closed, e.g. to drop its cached bitmaps. */
  onClosed?(id: string): void
}

/** A page index that is safe to use with a document of `pageCount` pages. */
export function clampPage(page: number, pageCount: number): number {
  if (Number.isNaN(page)) return 0
  return Math.max(0, Math.min(Math.trunc(page), pageCount - 1))
}

export interface DocLoader {
  /** Stops reacting to the store; documents open in the engine are left as they are. */
  detach(): void
  /**
   * Tries `password` on a tab that waits for one. 'wrong' leaves the tab
   * waiting; 'done' means the tab moved on (ready or error) or was not
   * waiting at all. The password is passed on to the engine and kept nowhere.
   */
  unlock(id: string, password: string): Promise<'wrong' | 'done'>
}

/**
 * Starts loading the tabs that are waiting (`status: 'loading'`) and every
 * tab opened from now on.
 */
export function attachDocLoader({ store, readFile, engine, onClosed }: DocLoaderDeps): DocLoader {
  let attached = true
  /** Tabs this loader is working on right now. */
  const loading = new Set<string>()
  /** The file of each tab that waits for a password, so it is read once. */
  const locked = new Map<string, { bytes: Uint8Array; stamp: FileStamp }>()

  const hasTab = (id: string): boolean => store.getState().tabs.some((t) => t.id === id)

  function closeDoc(id: string): void {
    // The tab is gone; there is no one left to tell about a failure.
    engine.close(id).catch(() => {})
    onClosed?.(id)
  }

  const update = (id: string, patch: Partial<Tab>): void => {
    if (attached) store.getState().update(id, patch)
  }

  /**
   * Opens `bytes` for the tab and records the outcome, with the `stamp` of
   * the file they were read from; 'wrong' for a wrong password.
   */
  async function openDoc(
    id: string,
    bytes: Uint8Array,
    stamp: FileStamp,
    password?: string
  ): Promise<'wrong' | 'done'> {
    let result
    try {
      result = await (password === undefined ? engine.open(id, bytes) : engine.open(id, bytes, password))
    } catch (error) {
      // The engine failed, which says nothing about the file. When its worker
      // is gone for good the app offers a restart, and the tab comes back.
      locked.delete(id)
      const stopped = error instanceof Error && error.name === 'EngineWorkerError'
      update(id, { status: 'error', error: stopped ? 'engine-stopped' : 'read-failed' })
      return 'done'
    }
    if (!attached) return 'done'
    if (!result.ok) {
      if (result.reason === 'wrong-password' && password !== undefined && hasTab(id)) return 'wrong'
      if (result.reason === 'password-required' && hasTab(id)) {
        locked.set(id, { bytes, stamp })
        update(id, { status: 'needs-password', stamp })
        return 'done'
      }
      locked.delete(id)
      update(id, { status: 'error', error: result.reason })
      return 'done'
    }
    locked.delete(id)
    // Closed while it was opening: `sync` did not see it as open.
    if (!hasTab(id)) {
      closeDoc(id)
      return 'done'
    }
    const current = store.getState().tabs.find((t) => t.id === id)
    update(id, {
      status: 'ready',
      error: undefined,
      info: result.info,
      stamp,
      base: { path: current?.path ?? '', stamp },
      // A remembered page can be anything: the file may have changed since.
      currentPage: clampPage(current?.currentPage ?? 0, result.info.pageCount)
    })
    return 'done'
  }

  async function load(tab: Tab): Promise<void> {
    const { id } = tab
    let file
    try {
      file = await readFile(tab.path)
    } catch {
      update(id, { status: 'error', error: 'read-failed' })
      return
    }
    if (!file.ok) {
      update(id, { status: 'error', error: file.code })
      return
    }
    if (!attached || !hasTab(id)) return
    await openDoc(id, file.bytes, file.stamp)
  }

  async function unlock(id: string, password: string): Promise<'wrong' | 'done'> {
    const file = locked.get(id)
    const tab = store.getState().tabs.find((t) => t.id === id)
    if (!attached || !file || tab?.status !== 'needs-password') return 'done'
    return openDoc(id, file.bytes, file.stamp, password)
  }

  function sync(tabs: Tab[], previous: Tab[]): void {
    for (const tab of tabs) {
      if (tab.status === 'loading' && !loading.has(tab.id)) {
        loading.add(tab.id)
        void load(tab).finally(() => loading.delete(tab.id))
      }
    }
    // Only a ready tab has a document in the engine: one that failed to open
    // or still waits for its password has nothing to close.
    const alive = new Set(tabs.map((t) => t.id))
    for (const tab of previous) {
      if (alive.has(tab.id)) continue
      locked.delete(tab.id)
      if (tab.status === 'ready') closeDoc(tab.id)
    }
  }

  sync(store.getState().tabs, [])
  const unsubscribe = store.subscribe((state, previous) => {
    if (attached && state.tabs !== previous.tabs) sync(state.tabs, previous.tabs)
  })
  return {
    detach() {
      attached = false
      locked.clear()
      unsubscribe()
    },
    unlock
  }
}
