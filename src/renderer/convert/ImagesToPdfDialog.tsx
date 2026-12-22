// Makes a PDF of images the user picks, one page each in the order of the
// list. The main process reads the files; their bytes are held here (and
// shown as previews) only while the dialog is open.
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { sniffImage } from '../../shared/imageHeader'
import type { PickedImage } from '../../shared/ipc'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { MAX_IMAGES, MAX_IMAGES_BYTES } from '../engine/ops'
import type { ImagesLayout } from '../engine/types'
import { DialogButtons, submitWith, useJob } from '../pages/dialogKit'
import type { Notice } from '../pages/pageActions'
import type { FreeDialogProps } from './ConvertDialogs'
import { Radios } from './Radios'
import { buildPdfFromImages, type NamedImage } from './run'

type Row = NamedImage & { key: number }
type PickFailure = Extract<PickedImage, { ok: false }>['reason']

const PICK_PROBLEMS: Record<PickFailure, string> = {
  // A file too large, or past what one PDF takes together (count or bytes).
  'too-large': 'convert.images.too-large',
  unreadable: 'convert.images.unreadable',
  unsupported: 'convert.images.unsupported'
}

const PAGES: readonly ImagesLayout['page'][] = ['image', 'a4', 'letter']
const MARGINS: readonly ImagesLayout['margin'][] = ['none', 'small']

/** A small picture of an image; its address is let go when the row (or the dialog) goes. */
function Preview({ bytes }: { bytes: Uint8Array }): React.JSX.Element {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: `image/${sniffImage(bytes) ?? 'png'}` })
    const made = URL.createObjectURL(blob)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [bytes])
  return (
    <span className="convert-preview">
      {url && <img src={url} alt="" loading="lazy" decoding="async" draggable={false} />}
    </span>
  )
}

export function ImagesToPdfDialog({ deps, onClose }: FreeDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const nextKey = useRef(0)
  const [rows, setRows] = useState<Row[]>([])
  // The files of the last pick that were not added, each with the i18n key of its reason.
  const [refused, setRefused] = useState<{ name: string; problem: string }[]>([])
  // The row of the image the engine could not open.
  const [corrupt, setCorrupt] = useState<number | null>(null)
  const [page, setPage] = useState<ImagesLayout['page']>('a4')
  const [margin, setMargin] = useState<ImagesLayout['margin']>('small')
  const tell = (notice: Notice, open?: string): void =>
    deps.notify(notice, open === undefined ? undefined : { kind: 'open', path: open })
  const { busy, failure, run } = useJob(tell, onClose, 'convert.images.failed')

  const addImages = (): void =>
    run(async () => {
      let picked: PickedImage[] | 'cancelled'
      try {
        picked = await deps.api.pickImages()
      } catch (error) {
        console.error('The images could not be picked:', error)
        return { notice: { key: 'convert.images.unreadable' }, done: false }
      }
      if (picked === 'cancelled') return null
      // What one PDF takes (the engine's limits), the images of earlier picks included.
      const next = [...rows]
      let total = rows.reduce((sum, row) => sum + row.bytes.length, 0)
      const left: typeof refused = []
      for (const file of picked) {
        if (!file.ok) left.push({ name: file.name, problem: PICK_PROBLEMS[file.reason] })
        else if (next.length >= MAX_IMAGES || total + file.bytes.length > MAX_IMAGES_BYTES) {
          left.push({ name: file.name, problem: PICK_PROBLEMS['too-large'] })
        } else {
          total += file.bytes.length
          next.push({ key: nextKey.current++, name: file.name, bytes: file.bytes })
        }
      }
      setRows(next)
      setRefused(left)
      return null
    })

  const move = (index: number, by: -1 | 1): void =>
    setRows((all) => {
      const next = [...all]
      ;[next[index], next[index + by]] = [next[index + by], next[index]]
      return next
    })

  const build = (): void =>
    run(async () => {
      setCorrupt(null)
      const outcome = await buildPdfFromImages(deps, rows, { page, margin })
      if (outcome.kind === 'corrupt') {
        setCorrupt(rows[outcome.index]?.key ?? null)
        return null
      }
      if (outcome.kind === 'cancelled') return null
      if (outcome.kind === 'failed') return { notice: outcome.notice, done: false }
      return { notice: outcome.notice, open: outcome.path, done: true }
    })

  return (
    <Dialog title={t('convert.images.label')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(() => rows.length > 0 && build())}>
        <ul className="page-dialog-list convert-images" aria-label={t('convert.images.list')}>
          {rows.map((row, index) => (
            <li key={row.key} className="page-dialog-list-item">
              <Preview bytes={row.bytes} />
              <span className="page-dialog-list-text">
                <span className="page-dialog-list-name">{row.name}</span>
                {row.key === corrupt && (
                  <span className="page-dialog-list-problem" role="alert">
                    {t('convert.images.corrupt')}
                  </span>
                )}
              </span>
              <IconButton
                icon={ArrowUp}
                label={t('pages.merge.up')}
                tip={`${t('pages.merge.up')}: ${row.name}`}
                disabled={busy || index === 0}
                onClick={() => move(index, -1)}
              />
              <IconButton
                icon={ArrowDown}
                label={t('pages.merge.down')}
                tip={`${t('pages.merge.down')}: ${row.name}`}
                disabled={busy || index === rows.length - 1}
                onClick={() => move(index, 1)}
              />
              <IconButton
                icon={X}
                label={t('pages.merge.remove')}
                tip={`${t('pages.merge.remove')}: ${row.name}`}
                disabled={busy}
                onClick={() => setRows((all) => all.filter((other) => other !== row))}
              />
            </li>
          ))}
        </ul>
        <div className="convert-refused" role="alert">
          {refused.map(({ name, problem }, i) => (
            <p key={i} className="page-dialog-problem">
              {`${name}: ${t(problem)}`}
            </p>
          ))}
        </div>
        <div>
          <button type="button" className="button" disabled={busy} onClick={addImages}>
            {t('convert.images.add')}
          </button>
        </div>
        <Radios
          legend={t('convert.images.page')}
          options={PAGES}
          label={(value) => t(`convert.images.${value}`)}
          value={page}
          onChange={setPage}
        />
        <Radios
          legend={t('convert.images.margin')}
          options={MARGINS}
          label={(value) => t(`convert.images.${value}`)}
          value={margin}
          onChange={setMargin}
        />
        <DialogButtons label={t('convert.images.run')} ready={rows.length > 0} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
