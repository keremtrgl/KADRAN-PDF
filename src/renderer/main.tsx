import i18next from 'i18next'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BRAND } from '../shared/brand'
import { initI18n } from '../shared/i18n'
import { FALLBACK_LANG, resolveLanguage, type Lang } from '../shared/lang'
import type { Theme } from '../shared/settings-schema'
import '@kadran/ui/ui/tokens.css'
import { App } from './App'
import { AppErrorBoundary } from './dialogs/AppErrorBoundary'
import { installErrorLog } from './help/errorLog'
import { loadSettings, useSettings, watchSettings } from './state/settings'
import { applyTheme } from './theme'

// Kept from the very start, for "Report a bug" (in memory only).
installErrorLog()

// The product name lives only in brand.ts, so index.html carries no <title>.
document.title = BRAND.productName

/** Fills the settings store; on a failure the defaults stay (opening a file reads them again). */
async function startupSettings(): Promise<void> {
  try {
    await loadSettings()
  } catch (error) {
    console.error('The settings could not be read:', error)
  }
}

/** The system's languages; none when they cannot be had. */
async function systemLocales(): Promise<string[]> {
  try {
    return await window.api.getSystemLocales()
  } catch {
    return []
  }
}

/**
 * Sets up the translations; a failure falls back to English and is never
 * fatal. Returns the language the page is in.
 */
async function setUpI18n(lang: Lang): Promise<Lang> {
  try {
    await initI18n(lang)
    return lang
  } catch (error) {
    console.error('The translations could not be set up; falling back to English:', error)
    try {
      await initI18n(FALLBACK_LANG)
    } catch (fallbackError) {
      console.error('English could not be set up either:', fallbackError)
    }
    return FALLBACK_LANG
  }
}

/** <html lang> names the UI language (for screen readers, hyphenation), now and after any change. */
function followLanguage(lang: Lang): void {
  document.documentElement.lang = lang
  i18next.on('languageChanged', (next: string) => {
    document.documentElement.lang = next
  })
}

/** Switches the UI to `lang`; on a failure the page stays in the language it is in. */
function changeLanguage(lang: Lang): void {
  initI18n(lang).catch((error: unknown) => console.error('The language could not be changed:', error))
}

/** Loads the window again after the page failed to draw; its tabs come back. */
function reload(): void {
  window.api.restartWindow().catch((error: unknown) => console.error('The window could not be reloaded:', error))
}

let stopTheme = (): void => {}

/** Applies a theme; the one before stops (one that followed Windows stops following it). */
function setTheme(theme: Theme): void {
  try {
    stopTheme()
    stopTheme = applyTheme(theme)
  } catch (error) {
    console.error('The theme could not be applied:', error)
  }
}

// Translations are bundled (the language's and English are loaded, each a
// chunk of its own), so this takes two IPC round trips and no network;
// nothing with text in it is drawn before it is done. The app is drawn in any
// case, so a failure here never leaves an empty window. The theme is applied
// before anything is drawn, so the window does not flash in the other one.
// Later changes of the language and the theme apply at once.
async function start(): Promise<void> {
  const [, locales] = await Promise.all([startupSettings(), systemLocales()])
  const { language, theme } = useSettings.getState().settings
  setTheme(theme)
  followLanguage(await setUpI18n(resolveLanguage(language, locales)))
  watchSettings({ language: changeLanguage, theme: setTheme })
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary onReload={reload}>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  )
}

void start()
