import i18next, { type i18n } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { BRAND } from '../brand'
import { FALLBACK_LANG, type Lang } from '../lang'

type Translation = Record<string, unknown>

// Each locale file is a chunk of its own, loaded the first time its language
// is asked for: the app starts with its language and English (the fallback)
// only, however many languages there are. They are bundled; no network or fs.
const FILES = import.meta.glob<Translation>('./locales/*.json', { import: 'default' })

function load(lang: Lang): Promise<Translation> {
  const file = FILES[`./locales/${lang}.json`]
  return file ? file() : Promise.reject(new Error(`There is no locale file for ${lang}.`))
}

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
      // The product name lives only in BRAND; locale files refer to it as {{product}}.
      defaultVariables: { product: BRAND.productName }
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
export async function initI18n(lang: Lang): Promise<i18n> {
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
