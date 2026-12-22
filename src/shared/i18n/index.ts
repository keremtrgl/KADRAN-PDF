import type { i18n } from 'i18next'
import { createI18n, type Translation } from '@kadran/i18n/ui/init'
import { BRAND } from '../brand'
import type { Lang } from '../lang'

// Each locale file is a chunk of its own, loaded the first time its language
// is asked for: the app starts with its language and English (the fallback)
// only, however many languages there are. They are bundled; no network or fs.
const FILES = import.meta.glob<Translation>('./locales/*.json', { import: 'default' })

function load(lang: Lang): Promise<Translation> {
  const file = FILES[`./locales/${lang}.json`]
  return file ? file() : Promise.reject(new Error(`There is no locale file for ${lang}.`))
}

// The product name lives only in BRAND; locale files refer to it as {{product}}.
const init = createI18n({ load, defaultVariables: { product: BRAND.productName } })

/**
 * Initialises the shared i18next instance with `lang` and English. Calling it
 * again loads that language if it is new, then switches to it; when calls
 * overlap, the last one's language is the one shown.
 */
export function initI18n(lang: Lang): Promise<i18n> {
  return init(lang)
}
