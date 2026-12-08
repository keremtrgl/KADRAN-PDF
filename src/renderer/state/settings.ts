// The settings as the page knows them: one store, filled from the main
// process (whose settings.json is the one source) and changed only through
// it. Everything in the page that reads a setting reads it here.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { resolveLanguage, type Lang } from '../../shared/lang'
import { DEFAULT_SETTINGS, type Settings, type Theme } from '../../shared/settings-schema'

export const useSettings: UseBoundStore<StoreApi<{ settings: Settings }>> = create<{ settings: Settings }>()(() => ({
  settings: DEFAULT_SETTINGS
}))

// Every question to main gets a turn as it is asked. Main answers them in
// that order; an answer is taken only when no later question was answered
// first, so the store always ends with main's last answer.
let asked = 0
let taken = 0

async function ask(question: () => Promise<Settings>): Promise<void> {
  const turn = ++asked
  const settings = await question()
  if (turn < taken) return
  taken = turn
  useSettings.setState({ settings })
}

/** Reads the settings from main into the store. Rejects when they cannot be read; the store is left as it was. */
export function loadSettings(): Promise<void> {
  return ask(() => window.api.getSettings())
}

/**
 * Writes `patch` to main and puts what main answered into the store. Never
 * rejects: when main keeps the settings as they were (they could not be
 * written), the store takes them as they are; when main does not answer,
 * the store is left as it was.
 */
export async function setSettings(patch: Partial<Settings>): Promise<void> {
  try {
    await ask(() => window.api.updateSettings(patch))
  } catch (error) {
    console.error('The settings could not be saved:', error)
  }
}

/** Puts the given settings back to their defaults (as setSettings). */
export function resetSettings(keys: readonly (keyof Settings)[]): Promise<void> {
  const patch: Partial<Settings> = {}
  for (const key of keys) Object.assign(patch, { [key]: DEFAULT_SETTINGS[key] })
  return setSettings(patch)
}

/**
 * Calls `apply` whenever the language or the theme in the store changes
 * (not for the values they have now). A language of null (follow Windows)
 * is resolved with the system's languages first. Returns a function that
 * stops watching.
 */
export function watchSettings(apply: { language(l: Lang): void; theme(t: Theme): void }): () => void {
  // Bumped by every language change, so a slow look at the system's
  // languages never wins over a later choice.
  let languageTurn = 0
  let watching = true
  const unsubscribe = useSettings.subscribe(({ settings }, { settings: before }) => {
    if (settings.theme !== before.theme) apply.theme(settings.theme)
    if (settings.language === before.language) return
    const turn = ++languageTurn
    const { language } = settings
    if (language !== null) {
      apply.language(language)
      return
    }
    void (async () => window.api.getSystemLocales())().then(
      (locales) => {
        if (watching && turn === languageTurn) apply.language(resolveLanguage(null, locales))
      },
      (error: unknown) => console.error("The system's languages could not be read:", error)
    )
  })
  return () => {
    watching = false
    unsubscribe()
  }
}
