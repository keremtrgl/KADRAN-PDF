// Settings, Notes and signatures: the author name written into new notes,
// the colours the highlight and the pen start with, and the saved
// signatures (a new one is made as in the signature tool; deleting one
// asks first).
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SignatureEntry } from '../../shared/ipc'
import { INK_COLORS, MARKUP_COLORS, rgbToCss, type InkColorId, type MarkupColorId } from '../../shared/palette'
import { capAuthorName, type ToolDefaults } from '../../shared/settings-schema'
import { Dialog } from '../../shared/ui/Dialog'
import { SettingRow } from '../../shared/ui/SettingRow'
import { MAX_SAVED_SIGNATURES, NewSignature, useObjectUrls } from '../annot/SignatureDialog'
import type { PendingImage } from '../annot/toolState'
import type { SettingsTabProps } from './SettingsDialog'

/** How long the author name rests after the last key before it is stored. */
export const AUTHOR_DELAY_MS = 500

const MARKUP_IDS = Object.keys(MARKUP_COLORS) as MarkupColorId[]
const INK_IDS = Object.keys(INK_COLORS) as InkColorId[]

export function NotesTab({ settings, change, reset }: SettingsTabProps): React.JSX.Element {
  const { t } = useTranslation()
  const author = useAuthorName(settings.authorName, (authorName) => change({ authorName }))
  const setDefault = (patch: Partial<ToolDefaults>): void => change({ toolDefaults: { ...settings.toolDefaults, ...patch } })

  return (
    <div className="settings-tab">
      <SettingRow label={t('settings.notes.author')} hint={t('settings.notes.authorHint')}>
        <input
          type="text"
          className="page-dialog-input"
          value={author.text}
          spellCheck={false}
          onChange={(e) => author.type(e.target.value)}
          onBlur={author.store}
        />
      </SettingRow>
      <SettingRow label={t('settings.notes.highlightColor')}>
        <Swatches
          label={t('settings.notes.highlightColor')}
          colors={MARKUP_IDS.map((id) => ({ id, color: MARKUP_COLORS[id], name: t(`palette.${id}`) }))}
          chosen={settings.toolDefaults.highlight}
          onChoose={(highlight) => setDefault({ highlight })}
        />
      </SettingRow>
      <SettingRow label={t('settings.notes.inkColor')}>
        <Swatches
          label={t('settings.notes.inkColor')}
          colors={INK_IDS.map((id) => ({ id, color: INK_COLORS[id], name: t(`palette.${id}`) }))}
          chosen={settings.toolDefaults.ink}
          onChoose={(ink) => setDefault({ ink })}
        />
      </SettingRow>
      <Signatures />
      <div className="settings-reset">
        <button
          type="button"
          className="button"
          onClick={() => {
            author.drop()
            reset()
          }}
        >
          {t('settings.reset')}
        </button>
      </div>
    </div>
  )
}

/**
 * The author name as it is typed: stored AUTHOR_DELAY_MS after the last
 * change, when the field is left, and when the tab goes (another tab, or
 * the dialog closed). At most MAX_AUTHOR_NAME characters. While nothing is
 * waiting to be stored it shows the stored name.
 */
function useAuthorName(stored: string, store: (name: string) => void) {
  const [text, setText] = useState(stored)
  const waiting = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const storeRef = useRef(store)
  storeRef.current = store

  const flush = (): void => {
    clearTimeout(timer.current)
    const name = waiting.current
    waiting.current = null
    if (name !== null) storeRef.current(name)
  }
  const flushRef = useRef(flush)
  flushRef.current = flush

  useEffect(() => () => flushRef.current(), [])
  useEffect(() => {
    if (waiting.current === null) setText(stored)
  }, [stored])

  return {
    text,
    type(value: string): void {
      const name = capAuthorName(value)
      setText(name)
      waiting.current = name
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, AUTHOR_DELAY_MS)
    },
    store: flush,
    /** Forgets what waits to be stored (the name is reset). */
    drop(): void {
      clearTimeout(timer.current)
      waiting.current = null
      setText(stored)
    }
  }
}

function Swatches<Id extends string>({
  label,
  colors,
  chosen,
  onChoose
}: {
  label: string
  /** Each colour: its id, its value and its name. */
  colors: { id: Id; color: readonly [number, number, number]; name: string }[]
  chosen: Id
  onChoose(id: Id): void
}): React.JSX.Element {
  return (
    <div className="annot-swatches" role="group" aria-label={label}>
      {colors.map(({ id, color, name }) => (
        <button
          key={id}
          type="button"
          className="annot-swatch"
          aria-label={name}
          aria-pressed={chosen === id}
          style={{ background: rgbToCss(color) }}
          onClick={() => onChoose(id)}
        />
      ))}
    </div>
  )
}

/** The saved signatures: shown, deleted (after asking) and made anew. They live in main (main/signatures.ts). */
function Signatures(): React.JSX.Element {
  const { t } = useTranslation()
  const [saved, setSaved] = useState<SignatureEntry[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [making, setMaking] = useState(false)
  /** The signature whose deletion is being asked about, with its number. */
  const [asking, setAsking] = useState<{ entry: SignatureEntry; n: number } | null>(null)
  const alive = useRef(true)
  const newButton = useRef<HTMLButtonElement>(null)

  const load = (): Promise<void> =>
    // A failure says nothing of why (the main process gives no reason, so no path reaches the page).
    window.api
      .listSignatures()
      .catch(() => null)
      .then((list) => {
        if (!alive.current) return
        if (list) setSaved(list)
        else setProblem('signature.listFailed')
      })

  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
    }
  }, [])

  const list = saved ?? []
  const thumbs = useObjectUrls(useMemo(() => (saved ?? []).map((s) => s.png), [saved]))

  const add = async (image: PendingImage): Promise<void> => {
    setProblem(null)
    const entry = await window.api.addSignature(image.bytes).catch(() => null)
    if (!alive.current) return
    setMaking(false)
    if (entry) await load()
    else setProblem('settings.notes.notSaved')
  }

  const remove = async (entry: SignatureEntry): Promise<void> => {
    setAsking(null)
    setProblem(null)
    const deleted = await window.api.deleteSignature(entry.id).catch(() => false)
    if (!alive.current) return
    if (deleted) {
      setSaved((before) => (before ?? []).filter((s) => s.id !== entry.id))
      // Its × went with it: the focus goes on to what is left.
      newButton.current?.focus()
    } else setProblem('signature.deleteFailed')
  }

  const full = list.length >= MAX_SAVED_SIGNATURES

  return (
    <section className="settings-signatures" aria-label={t('settings.notes.signatures')}>
      <h3 className="signature-heading">{t('settings.notes.signatures')}</h3>
      {saved !== null && list.length === 0 && <p className="signature-note">{t('settings.notes.noSignatures')}</p>}
      {list.length > 0 && (
        <ul className="signature-list">
          {list.map((entry, i) => (
            <li key={entry.id} className="signature-item">
              <span className="signature-use settings-signature">
                <img src={thumbs[i]} alt={t('settings.notes.signature', { n: i + 1 })} draggable={false} />
              </span>
              <button
                type="button"
                className="signature-delete"
                aria-label={t('signature.delete', { n: i + 1 })}
                onClick={() => setAsking({ entry, n: i + 1 })}
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full && <p className="signature-note">{t('signature.full')}</p>}
      {problem && (
        <p className="signature-problem" role="alert">
          {t(problem)}
        </p>
      )}
      <div>
        <button ref={newButton} type="button" className="button" disabled={full} onClick={() => setMaking(true)}>
          {t('settings.notes.newSignature')}
        </button>
      </div>
      <Dialog title={t('settings.notes.newSignatureTitle')} open={making} onClose={() => setMaking(false)}>
        <div className="signature-dialog">
          <NewSignature saveLabel={t('settings.notes.save')} onSave={add} onCancel={() => setMaking(false)} />
        </div>
      </Dialog>
      <Dialog title={t('settings.notes.deleteTitle')} open={asking !== null} onClose={() => setAsking(null)}>
        {asking && (
          <>
            <p className="settings-question">{t('settings.notes.deleteText', { n: asking.n })}</p>
            <div className="dialog-actions">
              <button type="button" className="button" onClick={() => setAsking(null)}>
                {t('settings.notes.keep')}
              </button>
              <button type="button" className="button button-primary" onClick={() => void remove(asking.entry)}>
                {t('settings.notes.deleteConfirm')}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </section>
  )
}
