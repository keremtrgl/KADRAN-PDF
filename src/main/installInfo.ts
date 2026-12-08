// What the installer (Plan 6) tells the app: the install.json it leaves
// beside the exe (schema 1, camelCase). The app reads only what it needs:
// which product, its version, for whom it was installed and the language
// chosen in the installer. A Store build and an unpacked build have none.
import { readFileSync } from 'node:fs'
import { win32 } from 'node:path'
import { BRAND } from '../shared/brand'
import { LANGS, type Lang } from '../shared/lang'
import type { Settings } from '../shared/settings-schema'
import { isRecord } from '../shared/util'

/** The file the installer writes into the install folder. */
export const INSTALL_INFO_FILE = 'install.json'

/** The install.json schema this app understands. */
const SCHEMA = 1

export interface InstallInfo {
  productId: string
  version: string
  scope: 'user' | 'machine'
  /** The installer's language; null when none was chosen or it is one the app does not have. */
  language: Lang | null
}

function asLang(value: unknown): Lang | null {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value) ? (value as Lang) : null
}

/**
 * `<exeDir>\install.json`. Null when there is none, when it cannot be read
 * or parsed, and when its schema or its product (BRAND.appId) is another.
 */
export function readInstallInfo(exeDir: string, deps: { readFile?(path: string): string } = {}): InstallInfo | null {
  const readFile = deps.readFile ?? ((path: string) => readFileSync(path, 'utf8'))
  let data: unknown
  try {
    data = JSON.parse(readFile(win32.join(exeDir, INSTALL_INFO_FILE)).replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
  if (!isRecord(data) || data['schema'] !== SCHEMA || data['productId'] !== BRAND.appId) return null
  const { version, scope } = data
  if (typeof version !== 'string' || (scope !== 'user' && scope !== 'machine')) return null
  return { productId: BRAND.appId, version, scope, language: asLang(data['language']) }
}

/**
 * The installer's language, for the settings to take; null when they keep
 * their own. Only on the first run (the tour not yet seen) with no language
 * set: after that a null language is the user's choice of the system's.
 */
export function installLanguage(
  settings: Pick<Settings, 'language' | 'tourSeen'>,
  info: InstallInfo | null
): Lang | null {
  if (settings.language !== null || settings.tourSeen) return null
  return info?.language ?? null
}
