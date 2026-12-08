// The install (or uninstall) under way: the phase and the share done; when
// it failed, what happened and whether the partly written files are gone.
import { useTranslation } from 'react-i18next'
import type { Lang } from '../../../src/shared/lang'
import type { Done, Progress as ProgressInfo } from '../api'
import { formatPercent } from '../format'
import { errorKey, Heading } from '../parts'

export interface ProgressProps {
  progress: ProgressInfo | null
  done: Done | null
  title: string
  failedTitle: string
}

export function Progress({ progress, done, title, failedTitle }: ProgressProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  if (done && !done.ok) {
    return (
      <>
        <Heading>{failedTitle}</Heading>
        <div role="alert" className="setup-failure">
          <p className="setup-text">{t(errorKey(done.error))}</p>
          {done.cleanedUp && <p className="setup-text">{t('installer.errors.cleanedUp')}</p>}
        </div>
      </>
    )
  }
  const share = progress && progress.total > 0 ? Math.min(progress.done / progress.total, 1) : 0
  const percent = formatPercent(share, i18n.language as Lang)
  return (
    <>
      <Heading>{title}</Heading>
      <p className="setup-phase" aria-live="polite">
        {progress ? t(`installer.progress.${progress.phase}`) : ''}
      </p>
      <progress className="setup-progress" aria-label={title} max={100} value={progress ? Math.floor(share * 100) : undefined} />
      <p className="setup-percent">{progress ? percent : ''}</p>
    </>
  )
}
