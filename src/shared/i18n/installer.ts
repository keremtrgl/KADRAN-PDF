// The setup window's translations: only the `installer` group of each
// locale file (a named JSON import, so the bundle carries no other group),
// in an i18next instance of its own. The product's name and file types come
// from the product's configuration, as {{product}} and {{types}}.
import i18next, { type i18n } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { FALLBACK_LANG, type Lang } from '../lang'
import { installer as az } from './locales/az.json'
import { installer as cs } from './locales/cs.json'
import { installer as de } from './locales/de.json'
import { installer as el } from './locales/el.json'
import { installer as en } from './locales/en.json'
import { installer as es } from './locales/es.json'
import { installer as fr } from './locales/fr.json'
import { installer as id } from './locales/id.json'
import { installer as it } from './locales/it.json'
import { installer as ja } from './locales/ja.json'
import { installer as ko } from './locales/ko.json'
import { installer as nl } from './locales/nl.json'
import { installer as pl } from './locales/pl.json'
import { installer as pt } from './locales/pt.json'
import { installer as ro } from './locales/ro.json'
import { installer as ru } from './locales/ru.json'
import { installer as sv } from './locales/sv.json'
import { installer as tr } from './locales/tr.json'
import { installer as uk } from './locales/uk.json'
import { installer as vi } from './locales/vi.json'
import { installer as zh } from './locales/zh.json'

const resources: Record<Lang, { translation: { installer: typeof tr } }> = {
  tr: { translation: { installer: tr } },
  en: { translation: { installer: en } },
  de: { translation: { installer: de } },
  it: { translation: { installer: it } },
  fr: { translation: { installer: fr } },
  es: { translation: { installer: es } },
  pt: { translation: { installer: pt } },
  ru: { translation: { installer: ru } },
  uk: { translation: { installer: uk } },
  zh: { translation: { installer: zh } },
  ja: { translation: { installer: ja } },
  ko: { translation: { installer: ko } },
  pl: { translation: { installer: pl } },
  cs: { translation: { installer: cs } },
  ro: { translation: { installer: ro } },
  nl: { translation: { installer: nl } },
  sv: { translation: { installer: sv } },
  el: { translation: { installer: el } },
  az: { translation: { installer: az } },
  id: { translation: { installer: id } },
  vi: { translation: { installer: vi } }
}

/** A new i18next instance with the installer texts (bundled; no network or fs). */
export async function initInstallerI18n(lang: Lang, product: string, types: string): Promise<i18n> {
  const instance = i18next.createInstance()
  await instance.use(initReactI18next).init({
    resources,
    lng: lang,
    fallbackLng: FALLBACK_LANG,
    interpolation: {
      // React already escapes rendered text.
      escapeValue: false,
      defaultVariables: { product, types }
    },
    returnNull: false
  })
  return instance
}
