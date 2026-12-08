// Making Kadran PDF the PDF program. Windows 10 and 11 let no program make
// itself the default: the user chooses it in Settings, "Default apps". For
// Kadran PDF to be offered there, it is registered for this user (HKCU only,
// no admin rights): a ProgID that opens a PDF, the exe's Applications key,
// the .pdf OpenWithProgids value, Capabilities and RegisteredApplications.
// HKLM and UserChoice are never touched. Each write is Windows' own reg.exe,
// so pressing the button again writes the same values again.
//
// The installer (Plan 6) must remove these five when the program is uninstalled:
//   HKCU\Software\Classes\Kadran.PDF.Document (the key, with Application,
//     DefaultIcon and shell\open)
//   HKCU\Software\Classes\Applications\pdf-viewer.exe (the key: the exe's
//     file name, with FriendlyAppName, DefaultIcon and SupportedTypes)
//   HKCU\Software\Classes\.pdf\OpenWithProgids, value Kadran.PDF.Document
//   HKCU\Software\Kadran\PDF (the key, with Capabilities: ApplicationName,
//     ApplicationDescription, ApplicationIcon and FileAssociations)
//   HKCU\Software\RegisteredApplications, value BRAND.productName
import { spawn } from 'node:child_process'
import { win32 } from 'node:path'
import { BRAND } from '../shared/brand'
import { childEnv, windowsFolder } from './convert/runner'

/** The ProgID that opens a PDF in Kadran PDF. */
export const PROG_ID = 'Kadran.PDF.Document'

/** The page of Windows Settings where the default PDF program is chosen. */
export const DEFAULT_APPS_URL = 'ms-settings:defaultapps'

/** Where the app's Capabilities are, under HKCU. */
const CAPABILITIES = 'Software\\Kadran\\PDF\\Capabilities'
const CLASSES = 'HKCU\\Software\\Classes'
/** What Windows shows for the app in Default apps; the installer's product config says the same. */
export const APP_DESCRIPTION = 'View, edit and print PDF documents.'

/** The longest one reg.exe may take. */
const REG_TIMEOUT_MS = 10_000

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** Default apps' page of the registered app `appName`; Windows shows its file types there. */
export function defaultAppsPageUrl(appName: string = BRAND.productName): string {
  return `${DEFAULT_APPS_URL}?registeredAppUser=${encodeURIComponent(appName)}`
}

/** A path that can stand in quotes on a command line: absolute, with no quote and no control character. */
function quotable(path: string): boolean {
  return win32.isAbsolute(path) && /^(?:[A-Za-z]:\\|\\\\)/.test(path) && !path.includes('"') && !CONTROL.test(path)
}

/** A file name that can name a registry key: not empty, no separator, stream, quote or control character. */
function plainFileName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !/[\\/:"*?<>|]/.test(name) && !CONTROL.test(name)
}

/** reg.exe's arguments that write string `data` to value `name` of `key` (null: its default value), replacing it. */
function addString(key: string, name: string | null, data: string): string[] {
  return ['add', key, ...(name === null ? ['/ve'] : ['/v', name]), '/t', 'REG_SZ', '/d', data, '/f']
}

/**
 * The reg.exe argument lists that register `exePath` as a PDF program for
 * this user, with `iconPath` as the documents' icon, in the order they are
 * written. Null for a path that is not absolute or that holds a quote or a
 * control character (it could not be quoted in the open command), and for
 * an exe path whose file name could not name a key.
 */
export function registrationArgs(exePath: string, iconPath: string): string[][] | null {
  if (!quotable(exePath) || !quotable(iconPath)) return null
  // What follows the last backslash, as it is: a slash or a stream in it is refused below.
  const exeName = exePath.slice(exePath.lastIndexOf('\\') + 1)
  if (!plainFileName(exeName)) return null
  const progId = `${CLASSES}\\${PROG_ID}`
  const icon = `"${iconPath}",0`
  // Windows may have cached the exe's old name ("Electron") for this path:
  // the names below are what the pickers show instead.
  const application = `${CLASSES}\\Applications\\${exeName}`
  return [
    addString(progId, null, 'PDF'),
    addString(`${progId}\\DefaultIcon`, null, icon),
    addString(`${progId}\\Application`, 'ApplicationName', BRAND.productName),
    addString(`${progId}\\Application`, 'ApplicationIcon', icon),
    addString(`${progId}\\Application`, 'ApplicationDescription', APP_DESCRIPTION),
    addString(`${progId}\\shell\\open`, 'FriendlyAppName', BRAND.productName),
    // Explorer puts the file's path in place of %1; the quotes keep a path with spaces whole.
    addString(`${progId}\\shell\\open\\command`, null, `"${exePath}" "%1"`),
    addString(application, 'FriendlyAppName', BRAND.productName),
    addString(`${application}\\DefaultIcon`, null, icon),
    addString(`${application}\\SupportedTypes`, '.pdf', ''),
    addString(`${CLASSES}\\.pdf\\OpenWithProgids`, PROG_ID, ''),
    addString(`HKCU\\${CAPABILITIES}`, 'ApplicationName', BRAND.productName),
    addString(`HKCU\\${CAPABILITIES}`, 'ApplicationDescription', APP_DESCRIPTION),
    addString(`HKCU\\${CAPABILITIES}`, 'ApplicationIcon', icon),
    addString(`HKCU\\${CAPABILITIES}\\FileAssociations`, '.pdf', PROG_ID),
    addString('HKCU\\Software\\RegisteredApplications', BRAND.productName, CAPABILITIES)
  ]
}

/** Runs reg.exe once: true when it ended with 0 in time. Never rejects. */
function runReg(reg: string, args: string[], start: typeof spawn, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>
    try {
      child = start(reg, args, { shell: false, windowsHide: true, stdio: 'ignore', env: childEnv(process.env, {}) })
    } catch {
      resolve(false)
      return
    }
    const timer = setTimeout(() => {
      child.kill()
      resolve(false)
    }, timeoutMs)
    child.on('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
    child.on('close', (code: number | null) => {
      clearTimeout(timer)
      resolve(code === 0)
    })
  })
}

/**
 * Registers `exePath` with Windows as a PDF program for this user, through
 * `<systemRoot>\System32\reg.exe` (never found through PATH), hidden and
 * without a shell, one key after another. False at the first one that
 * could not be written, and for a path registrationArgs refuses. Never
 * rejects. Only a packaged app calls it (see openDefaultApps).
 */
export async function registerWithWindows(
  exePath: string,
  iconPath: string,
  deps: { spawn?: typeof spawn; systemRoot?: string; timeoutMs?: number } = {}
): Promise<boolean> {
  const all = registrationArgs(exePath, iconPath)
  if (!all) return false
  const reg = win32.join(windowsFolder(deps.systemRoot ?? process.env['SystemRoot']), 'System32', 'reg.exe')
  for (const args of all) {
    if (!(await runReg(reg, args, deps.spawn ?? spawn, deps.timeoutMs ?? REG_TIMEOUT_MS))) return false
  }
  return true
}

export interface OpenDefaultAppsDeps {
  /** Only a packaged app registers: a development electron.exe never does. */
  packaged: boolean
  /**
   * The Store (MSIX) package: its manifest declares .pdf, it never registers
   * (HKCU writes from inside it are virtualized) and it is not in
   * RegisteredApplications, so only the plain Default apps page fits.
   */
  store: boolean
  register(): Promise<boolean>
  openExternal(url: string): Promise<void>
}

/**
 * Registers the app (when packaged), then opens its own page in Default
 * apps, or the plain page when that one cannot be opened. When the
 * registration failed only the plain page is opened: a press before, or
 * the installer, may have registered the app already. The Store package
 * opens only the plain page. False only when no page opened.
 */
export async function openDefaultApps(deps: OpenDefaultAppsDeps): Promise<boolean> {
  const registered = !deps.store && (!deps.packaged || (await deps.register()))
  for (const url of registered ? [defaultAppsPageUrl(), DEFAULT_APPS_URL] : [DEFAULT_APPS_URL]) {
    try {
      await deps.openExternal(url)
      return true
    } catch {
      // The next page, if there is one.
    }
  }
  return false
}
