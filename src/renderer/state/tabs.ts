// Open tabs. Pure state: no DOM, no window.api (see appTabs.ts for the app's
// instance). Page indices are 0-based.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import type { FileErrorCode, FileStamp, TabState } from '../../shared/ipc'
import type { ViewMode, ZoomSetting } from '../../shared/settings-schema'
import { pathKey } from '../../shared/util'
import type { DocInfo, OpenFailure, Rotation } from '../engine/types'

export interface Tab {
  id: string
  path: string
  name: string
  status: 'loading' | 'needs-password' | 'ready' | 'error'
  /** 'engine-stopped': the PDF engine failed, which says nothing about the file. */
  error?: OpenFailure | FileErrorCode | 'engine-stopped'
  info?: DocInfo
  /** The file as it was read or last saved; a save to its path checks it is still so. A tab that waits for a password has it too. */
  stamp?: FileStamp
  /**
   * The file the engine's document was opened (or last rebased) from: the
   * bytes its edit history applies to, which is what a recovery replays
   * onto. Usually `path` and `stamp`; it stays behind when a save wrote the
   * file but the engine could not take it over ('saved-not-reloaded'): the
   * file then holds that history already, and replaying it there would
   * apply it twice.
   */
  base?: { path: string; stamp: FileStamp }
  /** 0-based. */
  currentPage: number
  zoom: ZoomSetting
  viewMode: ViewMode
  /** The view rotation, on top of (and independent of) the pages' own /Rotate. */
  rotation: Rotation
}

export interface TabsState {
  tabs: Tab[]
  activeId: string | null
  /** Opens a tab per path; a file that is already open is activated instead. */
  openPaths(paths: string[]): void
  close(id: string): void
  activate(id: string): void
  update(id: string, patch: Partial<Tab>): void
  /** Puts `tab`, which has an id of its own, in the place of the tab `id`; it is the active one when that was. */
  replace(id: string, tab: Tab): void
  next(): void
  prev(): void
}

export interface TabsDeps {
  /** Zoom and view mode for new tabs. */
  getDefaults(): { zoom: ZoomSetting; viewMode: ViewMode }
  /** The 0-based page a file was last left on; 0 when unknown. */
  getLastPage(path: string): number
}

/**
 * The tabs the main process should remember (for the session and the recent
 * list), in tab order. A tab whose file failed to open is left out; one that
 * failed only because the engine stopped is kept, since its file is fine.
 * `active` is the active tab's index in the list, or -1. `isDirty` says
 * which tabs have unsaved changes (the document model knows).
 */
export function tabStates(
  tabs: Tab[],
  activeId: string | null,
  isDirty: (id: string) => boolean = () => false
): { tabs: TabState[]; active: number } {
  const kept = tabs.filter((t) => t.status !== 'error' || t.error === 'engine-stopped')
  return {
    tabs: kept.map((t) => ({ path: t.path, page: t.currentPage, opened: t.status === 'ready', dirty: isDirty(t.id) })),
    active: kept.findIndex((t) => t.id === activeId)
  }
}

/** The last part of a path, as a tab shows it. */
export function fileName(path: string): string {
  return path.slice(Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1)
}

export function createTabsStore(deps: TabsDeps): UseBoundStore<StoreApi<TabsState>> {
  return create<TabsState>()((set) => {
    const step = (delta: 1 | -1): void =>
      set(({ tabs, activeId }) => {
        const index = tabs.findIndex((t) => t.id === activeId)
        if (index < 0) return {}
        return { activeId: tabs[(index + delta + tabs.length) % tabs.length].id }
      })

    return {
      tabs: [],
      activeId: null,

      openPaths: (paths) =>
        set((state) => {
          if (paths.length === 0) return {}
          const tabs = [...state.tabs]
          let activeId = state.activeId
          for (const path of paths) {
            const key = pathKey(path)
            let tab = tabs.find((t) => pathKey(t.path) === key)
            if (!tab) {
              const { zoom, viewMode } = deps.getDefaults()
              tab = {
                id: crypto.randomUUID(),
                path,
                name: fileName(path),
                status: 'loading',
                currentPage: deps.getLastPage(path),
                zoom,
                viewMode,
                rotation: 0
              }
              tabs.push(tab)
            }
            activeId = tab.id
          }
          return tabs.length === state.tabs.length ? { activeId } : { tabs, activeId }
        }),

      close: (id) =>
        set(({ tabs, activeId }) => {
          const index = tabs.findIndex((t) => t.id === id)
          if (index < 0) return {}
          const rest = tabs.filter((t) => t.id !== id)
          if (activeId !== id) return { tabs: rest }
          // The tab that was to the right now sits at `index`; otherwise go left.
          const neighbour = rest[index] ?? rest[index - 1]
          return { tabs: rest, activeId: neighbour ? neighbour.id : null }
        }),

      activate: (id) => set(({ tabs }) => (tabs.some((t) => t.id === id) ? { activeId: id } : {})),

      update: (id, patch) =>
        set(({ tabs }) =>
          tabs.some((t) => t.id === id)
            ? { tabs: tabs.map((t) => (t.id === id ? { ...t, ...patch, id } : t)) }
            : {}
        ),

      replace: (id, tab) =>
        set(({ tabs, activeId }) =>
          tabs.some((t) => t.id === id)
            ? { tabs: tabs.map((t) => (t.id === id ? tab : t)), activeId: activeId === id ? tab.id : activeId }
            : {}
        ),

      next: () => step(1),
      prev: () => step(-1)
    }
  })
}
