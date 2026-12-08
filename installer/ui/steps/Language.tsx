// The language of the setup (and of the program afterwards). Each language
// is named in itself, and a choice changes the texts at once.
import { useTranslation } from 'react-i18next'
import { LANGS, type Lang } from '../../../src/shared/lang'
import { LANG_NAMES } from '../../../src/shared/langNames'
import { Heading } from '../parts'

export interface LanguageProps {
  lang: Lang
  onChange(lang: Lang): void
}

export function Language({ lang, onChange }: LanguageProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <>
      <Heading>{t('installer.language.title')}</Heading>
      <p className="setup-text">{t('installer.language.text')}</p>
      <div role="radiogroup" aria-label={t('installer.language.title')} className="setup-languages">
        {LANGS.map((code) => (
          <label key={code} lang={code} className="setup-choice">
            <input type="radio" name="setup-language" value={code} checked={code === lang} onChange={() => onChange(code)} />
            {LANG_NAMES[code]}
          </label>
        ))}
      </div>
    </>
  )
}
