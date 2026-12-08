import { join, resolve } from 'node:path'
import { MAX_BOOKMARK_LABEL, type Bookmark } from '../shared/ipc'
import { isRecord, pathKey } from '../shared/util'
import { isAllowed } from './files'
import { readJson, writeJsonAtomic } from './jsonStore'

/**
 * The user's personal bookmarks, per file, in `<userData>/bookmarks.json`:
 * `{ version: 1, files: { [pathKey]: { path, usedAt, items } } }`. They never
 * go into the PDF.
 *
 * The file holds paths and the user's own labels, so it is personal data:
 * nothing about it is logged, and the page can only read or change the
 * bookmarks of a file it may read (the allow list), so a compromised page
 * cannot learn which other files the user marked. Every item the page sends
 * is checked here and dropped when it is not a bookmark. The main process is
 * one thread and the writes are synchronous, so the writes of several
 * windows never interleave.
 */

export const BOOKMARKS_FILE = 'bookmarks.json'
/** Bookmarks per file, at most. */
export const MAX_BOOKMARKS = 500
/** Files with bookmarks, at most: the one used least recently goes first. */
export const MAX_BOOKMARK_FILES = 1000
/** A label's length, in characters (code points), at most. */
export const MAX_LABEL = MAX_BOOKMARK_LABEL
/**
 * The whole file's size (its JSON, in UTF-8 bytes) at most: a change that
 * would make it larger is refused, so the page cannot grow the file without
 * bound (1000 files of 500 long labels would be well over 100 MB).
 */
export const MAX_STORE_BYTES = 5 * 1024 * 1024

/** C0 and C1 control characters and lone surrogates: never part of a label. */
const UNWANTED = /[\u0000-\u001f\u007f-\u009f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g

/** The label as kept: no control characters or lone surrogates, trimmed, at most MAX_LABEL characters. */
function cleanLabel(label: string): string {
  return Array.from(label.replace(UNWANTED, '').trim()).slice(0, MAX_LABEL).join('').trim()
}

interface FileEntry {
  path: string
  usedAt: number
  items: Bookmark[]
}

const ID = /^[0-9a-f-]{36}$/

let file: string | null = null
let files = new Map<string, FileEntry>()
let writable = false

const keyOf = (path: string): string => pathKey(resolve(path))

const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

/** The bookmarks among `x`: checked, labels trimmed, no id twice, at most MAX_BOOKMARKS, by page. */
function cleanItems(x: unknown): Bookmark[] {
  if (!Array.isArray(x)) return []
  const seen = new Set<string>()
  const items: Bookmark[] = []
  for (const item of x) {
    if (items.length >= MAX_BOOKMARKS) break
    if (!isRecord(item)) continue
    const { id, page, label, createdAt } = item
    if (typeof id !== 'string' || !ID.test(id) || seen.has(id)) continue
    if (typeof page !== 'number' || !Number.isSafeInteger(page) || page < 0) continue
    if (typeof label !== 'string' || !isTime(createdAt)) continue
    seen.add(id)
    items.push({ id, page, label: cleanLabel(label), createdAt })
  }
  // Stable: bookmarks of one page stay in the order they were given.
  return items.sort((a, b) => a.page - b.page)
}

/** Keeps the MAX_BOOKMARK_FILES entries used most recently. */
function capped(entries: Map<string, FileEntry>): Map<string, FileEntry> {
  if (entries.size <= MAX_BOOKMARK_FILES) return entries
  const kept = [...entries].sort(([, a], [, b]) => b.usedAt - a.usedAt).slice(0, MAX_BOOKMARK_FILES)
  return new Map(kept)
}

function validate(x: unknown): Map<string, FileEntry> {
  if (!isRecord(x) || x['version'] !== 1 || !isRecord(x['files'])) throw new Error('not a bookmarks file')
  const entries = new Map<string, FileEntry>()
  for (const entry of Object.values(x['files'])) {
    if (!isRecord(entry) || typeof entry['path'] !== 'string' || entry['path'] === '') continue
    const items = cleanItems(entry['items'])
    if (items.length === 0) continue
    const usedAt = isTime(entry['usedAt']) ? entry['usedAt'] : 0
    const key = keyOf(entry['path'])
    const other = entries.get(key)
    if (!other || other.usedAt < usedAt) entries.set(key, { path: entry['path'], usedAt, items })
  }
  return capped(entries)
}

/** Loads `bookmarks.json` from `userData`. */
export function initBookmarks(userData: string): void {
  file = join(userData, BOOKMARKS_FILE)
  try {
    files = readJson(file, new Map<string, FileEntry>(), validate)
    writable = true
  } catch {
    // The file is there but cannot be read: it is never overwritten this
    // run. No path in the message: it names the user's profile.
    console.warn('The bookmarks could not be read; changes to them are kept for this run only.')
    files = new Map()
    writable = false
  }
}

const asFile = (entries: Map<string, FileEntry>): unknown => ({ version: 1, files: Object.fromEntries(entries) })

/** The size of the file `entries` make, as writeJsonAtomic writes it. */
const storeBytes = (entries: Map<string, FileEntry>): number =>
  Buffer.byteLength(JSON.stringify(asFile(entries), null, 2), 'utf8')

function save(next: Map<string, FileEntry>): void {
  if (file === null) throw new Error('initBookmarks must be called first')
  files = next
  if (!writable) return
  try {
    writeJsonAtomic(file, asFile(next))
  } catch {
    // Kept in memory for this run; tried again with the next change.
    console.warn('The bookmarks could not be saved.')
  }
}

const copy = (items: Bookmark[]): Bookmark[] => items.map((b) => ({ ...b }))

/** The bookmarks of `path`, by page; none for a path the page may not read. */
export function getBookmarks(path: unknown): Bookmark[] {
  if (typeof path !== 'string' || !isAllowed(path)) return []
  return copy(files.get(keyOf(path))?.items ?? [])
}

/**
 * Replaces the bookmarks of `path` with the valid ones of `items` and
 * returns what is kept. An empty list removes the file's entry. A path the
 * page may not read changes nothing and gets an empty list. A change that
 * would make the file larger than MAX_STORE_BYTES changes nothing either:
 * the file's list stays as it was, and that is what is returned.
 */
export function setBookmarks(path: unknown, items: unknown): Bookmark[] {
  if (typeof path !== 'string' || !isAllowed(path)) return []
  const clean = cleanItems(items)
  const key = keyOf(path)
  const next = new Map(files)
  next.delete(key)
  if (clean.length > 0) next.set(key, { path: resolve(path), usedAt: Date.now(), items: clean })
  else if (!files.has(key)) return []
  const after = capped(next)
  if (clean.length > 0 && storeBytes(after) > MAX_STORE_BYTES) return getBookmarks(path)
  save(after)
  return copy(clean)
}
