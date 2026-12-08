// How far a conversion is and the button that stops it, and the job of a
// conversion dialog that has them.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useJob, type JobOutcome, type WrittenAction } from '../pages/dialogKit'
import type { Notice } from '../pages/pageActions'
import type { ConvertDeps, ConvertOutcome } from './run'

/** `total` is 0 while it is not known. */
export interface Progress {
  done: number
  total: number
}

export interface ProgressBarProps {
  progress: Progress
  /** The steps are nothing the user knows (not pages or files): their share is said, not their number. */
  share?: boolean
  onStop(): void
}

export function ProgressBar({ progress, share = false, onStop }: ProgressBarProps): React.JSX.Element {
  const { t } = useTranslation()
  const { done, total } = progress
  const percent = total > 0 ? Math.round((done / total) * 100) : undefined
  const text =
    percent === undefined
      ? t('convert.converting')
      : share
        ? t('convert.progressPercent', { percent: String(percent) })
        : t('convert.progress', { done, total })
  return (
    <div className="convert-progress">
      <span className="convert-progress-text">{text}</span>
      <div
        role="progressbar"
        className="convert-progress-bar"
        aria-label={text}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        {percent === undefined ? (
          <div className="convert-progress-moving" />
        ) : (
          <div className="convert-progress-done" style={{ width: `${percent}%` }} />
        )}
      </div>
      <button type="button" className="button" onClick={onStop}>
        {t('convert.stop')}
      </button>
    </div>
  )
}

export interface ConvertJob {
  busy: boolean
  /** Of the job that runs; null while none does. */
  progress: Progress | null
  /**
   * Runs a conversion of `total` steps (0: not known), one at a time. `stopped`: what the
   * user is told when it was stopped after so many files (nothing after none, but what
   * the outcome says of itself while the dialog is there).
   */
  start(
    total: number,
    convert: (onProgress: (done: number, total: number) => void, signal: AbortSignal) => Promise<ConvertOutcome>,
    stopped?: (written: number) => Notice
  ): void
  /** Stops the job that runs before its next step. */
  stop(): void
}

/**
 * The job of a conversion dialog (see `useJob`) with its progress and its
 * stop, which also comes when the dialog goes (with its document, say). A
 * cancelled or failed job leaves the dialog open; the message of a done one
 * offers (`offer`) to show what it wrote in its folder or to open it.
 */
export function useConvertJob(
  notify: ConvertDeps['notify'],
  onClose: () => void,
  failed: string,
  offer: WrittenAction['kind'] = 'show'
): ConvertJob {
  const tell = (notice: Notice, path?: string): void =>
    notify(notice, path === undefined ? undefined : { kind: offer, path })
  const { busy, run } = useJob(tell, onClose, failed)
  const [progress, setProgress] = useState<Progress | null>(null)
  const running = useRef<AbortController | null>(null)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      running.current?.abort()
    }
  }, [])

  const start: ConvertJob['start'] = (total, convert, stopped) =>
    run(async (): Promise<JobOutcome | null> => {
      const abort = new AbortController()
      running.current = abort
      setProgress({ done: 0, total })
      try {
        const outcome = await convert((done, of) => setProgress({ done, total: of }), abort.signal)
        if (outcome.kind === 'done') return { notice: outcome.notice, open: outcome.path ?? outcome.folder, done: true }
        if (outcome.kind === 'failed') return { notice: outcome.notice, done: false }
        if (abort.signal.aborted && stopped && outcome.written > 0) return { notice: stopped(outcome.written), done: false }
        return outcome.notice && !gone.current ? { notice: outcome.notice, done: false } : null
      } finally {
        running.current = null
        setProgress(null)
      }
    })

  return { busy, progress, start, stop: () => running.current?.abort() }
}
