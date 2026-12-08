// The read aloud bar, in the middle under the document while something is
// read: pause or resume, stop, the page being read, the voice and the speed.
// App loads it (React.lazy) the first time something is read.
import { Pause, Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'
import { formatShortcut } from '../shortcuts'
import { setSettings, useSettings } from '../state/settings'
import type { Reader } from './reader'
import { rateLabel, SPEECH_RATES } from './useReadAloud'

export interface SpeechBarProps {
  reader: Pick<Reader, 'state' | 'pause' | 'resume' | 'stop'>
  /** The name of the voice reading, once it is picked. */
  voice: string | null
}

export default function SpeechBar({ reader, voice }: SpeechBarProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const status = reader.state((s) => s.status)
  const page = reader.state((s) => s.sentence?.page ?? null)
  const rate = useSettings((s) => s.settings.speech.rate)
  const paused = status === 'paused'
  // A speed set elsewhere that is not in the list is shown as it is.
  const rates = SPEECH_RATES.includes(rate) ? SPEECH_RATES : [...SPEECH_RATES, rate].sort((a, b) => a - b)

  // The whole speech setting is written: a patch replaces it, and the voice must stay.
  const changeRate = (to: number): void =>
    void setSettings({ speech: { ...useSettings.getState().settings.speech, rate: to } })

  return (
    <div className="speech-bar" role="region" aria-label={t('speech.bar')} data-speech-status={status}>
      <IconButton
        icon={paused ? Play : Pause}
        label={t(paused ? 'speech.resume' : 'speech.pause')}
        shortcut={formatShortcut('readAloudPause', t)}
        aria-keyshortcuts="Control+Shift+C"
        onClick={() => (paused ? reader.resume() : reader.pause())}
      />
      <IconButton
        icon={Square}
        label={t('speech.stop')}
        shortcut={formatShortcut('readAloudStop', t)}
        aria-keyshortcuts="Control+Shift+E"
        onClick={() => reader.stop()}
      />
      <span className="speech-bar-page">{page === null ? '' : t('speech.page', { page: page + 1 })}</span>
      {voice && (
        <span className="speech-bar-voice" title={t('speech.voice')}>
          {voice}
        </span>
      )}
      <select
        className="speech-bar-rate"
        aria-label={t('speech.rate')}
        title={t('speech.rate')}
        value={String(rate)}
        onChange={(e) => changeRate(Number(e.target.value))}
      >
        {rates.map((r) => (
          <option key={r} value={String(r)}>
            {rateLabel(r, i18n.language)}
          </option>
        ))}
      </select>
    </div>
  )
}
