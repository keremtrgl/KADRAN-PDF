import { join } from 'node:path'
import { isRecord } from '../shared/util'
import { loadJson, writeJsonAtomic } from './jsonStore'

/**
 * An open file as the session keeps it. `writable` is decided by the main
 * process when it records the tab (the file was on its write list then),
 * never taken from the renderer; a restored session file is writable again
 * only when it was then. Files opened from the recent list come back
 * readable only.
 */
export interface SessionEntry {
  path: string
  writable: boolean
}

let file: string | null = null
let entries: SessionEntry[] = []
let fileWritable = false

/**
 * Accepts the current form (`{ path, writable }`) and the older one, plain
 * path strings, which count as not writable.
 */
function validateSession(x: unknown): SessionEntry[] {
  if (!Array.isArray(x)) throw new Error('session.json must hold a list')
  const valid: SessionEntry[] = []
  for (const item of x) {
    if (typeof item === 'string') {
      if (item !== '') valid.push({ path: item, writable: false })
    } else if (isRecord(item) && typeof item['path'] === 'string' && item['path'] !== '') {
      valid.push({ path: item['path'], writable: item['writable'] === true })
    }
  }
  return valid
}

/** Loads `session.json` from `dir` (the main process passes `userData`). */
export function initSession(dir: string): void {
  file = join(dir, 'session.json')
  const loaded = loadJson(file, [], validateSession)
  entries = loaded.value
  fileWritable = loaded.writable
}

/** The files that were open when the app last closed, in tab order. */
export function getSession(): SessionEntry[] {
  return entries
}

export function setSession(next: SessionEntry[]): void {
  if (file === null) throw new Error('initSession must be called before setSession')
  const valid = validateSession(next)
  if (fileWritable) writeJsonAtomic(file, valid)
  entries = valid
}
