import { join } from 'node:path'
import { loadJson, writeJsonAtomic } from '@kadran/fs-safe/main/jsonStore'

/** An app's `settings.json`, as its main process keeps it. */
export interface SettingsFile<S> {
  /**
   * Loads `settings.json` from `dir`. The main process passes
   * `app.getPath('userData')`; taking the directory as an argument keeps this
   * module free of Electron so it can be unit tested.
   */
  initSettings(dir: string): void
  getSettings(): S
  /**
   * Merges `patch` into the current settings, validates and saves the result.
   * Keys whose value is `undefined` leave the current value untouched.
   */
  updateSettings(patch: Partial<S>): S
}

/**
 * The settings file of an app whose schema `validate` checks: it builds a
 * complete, fresh S from untrusted input (`validate(undefined)` is the
 * defaults). A file that cannot be read is never written over.
 */
export function createSettingsFile<S extends object>(validate: (x: unknown) => S): SettingsFile<S> {
  let file: string | null = null
  let current: S | null = null
  let writable = false

  function getSettings(): S {
    if (current === null) throw new Error('initSettings must be called before getSettings')
    return current
  }

  return {
    initSettings(dir: string): void {
      file = join(dir, 'settings.json')
      const loaded = loadJson(file, validate(undefined), validate)
      current = loaded.value
      writable = loaded.writable
    },
    getSettings,
    updateSettings(patch: Partial<S>): S {
      if (file === null) throw new Error('initSettings must be called before updateSettings')
      const defined = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined))
      const next = validate({ ...getSettings(), ...defined })
      if (writable) writeJsonAtomic(file, next)
      current = next
      return next
    }
  }
}
