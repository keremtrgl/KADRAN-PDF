// Settings, Printing: the printer, the paper and what is printed, as the
// print dialog starts with them (it remembers what is printed with too). A
// remembered printer that is gone shows as the one the dialog would offer
// instead (the Windows default), as in the dialog.
import { useTranslation } from 'react-i18next'
import type { PrintParts, PrintSettings } from '../../shared/settings-schema'
import { SettingRow } from '../../shared/ui/SettingRow'
import { usePrinters, type PrinterApi } from '../printDialog/usePrinters'
import type { SettingsTabProps } from './SettingsDialog'

const PARTS: readonly PrintParts[] = ['all', 'document', 'forms']

export function PrintTab({ settings, change, reset, api }: SettingsTabProps & { api: PrinterApi }): React.JSX.Element {
  const { t } = useTranslation()
  const print = settings.print
  const { list, printer, answer } = usePrinters(api, { printer: print.printer, paper: print.paper })
  // The last answer about the printer shown, and whether it is for the paper chosen.
  const known = answer && answer.query.name === printer ? answer : undefined
  const details = known?.details
  const fresh = known && known.query.paper === print.paper ? known : undefined
  // A printer without the paper chosen answers with the one it takes instead.
  const paper = fresh?.details ? fresh.details.paper : print.paper

  /** Writes a choice with the printer shown, which is the one used from now on. */
  const choose = (patch: Partial<PrintSettings>): void => change({ print: { ...print, printer: printer ?? print.printer, ...patch } })

  const problem =
    list === null
      ? t('settings.print.listFailed')
      : list?.length === 0
        ? t('settings.print.noPrinters')
        : fresh && fresh.details === null
          ? t('settings.print.unavailable')
          : null

  return (
    <div className="settings-tab">
      <p className="settings-intro">{t('settings.print.intro')}</p>
      <SettingRow label={t('printing.printer')}>
        <select
          className="page-dialog-input"
          value={printer ?? ''}
          disabled={!list || list.length === 0}
          onChange={(e) => choose({ printer: e.target.value })}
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
      </SettingRow>
      <SettingRow label={t('printing.paper')}>
        <select
          className="page-dialog-input"
          value={String(paper)}
          disabled={!details || details.papers.length === 0}
          onChange={(e) => choose({ paper: Number(e.target.value) })}
        >
          {details && details.papers.length > 0 ? (
            details.papers.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))
          ) : (
            <option value={String(paper)}>{t('printing.none')}</option>
          )}
        </select>
      </SettingRow>
      <SettingRow label={t('printing.parts')}>
        <select
          className="page-dialog-input"
          value={print.parts}
          onChange={(e) => choose({ parts: e.target.value as PrintParts })}
        >
          {PARTS.map((value) => (
            <option key={value} value={value}>
              {t(`printing.partsOf.${value}`)}
            </option>
          ))}
        </select>
      </SettingRow>
      {problem && (
        <p className="page-dialog-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="settings-reset">
        <button type="button" className="button" onClick={reset}>
          {t('settings.reset')}
        </button>
      </div>
    </div>
  )
}
