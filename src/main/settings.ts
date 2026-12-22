// PDF's settings.json: the shared settings file built with PDF's schema.
// initSettings(dir) loads it from `app.getPath('userData')`; updateSettings
// merges a patch (undefined keys change nothing), validates and saves it.
import { createSettingsFile } from '@kadran/settings/main/settingsFile'
import { validateSettings, type Settings } from '../shared/settings-schema'

export const { initSettings, getSettings, updateSettings } = createSettingsFile<Settings>(validateSettings)
