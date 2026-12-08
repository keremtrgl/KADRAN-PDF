export const LANGS = [
  'tr',
  'en',
  'de',
  'it',
  'fr',
  'es',
  'pt',
  'ru',
  'uk',
  'zh',
  'ja',
  'ko',
  'pl',
  'cs',
  'ro',
  'nl',
  'sv',
  'el',
  'az',
  'id',
  'vi'
] as const
export type Lang = (typeof LANGS)[number]

export const FALLBACK_LANG: Lang = 'en'

function isLang(value: string): value is Lang {
  return (LANGS as readonly string[]).includes(value)
}

/**
 * The supported language a Windows locale tag stands for, or null. The
 * language prefix decides ('de-AT' -> 'de', 'pt-PT' -> 'pt'), except that
 * Traditional Chinese (zh-TW, zh-HK, zh-MO, zh-Hant*) is not 'zh', which is
 * Simplified (zh-Hans* is, whatever region follows), and Cyrillic
 * Azerbaijani (az-Cyrl*) is not 'az', which is Latin. The setup's Rust side
 * (native_text.rs, resolve) follows the same rule.
 */
export function matchLocale(locale: string): Lang | null {
  const [prefix, second = ''] = locale.toLowerCase().split(/[-_]/)
  if (!isLang(prefix)) return null
  if (prefix === 'zh' && ['hant', 'tw', 'hk', 'mo'].includes(second)) return null
  if (prefix === 'az' && second === 'cyrl') return null
  return prefix
}

/**
 * Picks the UI language: the explicit setting wins, otherwise the first system
 * locale that matchLocale accepts, otherwise English.
 */
export function resolveLanguage(setting: Lang | null, systemLocales: string[]): Lang {
  if (setting !== null && isLang(setting)) return setting
  for (const locale of systemLocales) {
    const lang = matchLocale(locale)
    if (lang !== null) return lang
  }
  return FALLBACK_LANG
}
