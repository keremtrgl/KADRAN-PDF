// A watermark, page numbers, or a header or footer on the open document:
// one overlay op on the pages chosen (all when no range is given), which
// undo takes back like any other edit. Each field is held to what the
// engine takes (ops.ts); the colours come from the palette.
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { INK_COLORS, rgbToCss, type InkColorId } from '../../shared/palette'
import { Dialog } from '../../shared/ui/Dialog'
import { matchLocale } from '../../shared/lang'
import { isOverlayText, overlayTexts } from '../engine/ops'
import { chooseOverlayFont, type OverlayFontId } from '../engine/overlayFont'
import type { EditOp, Overlay, OverlayPosition } from '../engine/types'
import type { EditOutcome } from '../state/docModel'
import { readyFont } from '../state/overlayFonts'
import { DialogButtons, submitWith, useJob, type PageDialogProps } from './dialogKit'
import { noticeOf } from './pageActions'
import { parseRanges } from './ranges'

export type OverlayKind = Overlay['kind']

/** The longest overlay text and `{date}` text the engine takes (ops.ts). */
const MAX_TEXT = 200
const MAX_DATE = 40

/**
 * Today's date for `{date}`, in the interface language, as overlay text may
 * hold it (`isOverlayText`), in NFC: Intl's narrow and no-break spaces become
 * spaces and its direction marks go. Should anything else be left that may
 * not be stamped, the date is written as 2026-11-25.
 */
export function overlayDate(lang: string, now: number): string {
  const text = new Intl.DateTimeFormat(lang)
    .format(now)
    .replace(/[  ]/g, ' ')
    .replace(/[‎‏]/g, '')
    .normalize('NFC')
  return isOverlayText(text) && text.length <= MAX_DATE ? text : new Date(now).toISOString().slice(0, 10)
}

const POSITIONS: OverlayPosition[] = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right']

/** A number field: its text, and what it may be. */
interface NumberField {
  key: 'size' | 'opacity' | 'angle' | 'start'
  label: string
  min: number
  max: number
  integer?: boolean
}

const NUMBERS: Record<OverlayKind, NumberField[]> = {
  watermark: [
    { key: 'size', label: 'pages.overlay.size', min: 8, max: 200 },
    { key: 'opacity', label: 'pages.overlay.opacity', min: 5, max: 100 },
    { key: 'angle', label: 'pages.overlay.angle', min: -180, max: 180 }
  ],
  'page-numbers': [
    { key: 'start', label: 'pages.overlay.start', min: 1, max: 99_999, integer: true },
    { key: 'size', label: 'pages.overlay.size', min: 6, max: 36 }
  ],
  'header-footer': [
    { key: 'start', label: 'pages.overlay.start', min: 1, max: 99_999, integer: true },
    { key: 'size', label: 'pages.overlay.size', min: 6, max: 36 }
  ]
}

const TITLES: Record<OverlayKind, string> = {
  watermark: 'pages.overlay.watermark',
  'page-numbers': 'pages.overlay.pageNumbers',
  'header-footer': 'pages.overlay.headerFooter'
}

/** The value of a number field, or null when it is not a number it may be. */
function numberOf(text: string, field: NumberField): number | null {
  const value = text.trim() === '' ? Number.NaN : Number(text)
  if (!Number.isFinite(value) || value < field.min || value > field.max) return null
  return field.integer && !Number.isInteger(value) ? null : value
}

export interface OverlayDialogProps extends PageDialogProps {
  kind: OverlayKind
}

export function OverlayDialog({ kind, docId, tab, deps, onClose }: OverlayDialogProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const id = useId()
  const count = tab.info.pageCount
  const [range, setRange] = useState('')
  const [color, setColor] = useState<InkColorId>(kind === 'watermark' ? 'gray' : 'black')
  const [numbers, setNumbers] = useState<Record<NumberField['key'], string>>({
    size: kind === 'watermark' ? '60' : '10',
    opacity: '30',
    angle: '45',
    start: '1'
  })
  const [text, setText] = useState('')
  const [format, setFormat] = useState<'n' | 'n-of-total'>('n')
  const [position, setPosition] = useState<OverlayPosition>('bottom-center')
  const [place, setPlace] = useState<'header' | 'footer'>('footer')
  const [parts, setParts] = useState({ left: '', center: '', right: '' })
  const { busy, failure, run } = useJob(deps.notify, onClose, 'pages.failed')
  // The page order the range was typed against (`orderRev`, as page actions
  // keep it): an overlay is refused when the pages moved since.
  const orderRev = (): number => deps.model.store.getState().docs[docId]?.orderRev ?? 0
  const shownOrder = useRef(orderRev())

  const groups = range.trim() === '' ? [Array.from({ length: count }, (_, k) => k)] : parseRanges(range, count)
  const pages = groups && groups.flat().sort((a, b) => a - b)
  const texts = kind === 'watermark' ? [text] : kind === 'header-footer' ? [parts.left, parts.center, parts.right] : []
  const values = NUMBERS[kind].map((field) => numberOf(numbers[field.key], field))
  const badNumber = NUMBERS[kind].find((_, k) => values[k] === null)
  const problem: [string, Record<string, string>?] | null = !pages
    ? ['pages.split.badRanges', { last: String(count) }]
    : texts.some((s) => !isOverlayText(s))
      ? ['pages.overlay.badText']
      : badNumber
        ? ['pages.overlay.badNumber', { min: String(badNumber.min), max: String(badNumber.max) }]
        : null
  const ready = problem === null && pages !== null && pages.length > 0 && (texts.length === 0 || texts.join('') !== '')

  /** The overlay the fields make, its texts in NFC (as they are drawn); only called when they are `ready`. */
  const overlay = (): Overlay => {
    const nfc = (s: string): string => s.normalize('NFC')
    const value = (key: NumberField['key']): number => values[NUMBERS[kind].findIndex((field) => field.key === key)] as number
    const rgb: [number, number, number] = [...INK_COLORS[color]]
    switch (kind) {
      case 'watermark':
        return { kind, text: nfc(text), size: value('size'), opacity: value('opacity') / 100, angle: value('angle'), color: rgb }
      case 'page-numbers':
        return { kind, format, position, start: value('start'), size: value('size'), color: rgb }
      case 'header-footer':
        return {
          kind,
          place,
          left: nfc(parts.left),
          center: nfc(parts.center),
          right: nfc(parts.right),
          size: value('size'),
          color: rgb,
          start: value('start'),
          date: overlayDate(i18n.language, Date.now())
        }
    }
  }

  /**
   * Applies the overlay once the document's turn has come. When the page
   * order changed after the dialog opened (or after the last refusal), the
   * page numbers would hit other pages than the user meant: it is refused
   * with a message and the dialog stays, now on the order shown, to apply
   * again. Text Helvetica cannot draw goes with a Windows font: the fonts
   * `chooseOverlayFont` names are tried in order, each readied first (one
   * Windows lacks is passed over), and the next one is tried when the
   * engine finds a character the font has no glyph for. With none left the
   * user is told.
   */
  const apply = (): void =>
    run(async () => {
      if (!ready || !pages) return null
      const made = overlay()
      const choice = chooseOverlayFont(overlayTexts(made), matchLocale(i18n.language) ?? 'en')
      const fonts: (OverlayFontId | undefined)[] = choice === 'helvetica' ? [undefined] : choice
      for (const font of fonts) {
        if (font !== undefined && !(await readyFont(font, deps))) continue
        const op: EditOp = font === undefined ? { type: 'overlay', pages, overlay: made } : { type: 'overlay', pages, overlay: made, font }
        let moved = false
        const build = async (): Promise<EditOp | null> => {
          moved = orderRev() !== shownOrder.current
          return moved ? null : op
        }
        let outcome: EditOutcome | null = await deps.model.editLater(docId, build)
        // A save rebased the document before its turn: the pages are where they were, so it goes again.
        if (outcome && !outcome.ok && outcome.reason === 'stale') outcome = await deps.model.editLater(docId, build)
        if (moved) {
          shownOrder.current = orderRev()
          return { notice: { key: 'pages.overlay.moved' }, done: false }
        }
        if (outcome?.ok) return { notice: null, done: true }
        // Refused before it began (nothing was logged): the next font may have every glyph.
        if (outcome?.reason === 'no-font') continue
        return { notice: (outcome && noticeOf(outcome)) ?? { key: 'pages.failed' }, done: false }
      }
      return { notice: { key: 'pages.overlay.noFont' }, done: false }
    })

  const textField = (value: string, label: string, onChange: (value: string) => void, key: string) => (
    <div className="page-dialog-field" key={key}>
      <label htmlFor={`${id}-${key}`}>{t(label)}</label>
      <input
        id={`${id}-${key}`}
        className="page-dialog-input"
        value={value}
        maxLength={MAX_TEXT}
        aria-invalid={!isOverlayText(value)}
        aria-describedby={`${id}-problem`}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
  const select = <T extends string>(value: T, label: string, options: [T, string][], onChange: (value: T) => void, key: string) => (
    <div className="page-dialog-field" key={key}>
      <label htmlFor={`${id}-${key}`}>{t(label)}</label>
      <select id={`${id}-${key}`} className="page-dialog-input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {t(name)}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <Dialog title={t(TITLES[kind])} open onClose={busy ? () => {} : onClose}>
      <form className="page-dialog" onSubmit={submitWith(apply)}>
        {kind === 'watermark' && textField(text, 'pages.overlay.text', setText, 'text')}
        {kind === 'page-numbers' && (
          <>
            {select(format, 'pages.overlay.format', [['n', 'pages.overlay.formatN'], ['n-of-total', 'pages.overlay.formatNOfTotal']], setFormat, 'format')}
            {select(position, 'pages.overlay.position', POSITIONS.map((p) => [p, `pages.overlay.positions.${p}`]), setPosition, 'position')}
          </>
        )}
        {kind === 'header-footer' && (
          <>
            {select(place, 'pages.overlay.place', [['header', 'pages.overlay.header'], ['footer', 'pages.overlay.footer']], setPlace, 'place')}
            {(['left', 'center', 'right'] as const).map((part) =>
              textField(parts[part], `pages.overlay.${part}`, (value) => setParts((all) => ({ ...all, [part]: value })), part)
            )}
            <p className="page-dialog-note">{t('pages.overlay.partsHint')}</p>
          </>
        )}
        <div className="page-dialog-row">
          {NUMBERS[kind].map((field, k) => (
            <div className="page-dialog-field" key={field.key}>
              <label htmlFor={`${id}-${field.key}`}>{t(field.label)}</label>
              <input
                id={`${id}-${field.key}`}
                className="page-dialog-input page-dialog-number"
                type="number"
                min={field.min}
                max={field.max}
                step={field.integer ? 1 : 'any'}
                value={numbers[field.key]}
                aria-invalid={values[k] === null}
                aria-describedby={`${id}-problem`}
                onChange={(e) => setNumbers((all) => ({ ...all, [field.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="annot-swatches page-dialog-swatches" role="group" aria-label={t('annot.color')}>
          {(Object.entries(INK_COLORS) as [InkColorId, readonly [number, number, number]][]).map(([name, rgb]) => (
            <button
              key={name}
              type="button"
              className="annot-swatch"
              aria-label={t(`palette.${name}`)}
              aria-pressed={color === name}
              style={{ background: rgbToCss(rgb) }}
              onClick={() => setColor(name)}
            />
          ))}
        </div>
        <div className="page-dialog-field">
          <label htmlFor={`${id}-pages`}>{t('pages.overlay.pages')}</label>
          <input
            id={`${id}-pages`}
            className="page-dialog-input"
            value={range}
            placeholder={t('pages.overlay.allPages')}
            spellCheck={false}
            aria-invalid={!pages}
            aria-describedby={`${id}-problem`}
            onChange={(e) => setRange(e.target.value)}
          />
        </div>
        <p id={`${id}-problem`} className="page-dialog-problem" role="alert">
          {problem ? t(problem[0], problem[1] ?? {}) : ''}
        </p>
        <DialogButtons label={t('pages.overlay.apply')} ready={ready} busy={busy} failure={failure} onCancel={onClose} />
      </form>
    </Dialog>
  )
}
