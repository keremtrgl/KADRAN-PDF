// The personal bookmarks of the open files, as the page keeps them. The
// main process holds them (main/bookmarks.ts, in the user's profile, never
// in the PDF); this keeps a copy per file to show, and sends each change.
// Adding a bookmark never touches the document: the tab does not become
// unsaved and the file's bytes stay as they are.
//
// The changes of one file run one after another, each on the list the one
// before left, and the list shown is the one the main process answered
// with (it drops what it does not keep). Free of DOM and window.api so it
// can be tested in Node; the app uses the instance on window.api.
import { useEffect, useMemo } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import type { Api, Bookmark } from '../../shared/ipc'
import { pathKey } from '../../shared/util'

/** 'unsaved-page': the page was added (inserted) and not saved yet, so it has no page in the file to bookmark. */
export type AddOutcome = 'added' | 'exists' | 'failed' | 'unsaved-page'

/** The page origins of an open document (DocEditState.origins): for every page now, its index in the file. */
type Origins = (number | null)[] | null

export interface Bookmarks {
  /** The lists known so far, by the file's pathKey. */
  store: StoreApi<{ lists: Record<string, Bookmark[]> }>
  /** The file's list as known now (empty until loaded). */
  items(path: string): Bookmark[]
  /** Fetches the file's list from the main process. */
  load(path: string): Promise<void>
  /**
   * Bookmarks `page` as the document shows it now. The list holds pages of
   * the file as saved, so with `origins` the page is stored as the file's
   * page it came from (and looked for there). 'exists' when that page has a
   * bookmark already; 'unsaved-page' when it is not in the file yet (nothing
   * is stored); 'failed' when the main process did not keep it.
   */
  add(path: string, page: number, label: string, origins?: Origins): Promise<AddOutcome>
  rename(path: string, id: string, label: string): Promise<void>
  remove(path: string, id: string): Promise<void>
  /**
   * After a save: gives `to` the bookmarks of `from` (a Save As), replacing
   * those it had, and with `origins` (the written document's pages, see
   * `remapBookmarks`) moved to where their pages went, also when `to` is
   * `from`. Nothing to do for the same file without `origins`. The list
   * known for `to` changes at once, before it is written; when the write
   * fails it stays so (the next change sends it whole) and this resolves
   * false, else true.
   */
  copy(from: string, to: string, origins?: Origins): Promise<boolean>
}

const EMPTY: Bookmark[] = []

/**
 * The bookmarks as the pages are now: `origins` gives, for every page now,
 * its index in the file (null for a page that was not in it). A bookmark
 * follows its page there; one whose page is gone is dropped. Sorted by page.
 * With `origins` null (the pages are as in the file) the list itself comes
 * back.
 */
export function remapBookmarks(items: Bookmark[], origins: (number | null)[] | null): Bookmark[] {
  if (origins === null) return items
  const now = new Map<number, number>()
  origins.forEach((origin, page) => {
    if (origin !== null && !now.has(origin)) now.set(origin, page)
  })
  const mapped: Bookmark[] = []
  for (const item of items) {
    const page = now.get(item.page)
    if (page !== undefined) mapped.push(page === item.page ? item : { ...item, page })
  }
  return mapped.sort((a, b) => a.page - b.page)
}

export function createBookmarks(api: Pick<Api, 'getBookmarks' | 'setBookmarks'>): Bookmarks {
  const store = createStore<{ lists: Record<string, Bookmark[]> }>(() => ({ lists: {} }))
  const queues = new Map<string, Promise<unknown>>()
  /** How many jobs of each file are queued or running. */
  const waiting = new Map<string, number>()

  /** Runs `job` after the jobs of the file before it. */
  const run = <T>(key: string, job: () => Promise<T>): Promise<T> => {
    const before = queues.get(key) ?? Promise.resolve()
    waiting.set(key, (waiting.get(key) ?? 0) + 1)
    const counted = async (): Promise<T> => {
      try {
        return await job()
      } finally {
        const left = (waiting.get(key) ?? 1) - 1
        if (left > 0) waiting.set(key, left)
        else waiting.delete(key)
      }
    }
    const next = before.then(counted, counted)
    const tail = next.catch(() => {})
    queues.set(key, tail)
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key)
    })
    return next
  }
  const put = (key: string, items: Bookmark[]): void =>
    store.setState((state) => ({ lists: { ...state.lists, [key]: items } }))

  /** The file's list; fetched when not known yet. Inside the file's queue. */
  const current = async (path: string): Promise<Bookmark[]> => {
    const known = store.getState().lists[pathKey(path)]
    if (known) return known
    const fetched = await api.getBookmarks(path)
    put(pathKey(path), fetched)
    return fetched
  }

  /** Sends the list `change` makes of the file's list; null from `change` sends nothing. */
  const mutate = (path: string, change: (items: Bookmark[]) => Bookmark[] | null): Promise<Bookmark[] | null> => {
    const key = pathKey(path)
    return run(key, async () => {
      try {
        const next = change(await current(path))
        if (next === null) return null
        const kept = await api.setBookmarks(path, next)
        put(key, kept)
        return kept
      } catch (error) {
        console.error('The bookmarks could not be saved:', error)
        return null
      }
    })
  }

  return {
    store,
    items: (path) => store.getState().lists[pathKey(path)] ?? EMPTY,
    load: (path) =>
      run(pathKey(path), async () => {
        try {
          put(pathKey(path), await api.getBookmarks(path))
        } catch (error) {
          console.error('The bookmarks could not be loaded:', error)
        }
      }),
    async add(path, page, label, origins = null) {
      let saved = page
      if (origins !== null) {
        if (!Number.isInteger(page) || page < 0 || page >= origins.length) return 'failed'
        const origin = origins[page]
        if (origin === null) return 'unsaved-page'
        saved = origin
      }
      const id = crypto.randomUUID()
      let exists = false
      const kept = await mutate(path, (items) => {
        exists = items.some((b) => b.page === saved)
        return exists ? null : [...items, { id, page: saved, label, createdAt: Date.now() }]
      })
      if (exists) return 'exists'
      return kept?.some((b) => b.id === id) ? 'added' : 'failed'
    },
    async rename(path, id, label) {
      await mutate(path, (items) =>
        items.some((b) => b.id === id && b.label !== label)
          ? items.map((b) => (b.id === id ? { ...b, label } : b))
          : null
      )
    },
    async remove(path, id) {
      await mutate(path, (items) => (items.some((b) => b.id === id) ? items.filter((b) => b.id !== id) : null))
    },
    async copy(from, to, origins = null) {
      const same = pathKey(from) === pathKey(to)
      if (same && origins === null) return true
      // Shown at once: the document's origins are already gone (it was
      // moved onto the file), so the old list must not show meanwhile. Not
      // while a change of the same file waits: it would build on the list
      // shown (pages of the new file) with a page of the old one.
      const known = store.getState().lists[pathKey(from)]
      const shown = known && !(same && waiting.has(pathKey(to))) && remapBookmarks(known, origins)
      if (shown) put(pathKey(to), shown)
      if (same) {
        // Remapped once: the list shown is that already, unless a change
        // that came before replaced it meanwhile.
        return (await mutate(to, (items) => (items === shown ? items : remapBookmarks(items, origins)))) !== null
      }
      let items: Bookmark[]
      try {
        items = await run(pathKey(from), () => current(from))
      } catch (error) {
        console.error('The bookmarks could not be copied:', error)
        return false
      }
      return (await mutate(to, () => remapBookmarks(items, origins))) !== null
    }
  }
}

let shared: Bookmarks | null = null

/** The app's bookmarks, on window.api. */
export function appBookmarks(): Bookmarks {
  shared ??= createBookmarks(window.api)
  return shared
}

/**
 * Bookmarks `page` of the document (as it shows now, see `Bookmarks.add`)
 * and tells the user, by i18n key, when that did not work.
 */
export async function bookmarkPage(
  marks: Pick<Bookmarks, 'add'>,
  path: string,
  page: number,
  origins: Origins,
  notify: (key: string) => void
): Promise<void> {
  const outcome = await marks.add(path, page, '', origins)
  if (outcome === 'exists') notify('bookmarks.exists')
  else if (outcome === 'failed') notify('bookmarks.notAdded')
  else if (outcome === 'unsaved-page') notify('bookmarks.newPage')
}

/**
 * The bookmarks of the file at `path` (none without one), loaded afresh when
 * the path changes, shown as the pages are now (`remapBookmarks` with the
 * document's `origins`).
 */
export function useBookmarks(
  path: string | undefined,
  origins: (number | null)[] | null = null
): {
  items: Bookmark[]
  add(page: number, label: string): void
  rename(id: string, label: string): void
  remove(id: string): void
} {
  const marks = appBookmarks()
  const key = path === undefined ? undefined : pathKey(path)
  const stored = useStore(marks.store, (state) => (key === undefined ? EMPTY : (state.lists[key] ?? EMPTY)))
  const items = useMemo(() => remapBookmarks(stored, origins), [stored, origins])
  useEffect(() => {
    if (path !== undefined) void marks.load(path)
  }, [marks, path])
  return useMemo(
    () => ({
      items,
      add: (page: number, label: string) => {
        if (path !== undefined) void marks.add(path, page, label, origins)
      },
      rename: (id: string, label: string) => {
        if (path !== undefined) void marks.rename(path, id, label)
      },
      remove: (id: string) => {
        if (path !== undefined) void marks.remove(path, id)
      }
    }),
    [items, marks, path, origins]
  )
}
