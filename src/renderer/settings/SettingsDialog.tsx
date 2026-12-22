// The settings dialog: a tab for each group of settings. A change is
// written to main (settings.json) and applies at once; there is no OK or
// Apply. Each tab that holds settings has its own "Restore defaults", which
// puts back only the settings that tab shows. App loads this module (and
// what it imports from this folder) the first time the settings are opened
// (React.lazy): nothing App loads at its start may import from here, types
// aside.
import { useTranslation } from 'react-i18next'
import type { UninstallApi } from '@kadran/ui/ui/UninstallSection'
import type { Api } from '../../shared/ipc'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings-schema'
import { TabbedDialog, type TabbedDialogTab } from '../../shared/ui/TabbedDialog'
import type { PrinterApi } from '../printDialog/usePrinters'
import { resetSettings, setSettings, useSettings } from '../state/settings'
import { AboutTab } from './AboutTab'
import { GeneralTab } from './GeneralTab'
import { NotesTab } from './NotesTab'
import { PrintTab } from './PrintTab'
import { SavingTab } from './SavingTab'
import { ShortcutsTab } from './ShortcutsTab'
import { ViewTab } from './ViewTab'

/** What every tab of the dialog gets. */
export interface SettingsTabProps {
  settings: Settings
  /** Writes the change; the store (and so the tab) follows main's answer. */
  change(patch: Partial<Settings>): void
  /** Puts this tab's settings back to their defaults. */
  reset(): void
}

export interface SettingsDialogProps {
  api: Pick<Api, 'openDefaultApps' | 'getVersion' | 'openAboutLink' | 'speechVoices' | 'openSpeechSettings'> &
    PrinterApi &
    UninstallApi
  /** The tab it opens on: 'general', 'view', 'saving', 'notes', 'print', 'shortcuts' or 'about'. */
  initial?: string
  onClose(): void
}

/** A tab: its id, its name's i18n key, the settings it shows, and how it is drawn. */
interface TabSpec {
  id: string
  label: string
  keys: readonly (keyof Settings)[]
  /**
   * What "Restore defaults" writes, for a tab that shows only some fields
   * of a setting (the rest stay as they are); without it the tab's keys are
   * put back whole.
   */
  restore?(settings: Settings): Partial<Settings>
  draw(props: SettingsTabProps): React.JSX.Element
}

const D = DEFAULT_SETTINGS

export default function SettingsDialog({ api, initial, onClose }: SettingsDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const settings = useSettings((state) => state.settings)
  const change = (patch: Partial<Settings>): void => void setSettings(patch)

  // The update check is not shown (that feature comes later), nor reset here.
  const specs: TabSpec[] = [
    {
      id: 'general',
      label: 'settings.tabs.general',
      keys: ['language', 'theme', 'restoreTabs'],
      draw: (props) => <GeneralTab {...props} openDefaultApps={api.openDefaultApps} uninstall={api} />
    },
    {
      id: 'view',
      label: 'settings.tabs.view',
      keys: ['defaultZoom', 'defaultViewMode', 'showSidebar', 'scrollBehavior', 'readingMode', 'contrastColors', 'speech'],
      draw: (props) => <ViewTab {...props} api={api} />
    },
    {
      id: 'saving',
      label: 'settings.tabs.saving',
      keys: ['saveMode', 'autoRecovery'],
      draw: (props) => <SavingTab {...props} />
    },
    {
      id: 'notes',
      label: 'settings.tabs.notes',
      keys: ['authorName', 'toolDefaults'],
      // The tools panel's other choices (note colour, width, font size) stay.
      restore: (s) => ({
        authorName: D.authorName,
        toolDefaults: { ...s.toolDefaults, highlight: D.toolDefaults.highlight, ink: D.toolDefaults.ink }
      }),
      draw: (props) => <NotesTab {...props} />
    },
    {
      id: 'print',
      label: 'settings.tabs.print',
      keys: ['print'],
      // What else the print dialog remembers (layout, size, sides…) stays.
      restore: (s) => ({ print: { ...s.print, printer: D.print.printer, paper: D.print.paper, parts: D.print.parts } }),
      draw: (props) => <PrintTab {...props} api={api} />
    },
    {
      id: 'shortcuts',
      label: 'settings.tabs.shortcuts',
      keys: [],
      draw: () => <ShortcutsTab />
    },
    // Holds no settings (so no "Restore defaults"); always the last tab.
    {
      id: 'about',
      label: 'about.tab',
      keys: [],
      draw: () => <AboutTab api={api} />
    }
  ]
  const reset = ({ keys, restore }: TabSpec): void =>
    void (restore ? setSettings(restore(useSettings.getState().settings)) : resetSettings(keys))
  const tabs: TabbedDialogTab[] = specs.map((spec) => ({
    id: spec.id,
    label: t(spec.label),
    render: () => spec.draw({ settings, change, reset: () => reset(spec) })
  }))

  return <TabbedDialog title={t('settings.title')} tabs={tabs} initial={initial} closeLabel={t('settings.close')} onClose={onClose} />
}
