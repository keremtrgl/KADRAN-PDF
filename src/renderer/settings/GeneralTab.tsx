// Settings, General: the language, the theme, reopening the last session's
// documents, the way to make this app the default PDF program (Windows
// Settings decides that; an app may not make itself the default), and, last,
// the way to uninstall it (nothing is removed from here).
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UninstallSection, type UninstallApi } from '@kadran/ui/ui/UninstallSection'
import type { Api } from '../../shared/ipc'
import { LANGS, type Lang } from '../../shared/lang'
import { LANG_NAMES } from '../../shared/langNames'
import type { Theme } from '../../shared/settings-schema'
import { SettingRow } from '../../shared/ui/SettingRow'
import type { SettingsTabProps } from './SettingsDialog'

const THEMES: readonly Theme[] = ['system', 'light', 'dark']

export function GeneralTab({
  settings,
  change,
  reset,
  openDefaultApps,
  uninstall
}: SettingsTabProps & Pick<Api, 'openDefaultApps'> & { uninstall: UninstallApi }): React.JSX.Element {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)

  const makeDefault = (): void => {
    setFailed(false)
    openDefaultApps().then(
      (ok) => setFailed(!ok),
      (error: unknown) => {
        console.error('Windows Settings could not be opened:', error)
        setFailed(true)
      }
    )
  }

  return (
    <div className="settings-tab">
      <SettingRow label={t('settings.general.language')}>
        <select
          className="page-dialog-input"
          value={settings.language ?? ''}
          onChange={(e) => change({ language: e.target.value === '' ? null : (e.target.value as Lang) })}
        >
          <option value="">{t('settings.general.languageSystem')}</option>
          {LANGS.map((lang) => (
            <option key={lang} value={lang}>
              {LANG_NAMES[lang]}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.general.theme')}>
        <select className="page-dialog-input" value={settings.theme} onChange={(e) => change({ theme: e.target.value as Theme })}>
          {THEMES.map((theme) => (
            <option key={theme} value={theme}>
              {t(`settings.general.themes.${theme}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.general.restoreTabs')}>
        <input
          type="checkbox"
          className="settings-check"
          checked={settings.restoreTabs}
          onChange={(e) => change({ restoreTabs: e.target.checked })}
        />
      </SettingRow>
      <SettingRow label={t('settings.general.defaultApp')} hint={t('settings.general.defaultAppHint')}>
        <button type="button" className="button" onClick={makeDefault}>
          {t('settings.general.defaultAppButton')}
        </button>
      </SettingRow>
      {failed && (
        <p className="page-dialog-problem" role="alert">
          {t('settings.general.defaultAppFailed')}
        </p>
      )}
      <div className="settings-reset">
        <button type="button" className="button" onClick={reset}>
          {t('settings.reset')}
        </button>
      </div>
      <UninstallSection
        api={uninstall}
        texts={{
          title: t('uninstall.title'),
          hint: t('uninstall.hint'),
          storeHint: t('uninstall.storeHint'),
          button: t('uninstall.button'),
          openApps: t('uninstall.openApps'),
          question: t('uninstall.question'),
          text: t('uninstall.text'),
          confirm: t('uninstall.confirm'),
          cancel: t('uninstall.cancel'),
          busy: t('uninstall.busy'),
          missing: t('uninstall.missing'),
          settingsFailed: t('uninstall.settingsFailed')
        }}
      />
    </div>
  )
}
