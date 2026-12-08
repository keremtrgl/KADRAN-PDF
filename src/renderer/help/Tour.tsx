// The first-run tour: four short steps in a dialog. The first asks for the
// language (changed at once, as in Settings); the second offers to make
// this the default PDF program. Skip, Esc and Finish all end it.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Api } from '../../shared/ipc'
import { LANGS, type Lang } from '../../shared/lang'
import { LANG_NAMES } from '../../shared/langNames'
import { Dialog } from '../../shared/ui/Dialog'
import { setSettings, useSettings } from '../state/settings'
import { formatShortcut } from '../shortcuts'

export const TOUR_STEPS = 4

export interface TourProps {
  onDone(): void
  openDefaultApps: Api['openDefaultApps']
}

export default function Tour({ onDone, openDefaultApps }: TourProps): React.JSX.Element {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const [failed, setFailed] = useState(false)
  const language = useSettings((state) => state.settings.language)
  const last = step === TOUR_STEPS - 1
  const keys = { open: formatShortcut('open', t), settings: formatShortcut('settings', t), help: 'F1' }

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
    <Dialog title={t('tour.title')} open onClose={onDone}>
      <div className="tour" data-tour-step={step + 1}>
        <p className="tour-count" aria-live="polite">
          {t('tour.count', { current: step + 1, total: TOUR_STEPS })}
        </p>
        <h3 className="tour-heading">{t(`tour.steps.${step}.title`)}</h3>
        <p className="tour-text">{t(`tour.steps.${step}.text`, keys)}</p>
        {step === 0 && (
          <label className="tour-field">
            <span>{t('settings.general.language')}</span>
            <select
              className="page-dialog-input"
              value={language ?? ''}
              onChange={(e) => void setSettings({ language: e.target.value === '' ? null : (e.target.value as Lang) })}
            >
              <option value="">{t('settings.general.languageSystem')}</option>
              {LANGS.map((lang) => (
                <option key={lang} value={lang}>
                  {LANG_NAMES[lang]}
                </option>
              ))}
            </select>
          </label>
        )}
        {step === 1 && (
          <>
            <button type="button" className="button tour-default" onClick={makeDefault}>
              {t('settings.general.defaultAppButton')}
            </button>
            {failed && (
              <p className="page-dialog-problem" role="alert">
                {t('settings.general.defaultAppFailed')}
              </p>
            )}
          </>
        )}
        <div className="tour-actions">
          {!last && (
            <button type="button" className="button" data-tour-choice="skip" onClick={onDone}>
              {t('tour.skip')}
            </button>
          )}
          <span className="tour-spacer" />
          <button type="button" className="button" disabled={step === 0} onClick={() => setStep(step - 1)}>
            {t('tour.back')}
          </button>
          {last ? (
            <button type="button" className="button button-primary" data-tour-choice="finish" onClick={onDone}>
              {t('tour.finish')}
            </button>
          ) : (
            <button type="button" className="button button-primary" onClick={() => setStep(step + 1)}>
              {t('tour.next')}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
