// "Uninstall this app" (Settings, General) for Kadran PDF: the shared logic
// (electron-shell's main/uninstall.ts) with this program's uninstaller,
// quit, texts and requests. index.ts ties it to the close guard and to
// 'will-quit'.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import TEXTS from 'virtual:main-texts'
import {
  createUninstaller,
  findUninstaller,
  INSTALLED_APPS_URL,
  installKind,
  startUninstaller,
  type Uninstaller
} from '@kadran/electron-shell/main/uninstall'
import { BRAND } from '../shared/brand'
import { IPC, type InstallKind, type UninstallAnswer } from '../shared/ipc'
import { resolveLanguage } from '../shared/lang'
import type { InstallInfo } from './installInfo'
import { getSettings } from './settings'

export type { Uninstaller }

/** In a test profile: what would have been started, instead of starting it. */
export const TEST_START_FILE = 'e2e-uninstaller.json'

/**
 * `info`: install.json beside the exe (null: not our setup's copy). It says
 * only that our setup made this copy. The uninstaller's name is BRAND's,
 * which the installer's product config must agree with (productConfig.test):
 * whatever an edited install.json names is never started.
 *
 * For end-to-end tests only, with `testUserData` (never in a packaged
 * build): E2E_INSTALL_KIND ('installer' or 'store') stands in for how the
 * copy was installed, the uninstaller is looked for in the profile's folder
 * `install`, and nothing is started or opened: the start is written to
 * TEST_START_FILE, an address to `globalThis.__e2eExternal`.
 */
export function createAppUninstaller(info: InstallInfo | null, testUserData?: string): Uninstaller {
  if (testUserData !== undefined && !app.isPackaged) return testUninstaller(testUserData)
  return createUninstaller({
    kind: installKind({ packaged: app.isPackaged, store: process.windowsStore === true, installed: info !== null }),
    find: () => findUninstaller(process.execPath, BRAND.uninstallerName),
    start: (path) => startUninstaller(path),
    quit: () => app.quit(),
    openInstalledApps: () => shell.openExternal(INSTALLED_APPS_URL),
    tellNotStarted,
    exit: () => app.exit(0)
  })
}

/** Said natively: the app's windows are closed by now. Closing it is the default and what Esc gives. */
async function tellNotStarted(): Promise<boolean> {
  const text = TEXTS[resolveLanguage(getSettings().language, app.getPreferredSystemLanguages())].uninstall.notStarted
  const named = (value: string): string => value.replaceAll('{{product}}', BRAND.productName)
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    title: BRAND.productName,
    message: named(text.message),
    detail: named(text.detail),
    buttons: [named(text.openApps), named(text.close)],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  })
  return response === 0
}

function testUninstaller(userData: string): Uninstaller {
  const kind = process.env['E2E_INSTALL_KIND']
  return createUninstaller({
    kind: kind === 'installer' || kind === 'store' ? kind : null,
    find: () => findUninstaller(join(userData, 'install', 'pdf-viewer.exe'), BRAND.uninstallerName),
    start: (path) => {
      writeFileSync(join(userData, TEST_START_FILE), JSON.stringify({ path, windows: BrowserWindow.getAllWindows().length }))
      return true
    },
    quit: () => app.quit(),
    openInstalledApps: async () => {
      ;((globalThis as { __e2eExternal?: string[] }).__e2eExternal ??= []).push(INSTALLED_APPS_URL)
    },
    tellNotStarted: async () => false,
    exit: () => app.exit(0)
  })
}

/**
 * The page's requests, answered for the app's own window only. None takes an
 * argument: whatever a page passes is ignored.
 */
export function registerUninstall(isAppSender: (event: IpcMainInvokeEvent) => boolean, uninstaller: Uninstaller): void {
  const handle = (channel: string, fn: () => unknown): void => {
    ipcMain.handle(channel, (event) => {
      if (!isAppSender(event)) throw new Error(`${channel} is only answered for the app's window.`)
      return fn()
    })
  }
  handle(IPC.getInstallKind, (): InstallKind | null => uninstaller.kind)
  handle(IPC.uninstallApp, (): UninstallAnswer => uninstaller.request())
  handle(IPC.openInstalledApps, (): Promise<boolean> => uninstaller.openInstalledApps())
}
