// Merges this document (as it is now, unsaved edits included) and other
// PDFs into a new file, in the order of the list. Each file added is opened
// once in the engine to see whether it can be merged; one that cannot (it
// has a password, cannot be read, is too large) stays in the list with the
// reason and is left out. The open document never changes. Opened from the
// start screen there is no document: the list begins empty, and the new
// file is named after the first file in it.
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import type { PickedPdf, SourceId } from '../../shared/ipc'
import type { MergePart } from '../engine/types'
import { DialogButtons, submitWith, useJob, type DialogTab, type PageDialogDeps, type PageDialogProps } from './dialogKit'
import { savedNotice, stem } from './pageActions'

type Row =
  | { key: number; kind: 'doc' }
  | { key: number; kind: 'file'; name: string; id: SourceId; bytes: Uint8Array }
  /** A file that cannot be merged: `problem` is the reason, an i18n key. */
  | { key: number; kind: 'refused'; name: string; problem: string }

const PICK_PROBLEMS: Record<Extract<PickedPdf, { ok: false }>['reason'], string> = {
  // A file too large, or past what one pick reads together (count or bytes).
  'too-large': 'pages.merge.tooLarge',
  unreadable: 'pages.insert.unreadable',
  'not-pdf': 'pages.insert.notPdf'
}

/**
 * Why `bytes` cannot be merged, or null when they can: the engine opens them
 * under a name of their own and closes them again. A file with a password
 * (or whose owner restricts anything, which needs one) is refused, as merging
 * it would be [KS-4].
 */
async function problemOf(engine: PageDialogDeps['engine'], bytes: Uint8Array): Promise<string | null> {
  const id = `merge-check-${crypto.randomUUID()}`
  const opened = await engine.open(id, bytes)
  if (!opened.ok) return opened.reason === 'corrupt' ? 'pages.insert.corrupt' : 'pages.merge.encrypted'
  engine.close(id).catch((error: unknown) => console.error('A file checked for merging could not be closed:', error))
  return opened.info.permissions.owner ? null : 'pages.merge.encrypted'
}

/** The page dialogs' props, the document left out on the start screen (both or neither). */
export type MergeDialogProps = Omit<PageDialogProps, 'docId' | 'tab'> &
  ({ docId: string; tab: DialogTab } | { docId?: undefined; tab?: undefined })

export function MergeDialog({ docId, tab, deps, onClose }: MergeDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const nextKey = useRef(1)
  const [rows, setRows] = useState<Row[]>(() => (tab ? [{ key: 0, kind: 'doc' }] : []))
  // Adding files does not throw (a file that cannot be read gets its row); merging may.
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.merge.failed')
  const parts = rows.filter((row) => row.kind !== 'refused')
  const ready = parts.length >= 2

  const addFiles = (): void =>
    run(async () => {
      let picked: PickedPdf[] | 'cancelled'
      try {
        picked = await deps.api.pickPdfs(true)
      } catch (error) {
        console.error('The files could not be picked:', error)
        return { notice: { key: 'pages.insert.unreadable' }, done: false }
      }
      if (picked === 'cancelled') return null
      const added: Row[] = []
      for (const file of picked) {
        const key = nextKey.current++
        if (!file.ok) {
          added.push({ key, kind: 'refused', name: file.name, problem: PICK_PROBLEMS[file.reason] })
          continue
        }
        const problem = await problemOf(deps.engine, file.bytes).catch((error: unknown) => {
          console.error('A file could not be checked for merging:', error)
          return 'pages.insert.unreadable'
        })
        added.push(problem ? { key, kind: 'refused', name: file.name, problem } : { key, kind: 'file', name: file.name, id: file.id, bytes: file.bytes })
      }
      setRows((all) => [...all, ...added])
      return null
    })

  const move = (index: number, by: -1 | 1): void =>
    setRows((all) => {
      const next = [...all]
      ;[next[index], next[index + by]] = [next[index + by], next[index]]
      return next
    })

  const nameOf = (row: Row): string => (row.kind === 'doc' ? (tab?.name ?? '') : row.name)

  const merge = (): void =>
    run(async () => {
      // The edits on their way go in first.
      if (docId !== undefined) await deps.model.idle(docId)
      const list: MergePart[] = parts.map((row) =>
        // A copy goes: the engine takes the bytes it is given, and a second try needs them whole.
        row.kind === 'file'
          ? { title: stem(row.name), bytes: row.bytes.slice() }
          : { title: stem(tab?.name ?? ''), docId: docId ?? '' }
      )
      const bytes = await deps.engine.merge(list)
      // Named after the document, or else the first file. The save dialog starts in the
      // document's folder, or else the first file's; main never writes over any of them.
      const name = stem(tab?.name ?? (parts[0] ? nameOf(parts[0]) : ''))
      const sources = parts.flatMap((row) => (row.kind === 'file' ? [row.id] : []))
      const result = await deps.api.saveExport('pdf', t('pages.merge.fileName', { name }), bytes, tab?.path ?? '', sources)
      const notice = savedNotice(result, 'pages.merge.done')
      // As compressing does, the message offers to open the new file.
      return notice && (result.ok ? { notice, open: result.path, done: true } : { notice, done: false })
    })

  return (
    <Dialog title={t('pages.merge.title')} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(() => ready && merge())}>
        {rows.length === 0 && <p className="page-dialog-note">{t('pages.merge.empty')}</p>}
        <ul className="page-dialog-list" aria-label={t('pages.merge.list')}>
          {rows.map((row, index) => (
            <li key={row.key} className="page-dialog-list-item">
              <span className="page-dialog-list-text">
                <span className="page-dialog-list-name">
                  {row.kind === 'doc' ? `${t('pages.merge.thisDocument')} — ${nameOf(row)}` : row.name}
                </span>
                {row.kind === 'refused' && <span className="page-dialog-list-problem">{t(row.problem)}</span>}
              </span>
              <IconButton
                icon={ArrowUp}
                label={t('pages.merge.up')}
                tip={`${t('pages.merge.up')}: ${nameOf(row)}`}
                disabled={busy || index === 0}
                onClick={() => move(index, -1)}
              />
              <IconButton
                icon={ArrowDown}
                label={t('pages.merge.down')}
                tip={`${t('pages.merge.down')}: ${nameOf(row)}`}
                disabled={busy || index === rows.length - 1}
                onClick={() => move(index, 1)}
              />
              {row.kind !== 'doc' && (
                <IconButton
                  icon={X}
                  label={t('pages.merge.remove')}
                  tip={`${t('pages.merge.remove')}: ${nameOf(row)}`}
                  disabled={busy}
                  onClick={() => setRows((all) => all.filter((other) => other !== row))}
                />
              )}
            </li>
          ))}
        </ul>
        <div>
          <button type="button" className="button" disabled={busy} onClick={addFiles}>
            {t('pages.merge.add')}
          </button>
        </div>
        <DialogButtons label={t('pages.merge.run')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
