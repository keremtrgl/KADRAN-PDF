import { basename, join, resolve } from 'node:path'
import type { RecentEntry } from '../shared/ipc'
import { loadJson, writeJsonAtomic } from './jsonStore'

export const MAX_RECENT = 20

let file: string | null = null
let entries: RecentEntry[] = []
let writable = false

function isEntry(x: unknown): x is RecentEntry {
  if (typeof x !== 'object' || x === null) return false
  const e = x as Record<string, unknown>
  return (
    typeof e.path === 'string' &&
    e.path !== '' &&
    typeof e.name === 'string' &&
    typeof e.lastPage === 'number' &&
    Number.isFinite(e.lastPage) &&
    typeof e.openedAt === 'number' &&
    Number.isFinite(e.openedAt)
  )
}

function validateRecent(x: unknown): RecentEntry[] {
  if (!Array.isArray(x)) throw new Error('recent.json must hold a list')
  return x
    .filter(isEntry)
    .slice(0, MAX_RECENT)
    .map(({ path, name, lastPage, openedAt }) => ({ path, name, lastPage, openedAt }))
}

/** Two spellings of one Windows path are the same entry. */
function sameFile(a: string, b: string): boolean {
  return resolve(a).toLowerCase() === resolve(b).toLowerCase()
}

function save(next: RecentEntry[]): void {
  if (file === null) throw new Error('initRecent must be called first')
  if (writable) writeJsonAtomic(file, next)
  entries = next
}

/** Loads `recent.json` from `dir` (the main process passes `userData`). */
export function initRecent(dir: string): void {
  file = join(dir, 'recent.json')
  const loaded = loadJson(file, [], validateRecent)
  entries = loaded.value
  writable = loaded.writable
}

/** Newest first, at most `MAX_RECENT` entries. */
export function getRecent(): RecentEntry[] {
  return entries
}

/** `list` with `path` at the front, replacing an older entry for the same file. */
function touched(list: RecentEntry[], path: string, lastPage: number): RecentEntry[] {
  const entry: RecentEntry = { path, name: basename(path), lastPage, openedAt: Date.now() }
  return [entry, ...list.filter((e) => !sameFile(e.path, path))].slice(0, MAX_RECENT)
}

/** Puts `path` at the front of the list, replacing an older entry for the same file. */
export function touchRecent(path: string, lastPage: number): void {
  save(touched(entries, path, lastPage))
}

/**
 * `touchRecent` for each entry in turn (the last one ends up in front),
 * written to disk once. Nothing is written for an empty list.
 */
export function touchRecentMany(list: { path: string; lastPage: number }[]): void {
  if (list.length === 0) return
  save(list.reduce((next, { path, lastPage }) => touched(next, path, lastPage), entries))
}

export function removeRecent(path: string): void {
  save(entries.filter((e) => !sameFile(e.path, path)))
}
