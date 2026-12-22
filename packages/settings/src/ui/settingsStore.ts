// The settings as a page knows them: one store, filled from the main
// process (whose settings.json is the one source) and changed only through
// it. Everything in the page that reads a setting reads it there.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { resolveLanguage, type Lang } from '@kadran/i18n/core/lang'
import type { Theme } from '../core/schema'

/** What every app's settings have: the language (null: follow Windows) and the theme. */
export interface BaseSettings {
  language: Lang | null
  theme: Theme
}

export interface SettingsStoreOptions<S extends BaseSettings> {
  /** The store's settings until main's arrive, and what resetSettings puts back. */
  defaults: S
  /** Asks main for its settings. */
  get(): Promise<S>
  /** Sends a patch to main; resolves with the settings main kept. */
  update(patch: Partial<S>): Promise<S>
  /** Asks main for the system's locales, for a language of null. */
  systemLocales(): Promise<string[]>
  /**
   * The languages the app ships (every language when left out). A language
   * of null, or one outside this list, is resolved among them.
   */
  supported?: readonly Lang[]
}

export interface SettingsStore<S extends BaseSettings> {
  useSettings: UseBoundStore<StoreApi<{ settings: S }>>
  /** Reads the settings from main into the store. Rejects when they cannot be read; the store is left as it was. */
  loadSettings(): Promise<void>
  /**
   * Writes `patch` to main and puts what main answered into the store. Never
   * rejects: when main keeps the settings as they were (they could not be
   * written), the store takes them as they are; when main does not answer,
   * the store is left as it was.
   */
  setSettings(patch: Partial<S>): Promise<void>
  /** Puts the given settings back to their defaults (as setSettings). */
  resetSettings(keys: readonly (keyof S)[]): Promise<void>
  /**
   * Calls `apply` whenever the language or the theme in the store changes
   * (not for the values they have now). A language of null (follow Windows),
   * or one the app does not ship, is resolved with the system's languages
   * first. Returns a function that
   * stops watching.
   */
  watchSettings(apply: { language(l: Lang): void; theme(t: Theme): void }): () => void
}

/** A page's settings store, talking to main through `get`, `update` and `systemLocales`. */
export function createSettingsStore<S extends BaseSettings>({
  defaults,
  get,
  update,
  systemLocales,
  supported
}: SettingsStoreOptions<S>): SettingsStore<S> {
  const useSettings = create<{ settings: S }>()(() => ({ settings: defaults }))

  // Every question to main gets a turn as it is asked. Main answers them in
  // that order; an answer is taken only when no later question was answered
  // first, so the store always ends with main's last answer.
  let asked = 0
  let taken = 0

  async function ask(question: () => Promise<S>): Promise<void> {
    const turn = ++asked
    const settings = await question()
    if (turn < taken) return
    taken = turn
    useSettings.setState({ settings })
  }

  function loadSettings(): Promise<void> {
    return ask(() => get())
  }

  async function setSettings(patch: Partial<S>): Promise<void> {
    try {
      await ask(() => update(patch))
    } catch (error) {
      console.error('The settings could not be saved:', error)
    }
  }

  function resetSettings(keys: readonly (keyof S)[]): Promise<void> {
    const patch: Partial<S> = {}
    for (const key of keys) Object.assign(patch, { [key]: defaults[key] })
    return setSettings(patch)
  }

  function watchSettings(apply: { language(l: Lang): void; theme(t: Theme): void }): () => void {
    // Bumped by every language change, so a slow look at the system's
    // languages never wins over a later choice.
    let languageTurn = 0
    let watching = true
    const unsubscribe = useSettings.subscribe(({ settings }, { settings: before }) => {
      if (settings.theme !== before.theme) apply.theme(settings.theme)
      if (settings.language === before.language) return
      const turn = ++languageTurn
      const { language } = settings
      if (language !== null && (supported === undefined || supported.includes(language))) {
        apply.language(language)
        return
      }
      void (async () => systemLocales())().then(
        (locales) => {
          if (watching && turn === languageTurn) apply.language(resolveLanguage(null, locales, supported))
        },
        (error: unknown) => console.error("The system's languages could not be read:", error)
      )
    })
    return () => {
      watching = false
      unsubscribe()
    }
  }

  return { useSettings, loadSettings, setSettings, resetSettings, watchSettings }
}
