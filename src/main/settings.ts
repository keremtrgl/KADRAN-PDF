import { join } from 'node:path'
import { validateSettings, type Settings } from '../shared/settings-schema'
import { loadJson, writeJsonAtomic } from './jsonStore'

let file: string | null = null
let current: Settings | null = null
let writable = false

/**
 * Loads `settings.json` from `dir`. The main process passes
 * `app.getPath('userData')`; taking the directory as an argument keeps this
 * module free of Electron so it can be unit tested.
 */
export function initSettings(dir: string): void {
  file = join(dir, 'settings.json')
  const loaded = loadJson(file, validateSettings(undefined), validateSettings)
  current = loaded.value
  writable = loaded.writable
}

export function getSettings(): Settings {
  if (current === null) throw new Error('initSettings must be called before getSettings')
  return current
}

/**
 * Merges `patch` into the current settings, validates and saves the result.
 * Keys whose value is `undefined` leave the current value untouched.
 */
export function updateSettings(patch: Partial<Settings>): Settings {
  if (file === null) throw new Error('initSettings must be called before updateSettings')
  const defined = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined))
  const next = validateSettings({ ...getSettings(), ...defined })
  if (writable) writeJsonAtomic(file, next)
  current = next
  return next
}
