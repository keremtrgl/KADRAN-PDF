// The app's tabs store, wired to the main process through window.api.
import type { RecentEntry } from '../../shared/ipc'
import type { Settings } from '../../shared/settings-schema'
import { pathKey } from '../../shared/util'
import { loadSettings, useSettings } from './settings'
import { createTabsStore, tabStates } from './tabs'

let recent: RecentEntry[] = []

/**
 * Reads the settings and the recent files the store reads its defaults
 * from. The settings are read again too, in case they could not be read
 * as the page started.
 */
export async function loadTabDefaults(): Promise<void> {
  ;[, recent] = await Promise.all([loadSettings(), window.api.getRecent()])
}

/** The settings, from the one settings store. */
export function tabSettings(): Settings {
  return useSettings.getState().settings
}

let queue: Promise<void> = Promise.resolve()

/**
 * Opens tabs for the paths with defaults that are fresh at that moment: the
 * settings and the recent list are read again first, so a zoom default
 * changed or a page left since the last open is honoured. Calls take effect
 * in the order they were made.
 */
export function openPaths(paths: string[]): Promise<void> {
  queue = queue
    .then(async () => {
      try {
        await loadTabDefaults()
      } catch {
        // Opening the file matters more than its defaults; the last known ones apply.
      }
      useTabs.getState().openPaths(paths)
    })
    // One open that fails must not keep the later ones from running; the
    // returned promise never rejects.
    .catch((error: unknown) => console.error('Opening files failed:', error))
  return queue
}

export const useTabs = createTabsStore({
  getDefaults: () => {
    const { defaultZoom, defaultViewMode } = tabSettings()
    return { zoom: defaultZoom, viewMode: defaultViewMode }
  },
  getLastPage: (path) => {
    const key = pathKey(path)
    return recent.find((e) => pathKey(e.path) === key)?.lastPage ?? 0
  }
})

let startupAsked = false

/**
 * Opens what the main process has for this page load: files from the command
 * line or a second instance, else the restored session (each at its last
 * page). Asked once per page load; a reload asks again.
 */
export function openStartupFiles(): Promise<void> {
  if (startupAsked) return Promise.resolve()
  startupAsked = true
  return window.api.getStartupPaths().then(
    (paths) => (paths.length > 0 ? openPaths(paths) : undefined),
    (error: unknown) => console.error('The startup files could not be fetched:', error)
  )
}

/** Which tabs have unsaved changes, and a way to hear when that changes. */
export interface DirtySource {
  isDirty(id: string): boolean
  /** Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void
}

/**
 * Tells the main process about every change to the tabs (which are open,
 * which page each is on, which have unsaved changes), so that it can save
 * the session and the recent list without asking the page when the app
 * closes. Returns an unsubscribe function.
 */
export function reportTabsToMain(dirty?: DirtySource): () => void {
  let last = ''
  const report = (): void => {
    const { tabs, activeId } = useTabs.getState()
    const { tabs: states, active } = tabStates(tabs, activeId, dirty?.isDirty)
    const key = JSON.stringify([states, active])
    if (key === last) return
    last = key
    window.api.reportTabs(states, active)
  }
  const stopTabs = useTabs.subscribe(report)
  const stopDirty = dirty?.subscribe(report)
  return () => {
    stopTabs()
    stopDirty?.()
  }
}
