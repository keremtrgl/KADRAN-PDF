// The app's own print dialog: on the left the sheets as they will come out,
// on the right the choices. Print sends the job straight to the printer
// (printing.ts) and remembers the choices but the copies and the pages;
// "Print with the Windows dialog" is always there and takes the system's
// print dialog as before, the way left when the printers cannot be listed.
// App loads this module (and what it imports from this folder) the first
// time printing is asked for (React.lazy): nothing App loads at its start
// may import from here, types aside.
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Api } from '../../shared/ipc'
import { MAX_PRINT_COPIES, type Parity } from '../../shared/printPages'
import { planSheets, type PagesPerSheet, type PrintOrientation, type SheetSpec } from '../../shared/printSheets'
import {
  MAX_PRINT_PERCENT,
  MIN_PRINT_PERCENT,
  type PrintParts,
  type PrintSettings
} from '../../shared/settings-schema'
import { Dialog } from '../../shared/ui/Dialog'
import { messageOf } from '../../shared/util'
import type { EngineClient } from '../engine/client'
import type { DocInfo } from '../engine/types'
import { submitWith } from '../pages/dialogKit'
import type { DirectOptions } from '../printing'
import { setSettings, useSettings } from '../state/settings'
import type { Tab } from '../state/tabs'
import {
  choosePrinter,
  copiesValid,
  duplexShown,
  formPages,
  layoutOf,
  rangesWrong,
  withLayout,
  type Layout,
  type PrintForm
} from './printForm'
import { PrintPreview } from './PrintPreview'
import { usePrinters, type PrinterApi } from './usePrinters'

/** The document's tab, as the print dialog reads it. */
export type PrintTab = Pick<Tab, 'name' | 'currentPage'> & { info: DocInfo }

export interface PrintDialogProps {
  docId: string
  /** The document's tab, while it is open and loaded. */
  tab(docId: string): PrintTab | undefined
  engine: Pick<EngineClient, 'renderForPrint'>
  api: PrinterApi & Pick<Api, 'openPrinterPreferences'>
  /** Prints straight to the printer. */
  onPrint(direct: DirectOptions): void
  /** Prints every page through the system's print dialog. */
  onSystemPrint(): void
  onClose(): void
}

/** The paper shown until the printer says which it has: A4, without margins. */
const FALLBACK_PAPER = { width: 595.28, height: 841.89 }
const NO_MARGINS = { left: 0, top: 0, right: 0, bottom: 0 }

const ORIENTATIONS: readonly PrintOrientation[] = ['auto', 'portrait', 'landscape']
const SCALES: readonly PrintSettings['scale']['mode'][] = ['fit', 'actual', 'custom']
const LAYOUTS: readonly Layout[] = [1, 2, 4, 6, 9, 16, 'booklet']
const DUPLEX: readonly PrintSettings['duplex'][] = ['simplex', 'long', 'short']
const PARTS: readonly PrintParts[] = ['all', 'document', 'forms']
const PARITIES: readonly Parity[] = ['all', 'odd', 'even']

export default function PrintDialog({ docId, tab, ...props }: PrintDialogProps): React.JSX.Element | null {
  const { onClose } = props
  const doc = tab(docId)
  // The document went: the dialog goes with it.
  const gone = doc === undefined
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (!doc) return null
  return <PrintDialogBox key={docId} docId={docId} doc={doc} {...props} />
}

/** A whole number of copies, or NaN. */
function readCopies(text: string): number {
  return /^\s*\d+\s*$/.test(text) ? Number(text) : Number.NaN
}

/** A scale within MIN..MAX_PRINT_PERCENT, or null. */
function readPercent(text: string): number | null {
  const value = Number(text.replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) && value >= MIN_PRINT_PERCENT && value <= MAX_PRINT_PERCENT
    ? value
    : null
}

function PrintDialogBox({
  docId,
  doc,
  engine,
  api,
  onPrint,
  onSystemPrint,
  onClose
}: Omit<PrintDialogProps, 'tab'> & { doc: PrintTab }): React.JSX.Element {
  const { t } = useTranslation()
  const id = useId()
  const { pageCount, pageSizes } = doc.info
  // The remembered choices, as they were when the dialog opened.
  const [settings, setChoices] = useState<PrintSettings>(() => useSettings.getState().settings.print)
  const [copiesText, setCopiesText] = useState('1')
  const [range, setRange] = useState<PrintForm['range']>({ kind: 'all', text: '' })
  const [parity, setParity] = useState<Parity>('all')
  const [percentText, setPercentText] = useState(() =>
    String(settings.scale.mode === 'custom' ? settings.scale.percent : 100)
  )
  const [preferencesFailed, setPreferencesFailed] = useState(false)
  const change = (patch: Partial<PrintSettings>): void => setChoices((before) => ({ ...before, ...patch }))

  const { list, printer, answer } = usePrinters(api, { printer: settings.printer, paper: settings.paper })
  // The last answer about this printer, and whether it is for the paper chosen.
  const known = answer && answer.query.name === printer ? answer : undefined
  const fresh = known && known.query.paper === settings.paper ? known : undefined
  /** Undefined while the printer is being asked; null when it does not answer. */
  const details = fresh?.details
  // Until a new answer comes, the last one about this printer is shown.
  const shown = known?.details ?? undefined
  const canDuplex = shown?.duplex ?? true
  const canColor = shown?.color ?? true
  // A printer without the paper asked for answers with the one it takes instead.
  const chosen: PrintSettings = { ...settings, printer, paper: details ? details.paper : settings.paper }

  const copies = readCopies(copiesText)
  const copiesOk = copiesValid(copies)
  // Several pages to a sheet, or a booklet, fit their pages: the size is not used then.
  const scaleOff = settings.booklet || settings.perSheet > 1
  const percentBad = !scaleOff && settings.scale.mode === 'custom' && readPercent(percentText) === null
  const form: PrintForm = { settings: chosen, copies, range, parity }
  const pages = formPages(form, { pageCount, currentPage: doc.currentPage })
  const wrongRanges = rangesWrong(form, pageCount)

  const paperInfo = shown?.papers.find((p) => p.id === chosen.paper)
  const spec: SheetSpec = {
    paper: paperInfo ? { width: paperInfo.width, height: paperInfo.height } : FALLBACK_PAPER,
    margins: shown?.margins ?? NO_MARGINS,
    orientation: chosen.orientation,
    scale: chosen.scale,
    perSheet: chosen.perSheet,
    booklet: chosen.booklet
  }
  const planKey = JSON.stringify([pages, spec])
  // planKey stands for pages and spec.
  const sheets = useMemo(() => (pages ? planSheets(pages, pageSizes, spec) : []), [planKey, pageSizes])

  const noPrinter = list === null || list?.length === 0
  const ready = !noPrinter && printer !== null && details != null && pages !== null && copiesOk && !percentBad

  const problem = (): string => {
    if (list === null) return t('printing.bridgeDown')
    if (list?.length === 0) return t('printing.noPrinters')
    if (fresh && details === null) return t('printing.unavailable')
    if (preferencesFailed) return t('printing.preferencesFailed')
    if (wrongRanges) return t('printing.badRanges', { last: String(pageCount) })
    if (pages === null && !(range.kind === 'ranges' && range.text.trim() === '')) return t('printing.noPages')
    if (!copiesOk) return t('printing.badCopies', { max: String(MAX_PRINT_COPIES) })
    if (percentBad) return t('printing.badPercent', { min: String(MIN_PRINT_PERCENT), max: String(MAX_PRINT_PERCENT) })
    return ''
  }

  const print = (): void => {
    if (!ready || !pages) return
    void setSettings({ print: chosen })
    onPrint({ settings: chosen, copies, pages })
    onClose()
  }
  const systemPrint = (): void => {
    onSystemPrint()
    onClose()
  }
  const openPreferences = (): void => {
    if (printer === null) return
    setPreferencesFailed(false)
    api.openPrinterPreferences(printer).then(
      (opened) => {
        if (!opened) setPreferencesFailed(true)
      },
      (error: unknown) => {
        console.error('The printer settings could not be opened:', messageOf(error))
        setPreferencesFailed(true)
      }
    )
  }

  const field = (name: string): string => `${id}-${name}`
  const problemId = field('problem')
  const layout = layoutOf(chosen)
  const sides = duplexShown(chosen, canDuplex)

  return (
    <Dialog title={t('printing.title')} open onClose={onClose}>
      <form className="print-dialog" onSubmit={submitWith(print)}>
        <div className="print-dialog-body">
          <div className="print-dialog-settings">
            <Row id={field('printer')} label={t('printing.printer')}>
              <select
                id={field('printer')}
                className="page-dialog-input"
                value={printer ?? ''}
                disabled={!list || list.length === 0}
                onChange={(e) => {
                  setPreferencesFailed(false)
                  change({ printer: e.target.value })
                }}
              >
                {list && list.length > 0 ? (
                  list.map(({ name, isDefault }) => (
                    <option key={name} value={name}>
                      {isDefault ? t('printing.defaultPrinter', { name }) : name}
                    </option>
                  ))
                ) : (
                  <option value="">{list === undefined ? t('printing.loading') : t('printing.none')}</option>
                )}
              </select>
              <button
                type="button"
                className="button print-dialog-preferences"
                disabled={printer === null}
                onClick={openPreferences}
              >
                {t('printing.preferences')}
              </button>
            </Row>
            <Row id={field('copies')} label={t('printing.copies')}>
              <input
                id={field('copies')}
                type="number"
                className="page-dialog-input page-dialog-number"
                min={1}
                max={MAX_PRINT_COPIES}
                step={1}
                value={copiesText}
                aria-invalid={!copiesOk}
                aria-describedby={problemId}
                onChange={(e) => setCopiesText(e.target.value)}
              />
            </Row>
            <fieldset className="print-dialog-range">
              <legend>{t('printing.range')}</legend>
              <div className="page-dialog-row">
                {(
                  [
                    ['all', t('printing.allPages')],
                    ['current', t('printing.currentPage', { page: String(doc.currentPage + 1) })],
                    ['ranges', t('printing.ranges')]
                  ] as const
                ).map(([kind, label]) => (
                  <label key={kind} className="page-dialog-check">
                    <input
                      type="radio"
                      name={field('range')}
                      checked={range.kind === kind}
                      onChange={() => setRange({ ...range, kind })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <input
                type="text"
                className="page-dialog-input"
                aria-label={t('printing.pageNumbers')}
                value={range.text}
                placeholder={t('printing.rangesHint')}
                spellCheck={false}
                aria-invalid={wrongRanges}
                aria-describedby={problemId}
                onChange={(e) => setRange({ kind: 'ranges', text: e.target.value })}
              />
            </fieldset>
            <Row id={field('parity')} label={t('printing.parity')}>
              <select
                id={field('parity')}
                className="page-dialog-input"
                value={parity}
                disabled={range.kind === 'current'}
                onChange={(e) => setParity(e.target.value as Parity)}
              >
                {PARITIES.map((value) => (
                  <option key={value} value={value}>
                    {t(`printing.parities.${value}`)}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={field('paper')} label={t('printing.paper')}>
              <select
                id={field('paper')}
                className="page-dialog-input"
                value={String(chosen.paper)}
                disabled={!shown || shown.papers.length === 0}
                onChange={(e) => change({ paper: Number(e.target.value) })}
              >
                {shown && shown.papers.length > 0 ? (
                  shown.papers.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))
                ) : (
                  <option value={String(chosen.paper)}>{t('printing.none')}</option>
                )}
              </select>
            </Row>
            <Row id={field('orientation')} label={t('printing.orientation')}>
              <select
                id={field('orientation')}
                className="page-dialog-input"
                value={chosen.orientation}
                disabled={chosen.booklet}
                onChange={(e) => change({ orientation: e.target.value as PrintOrientation })}
              >
                {ORIENTATIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`printing.orientations.${value}`)}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={field('scale')} label={t('printing.scale')}>
              <div className="print-dialog-inline">
                <select
                  id={field('scale')}
                  className="page-dialog-input"
                  value={chosen.scale.mode}
                  disabled={scaleOff}
                  onChange={(e) => {
                    const mode = e.target.value as PrintSettings['scale']['mode']
                    change({ scale: mode === 'custom' ? { mode, percent: readPercent(percentText) ?? 100 } : { mode } })
                  }}
                >
                  {SCALES.map((value) => (
                    <option key={value} value={value}>
                      {t(`printing.scales.${value}`)}
                    </option>
                  ))}
                </select>
                {chosen.scale.mode === 'custom' && (
                  <input
                    type="number"
                    className="page-dialog-input page-dialog-number"
                    aria-label={t('printing.percent')}
                    min={MIN_PRINT_PERCENT}
                    max={MAX_PRINT_PERCENT}
                    value={percentText}
                    disabled={scaleOff}
                    aria-invalid={percentBad}
                    aria-describedby={problemId}
                    onChange={(e) => {
                      setPercentText(e.target.value)
                      const percent = readPercent(e.target.value)
                      if (percent !== null) change({ scale: { mode: 'custom', percent } })
                    }}
                  />
                )}
              </div>
            </Row>
            <Row id={field('layout')} label={t('printing.layout')}>
              <select
                id={field('layout')}
                className="page-dialog-input"
                value={String(layout)}
                onChange={(e) => {
                  const value = e.target.value
                  const next: Layout = value === 'booklet' ? 'booklet' : (Number(value) as PagesPerSheet)
                  setChoices((before) => withLayout(before, next))
                }}
              >
                {LAYOUTS.map((value) => (
                  <option key={value} value={String(value)}>
                    {value === 'booklet' ? t('printing.booklet') : String(value)}
                  </option>
                ))}
              </select>
            </Row>
            <Row
              id={field('duplex')}
              label={t('printing.duplex')}
              note={canDuplex ? undefined : t(chosen.booklet ? 'printing.bookletOneSided' : 'printing.noDuplex')}
            >
              <select
                id={field('duplex')}
                className="page-dialog-input"
                value={sides.value}
                disabled={sides.locked}
                onChange={(e) => change({ duplex: e.target.value as PrintSettings['duplex'] })}
              >
                {DUPLEX.map((value) => (
                  <option key={value} value={value}>
                    {t(`printing.duplexes.${value}`)}
                  </option>
                ))}
              </select>
            </Row>
            <Row id={field('color')} label={t('printing.color')} note={canColor ? undefined : t('printing.noColor')}>
              <select
                id={field('color')}
                className="page-dialog-input"
                value={chosen.color && canColor ? 'color' : 'grey'}
                disabled={!canColor}
                onChange={(e) => change({ color: e.target.value === 'color' })}
              >
                <option value="color">{t('printing.colors.color')}</option>
                <option value="grey">{t('printing.colors.grey')}</option>
              </select>
            </Row>
            <Row id={field('parts')} label={t('printing.parts')}>
              <select
                id={field('parts')}
                className="page-dialog-input"
                value={chosen.parts}
                onChange={(e) => change({ parts: e.target.value as PrintParts })}
              >
                {PARTS.map((value) => (
                  <option key={value} value={value}>
                    {t(`printing.partsOf.${value}`)}
                  </option>
                ))}
              </select>
            </Row>
          </div>
          <PrintPreview
            docId={docId}
            engine={engine}
            sheets={sheets}
            sizes={pageSizes}
            spec={spec}
            parts={chosen.parts}
            grey={!(chosen.color && canColor)}
          />
        </div>
        <p id={problemId} className="page-dialog-problem" role="alert">
          {problem()}
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            className={noPrinter ? 'button button-primary print-dialog-system' : 'button print-dialog-system'}
            onClick={systemPrint}
          >
            {t('printing.systemDialog')}
          </button>
          <button type="button" className="button" onClick={onClose}>
            {t('printing.cancel')}
          </button>
          <button type="submit" className="button button-primary" disabled={!ready}>
            {t('printing.print')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** A choice of the dialog: its label, its control, and why it is off. */
function Row({
  id,
  label,
  note,
  children
}: {
  id: string
  label: string
  note?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      <label htmlFor={id} className="print-dialog-label">
        {label}
      </label>
      <div className="print-dialog-control">
        {children}
        {note && <p className="page-dialog-note">{note}</p>}
      </div>
    </>
  )
}
