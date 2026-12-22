import i18next, { type i18n } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { FALLBACK_LANG, type Lang } from '../core/lang'

/** One language's texts, as a locale file holds them. */
export type Translation = Record<string, unknown>

export interface I18nOptions {
  /**
   * Loads one language's texts; rejects when there are none. The app passes
   * its own bundles (for example the chunks of an `import.meta.glob`, which
   * has to stay in the app's own file).
   */
  load(lang: Lang): Promise<Translation>
  /** Values every text can refer to as {{name}}, such as the product's name. */
  defaultVariables?: Record<string, unknown>
}

/**
 * Builds the page's `initI18n`. It works on the shared i18next instance,
 * so a page makes one.
 */
export function createI18n({ load, defaultVariables }: I18nOptions): (lang: Lang) => Promise<i18n> {
  async function start(lang: Lang): Promise<void> {
    const [translation, fallback] = await Promise.all([load(lang), lang === FALLBACK_LANG ? null : load(FALLBACK_LANG)])
    const resources = { [lang]: { translation }, ...(fallback && { [FALLBACK_LANG]: { translation: fallback } }) }
    await i18next.use(initReactI18next).init({
      resources,
      lng: lang,
      fallbackLng: FALLBACK_LANG,
      interpolation: {
        // React already escapes rendered text.
        escapeValue: false,
        ...(defaultVariables && { defaultVariables })
      },
      returnNull: false
    })
  }

  /** The first call's set-up; a failed one is tried again by the next call. */
  let started: Promise<void> | null = null
  /** The language the last call asked for. */
  let wanted: Lang | null = null

  /**
   * Initialises the shared i18next instance with `lang` and English. Calling it
   * again loads that language if it is new, then switches to it; when calls
   * overlap, the last one's language is the one shown.
   */
  return async function initI18n(lang: Lang): Promise<i18n> {
    wanted = lang
    if (started === null) {
      started = start(lang)
      started.catch(() => (started = null))
    }
    await started
    if (!i18next.hasResourceBundle(lang, 'translation')) {
      i18next.addResourceBundle(lang, 'translation', await load(lang))
    }
    if (wanted === lang && i18next.language !== lang) await i18next.changeLanguage(lang)
    return i18next
  }
}
