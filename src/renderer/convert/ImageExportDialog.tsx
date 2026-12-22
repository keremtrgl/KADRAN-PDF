// Saves pages of the document (as it is shown) as PNG or JPG images: one
// page as a file, several into a folder (run.ts).
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { EXPORT_DPIS } from '../engine/ops'
import type { ExportDpi, ImageFormat } from '../engine/types'
import { DialogButtons, submitWith } from '../pages/dialogKit'
import type { ConvertDialogProps } from './ConvertDialogs'
import { PagesField, rangesWrong } from './PagesField'
import { choosePages, maxDpiFor, tooLargePage, type PagesChoice } from './pagesChoice'
import { ProgressBar, useConvertJob } from './ProgressBar'
import { Radios } from './Radios'
import { exportImages } from './run'

const FORMATS: readonly ImageFormat[] = ['png', 'jpg']

type Quality = 'high' | 'medium' | 'low'

const QUALITIES: readonly Quality[] = ['high', 'medium', 'low']
const JPEG_QUALITY: Record<Quality, number> = { high: 92, medium: 85, low: 70 }

export function ImageExportDialog({ docId, tab, selected, deps, onClose }: ConvertDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const problemId = useId()
  const { pageCount, pageSizes } = tab.info
  const [format, setFormat] = useState<ImageFormat>('png')
  const [quality, setQuality] = useState<Quality>('medium')
  const [dpi, setDpi] = useState<ExportDpi>(150)
  const [choice, setChoice] = useState<PagesChoice>({ kind: 'all' })
  const { busy, failure, progress, start, stop } = useConvertJob(deps.notify, onClose, 'convert.image.failed')

  const pages = choosePages(choice, { pageCount, currentPage: tab.currentPage, selected })
  const wrong = rangesWrong(choice, pages)
  const tooLarge = pages && tooLargePage(pages, pageSizes, dpi)
  const ready = pages !== null && tooLarge === null

  const problem = (): string => {
    if (wrong) return t('pages.split.badRanges', { last: String(pageCount) })
    if (pages === null || tooLarge === null) return ''
    const best = maxDpiFor(pages, pageSizes)
    if (best !== null) return t('convert.image.tooLarge', { page: String(tooLarge + 1), dpi: String(best) })
    // A page that fits at no resolution: that one, not one a lower resolution would do for.
    const never = tooLargePage(pages, pageSizes, EXPORT_DPIS[0]) ?? tooLarge
    return t('convert.image.tooLargeShort', { page: String(never + 1) })
  }

  const run = (): void => {
    if (!ready) return
    const req = { docId, pages, spec: { format, dpi, quality: JPEG_QUALITY[quality] }, name: tab.name, docPath: tab.path }
    start(
      pages.length,
      (onProgress, signal) => exportImages(deps, req, onProgress, signal),
      (written) => ({ key: 'convert.image.stopped', values: { written: String(written), total: String(pages.length) } })
    )
  }

  const kinds: [PagesChoice['kind'], string][] = [
    ['all', t('convert.image.allPages')],
    ['current', t('convert.image.currentPage', { page: String(tab.currentPage + 1) })]
  ]
  if (selected.length > 0) kinds.push(['selected', t('convert.image.selectedPages')])
  kinds.push(['ranges', t('pages.split.ranges')])

  return (
    <Dialog title={t('convert.image.label')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(run)}>
        <Radios
          legend={t('convert.image.format')}
          options={FORMATS}
          label={(value) => t(`convert.image.${value}`)}
          value={format}
          onChange={setFormat}
        />
        {format === 'jpg' && (
          <Radios
            legend={t('convert.image.quality')}
            options={QUALITIES}
            label={(value) => t(`convert.image.${value}`)}
            value={quality}
            onChange={setQuality}
          />
        )}
        <Radios
          legend={t('convert.image.dpi')}
          options={EXPORT_DPIS}
          label={(value) => t('convert.image.dpiValue', { dpi: String(value) })}
          value={dpi}
          onChange={setDpi}
        />
        <PagesField kinds={kinds} choice={choice} wrong={wrong} problemId={problemId} onChange={setChoice} />
        <p id={problemId} className="page-dialog-problem" role="alert">
          {problem()}
        </p>
        {progress && progress.total > 1 && <ProgressBar progress={progress} onStop={stop} />}
        <DialogButtons label={t('convert.image.run')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
