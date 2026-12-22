// The settings as the page knows them: the shared settings store with PDF's
// settings, filled from the main process (whose settings.json is the one
// source) and changed only through it, over window.api. Everything in the
// page that reads a setting reads it here.
import { createSettingsStore } from '@kadran/settings/ui/settingsStore'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings-schema'

export const { useSettings, loadSettings, setSettings, resetSettings, watchSettings } = createSettingsStore<Settings>({
  defaults: DEFAULT_SETTINGS,
  get: () => window.api.getSettings(),
  update: (patch) => window.api.updateSettings(patch),
  systemLocales: () => window.api.getSystemLocales()
})
