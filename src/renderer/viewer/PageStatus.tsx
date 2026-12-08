// Tells a screen reader the page it came to ("Page 3 of 10"): once the page
// has settled, so scrolling past pages does not read out every one of them.
// It is silent while the document is read aloud, paused included (the
// reading would be interrupted) and in the pane beside the active one (only one pane speaks).
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReading } from '../speech/useReadAloud'

/** How long a page has to stay the current one before it is said, in milliseconds. */
export const PAGE_STATUS_DELAY_MS = 500

export interface PageStatusProps {
  /** The current page, 0-based. */
  page: number
  total: number
  /** False for the document side by side with the active one. */
  active: boolean
}

export function PageStatus({ page, total, active }: PageStatusProps): React.JSX.Element {
  const { t } = useTranslation()
  const reading = useReading((s) => s.status !== 'idle')
  const [text, setText] = useState('')
  /** The page last said, or passed over in silence; the first one is the page the document opened on. */
  const said = useRef(page)

  useEffect(() => {
    if (!active || reading) {
      // A page reached meanwhile is not said later either.
      said.current = page
      setText('')
      return
    }
    if (said.current === page) return
    const timer = setTimeout(() => {
      said.current = page
      setText(t('viewer.pageStatus', { page: page + 1, total }))
    }, PAGE_STATUS_DELAY_MS)
    return () => clearTimeout(timer)
  }, [page, total, active, reading, t])

  return (
    <div aria-live="polite" className="sr-only" data-page-status="">
      {text}
    </div>
  )
}
