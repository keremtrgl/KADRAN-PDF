// Settings, Saving: what Ctrl+S does, and whether unsaved changes are kept
// for recovery after a crash (turning that off deletes the recovery data of
// the open documents: App watches for it, see watchAutoRecovery).
import { useTranslation } from 'react-i18next'
import type { Settings } from '../../shared/settings-schema'
import { SettingRow } from '../../shared/ui/SettingRow'
import { formatShortcut } from '../shortcuts'
import type { SettingsTabProps } from './SettingsDialog'

const SAVE_MODES: readonly Settings['saveMode'][] = ['in-place', 'save-as']

export function SavingTab({ settings, change, reset }: SettingsTabProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="settings-tab">
      <SettingRow label={t('settings.saving.saveMode', { key: formatShortcut('save', t) })}>
        <select
          className="page-dialog-input"
          value={settings.saveMode}
          onChange={(e) => change({ saveMode: e.target.value as Settings['saveMode'] })}
        >
          {SAVE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(`settings.saving.saveModes.${mode}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.saving.autoRecovery')} hint={t('settings.saving.autoRecoveryHint')}>
        <input
          type="checkbox"
          className="settings-check"
          checked={settings.autoRecovery}
          onChange={(e) => change({ autoRecovery: e.target.checked })}
        />
      </SettingRow>
      <div className="settings-reset">
        <button type="button" className="button" onClick={reset}>
          {t('settings.reset')}
        </button>
      </div>
    </div>
  )
}
