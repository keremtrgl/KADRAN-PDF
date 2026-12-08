// Settings, View: how a document opens (zoom, view mode, the sidebar), how
// a jump to a page scrolls, the reading mode, and the voice and speed read
// aloud uses.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Api } from '../../shared/ipc'
import type { ContrastColors, ReadingMode, Settings, ViewMode, ZoomSetting } from '../../shared/settings-schema'
import { SettingRow } from '../../shared/ui/SettingRow'
import { webVoices } from '../speech/engines'
import { rateLabel, SPEECH_RATES } from '../speech/useReadAloud'
import { mergeVoices, type SpeechVoice } from '../speech/voices'
import { useReducedMotion } from '../theme'
import { ZOOM_STEPS } from '../viewer/layout'
import type { SettingsTabProps } from './SettingsDialog'

/** The zooms offered, as in the toolbar's zoom menu: 50 % to 400 %. */
const PERCENTS = ZOOM_STEPS.filter((step) => step >= 0.5 && step <= 4).map((step) => Math.round(step * 100))
const VIEW_MODES: readonly [ViewMode, string][] = [
  ['single', 'toolbar.viewSingle'],
  ['continuous', 'toolbar.viewContinuous'],
  ['two-page', 'toolbar.viewTwoPage']
]
const READING_MODES: readonly [ReadingMode, string][] = [
  ['normal', 'toolbar.readingNormal'],
  ['night', 'toolbar.readingNight'],
  ['sepia', 'toolbar.readingSepia'],
  ['contrast', 'toolbar.readingContrast']
]
const CONTRASTS: readonly ContrastColors[] = ['yellow-on-black', 'white-on-black', 'black-on-white']
const SCROLLS: readonly Settings['scrollBehavior'][] = ['instant', 'smooth']

/** A zoom as an option's value: 'fit-page', 'fit-width' or the percent. */
function zoomValue(zoom: ZoomSetting): string {
  return zoom.mode === 'percent' ? String(zoom.value) : zoom.mode
}

function zoomOf(value: string): ZoomSetting {
  return value === 'fit-page' || value === 'fit-width' ? { mode: value } : { mode: 'percent', value: Number(value) }
}

/** A voice as the list shows it: its name and its language, "Microsoft Tolga (Turkish (Türkiye))". */
function voiceLabel(voice: SpeechVoice, lang: string): string {
  let language = voice.lang
  try {
    language = new Intl.DisplayNames([lang], { type: 'language' }).of(voice.lang) ?? voice.lang
  } catch {
    // A tag Intl does not take: shown as it is.
  }
  return `${voice.name} (${language})`
}

/** The voices read aloud may use, as `mergeVoices` gives them; null while they are looked for. */
function useVoices(api: Pick<Api, 'speechVoices'>): SpeechVoice[] | null {
  const [voices, setVoices] = useState<SpeechVoice[] | null>(null)
  useEffect(() => {
    let alive = true
    void Promise.all([api.speechVoices().catch(() => null), webVoices()]).then(([onecore, web]) => {
      if (alive) setVoices(mergeVoices(onecore, web))
    })
    return () => {
      alive = false
    }
  }, [api])
  return voices
}

export interface ViewTabProps extends SettingsTabProps {
  api: Pick<Api, 'speechVoices' | 'openSpeechSettings'>
}

export function ViewTab({ settings, change, reset, api }: ViewTabProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const reduced = useReducedMotion()
  const voices = useVoices(api)
  const speech = settings.speech
  // A chosen voice that is not (or not yet) listed stays chosen; once the list is there it says it is gone.
  const chosenGone = speech.voice !== null && !(voices ?? []).some((v) => v.id === speech.voice)
  const rates = SPEECH_RATES.includes(speech.rate) ? SPEECH_RATES : [...SPEECH_RATES, speech.rate].sort((a, b) => a - b)
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const zoom = settings.defaultZoom
  // A zoom set before that is not in the list is shown as it is.
  const percents = zoom.mode === 'percent' && !PERCENTS.includes(zoom.value) ? [...PERCENTS, zoom.value].sort((a, b) => a - b) : PERCENTS

  return (
    <div className="settings-tab">
      <SettingRow label={t('settings.view.zoom')}>
        <select className="page-dialog-input" value={zoomValue(zoom)} onChange={(e) => change({ defaultZoom: zoomOf(e.target.value) })}>
          <option value="fit-page">{t('toolbar.fitPage')}</option>
          <option value="fit-width">{t('toolbar.fitWidth')}</option>
          {percents.map((value) => (
            <option key={value} value={String(value)}>
              {percent.format(value / 100)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.viewMode')}>
        <select
          className="page-dialog-input"
          value={settings.defaultViewMode}
          onChange={(e) => change({ defaultViewMode: e.target.value as ViewMode })}
        >
          {VIEW_MODES.map(([mode, label]) => (
            <option key={mode} value={mode}>
              {t(label)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.sidebar')}>
        <input
          type="checkbox"
          className="settings-check"
          checked={settings.showSidebar}
          onChange={(e) => change({ showSidebar: e.target.checked })}
        />
      </SettingRow>
      <SettingRow label={t('settings.view.scroll')} hint={reduced ? t('settings.view.scrollReduced') : undefined}>
        <select
          className="page-dialog-input"
          value={settings.scrollBehavior}
          onChange={(e) => change({ scrollBehavior: e.target.value as Settings['scrollBehavior'] })}
        >
          {SCROLLS.map((scroll) => (
            <option key={scroll} value={scroll}>
              {t(`settings.view.scrolls.${scroll}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.readingMode')}>
        <select
          className="page-dialog-input"
          value={settings.readingMode}
          onChange={(e) => change({ readingMode: e.target.value as ReadingMode })}
        >
          {READING_MODES.map(([mode, label]) => (
            <option key={mode} value={mode}>
              {t(label)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.contrastColors')} hint={t('settings.view.contrastHint')}>
        <select
          className="page-dialog-input"
          value={settings.contrastColors}
          onChange={(e) => change({ contrastColors: e.target.value as ContrastColors })}
        >
          {CONTRASTS.map((colors) => (
            <option key={colors} value={colors}>
              {t(`settings.view.contrasts.${colors}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      <h3 className="settings-heading">{t('settings.view.speech')}</h3>
      <SettingRow label={t('settings.view.voice')}>
        <select
          className="page-dialog-input"
          value={speech.voice ?? ''}
          // The whole speech setting is written: a patch replaces it, and the speed must stay.
          onChange={(e) => change({ speech: { ...speech, voice: e.target.value === '' ? null : e.target.value } })}
        >
          <option value="">{t('settings.view.voiceAuto')}</option>
          {(voices ?? []).map((voice) => (
            <option key={voice.id} value={voice.id}>
              {voiceLabel(voice, i18n.language)}
            </option>
          ))}
          {chosenGone && speech.voice !== null && (
            <option value={speech.voice}>{voices === null ? '…' : t('settings.view.voiceGone')}</option>
          )}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.rate')}>
        <select
          className="page-dialog-input"
          value={String(speech.rate)}
          onChange={(e) => change({ speech: { ...speech, rate: Number(e.target.value) } })}
        >
          {rates.map((rate) => (
            <option key={rate} value={String(rate)}>
              {rateLabel(rate, i18n.language)}
            </option>
          ))}
        </select>
      </SettingRow>
      <SettingRow label={t('settings.view.voices')} hint={t('settings.view.voicesHint')}>
        <button
          type="button"
          className="button"
          onClick={() =>
            void api.openSpeechSettings().catch((error: unknown) => console.error('The speech settings could not be opened:', error))
          }
        >
          {t('speech.addVoice')}
        </button>
      </SettingRow>
      <div className="settings-reset">
        <button type="button" className="button" onClick={reset}>
          {t('settings.reset')}
        </button>
      </div>
    </div>
  )
}
