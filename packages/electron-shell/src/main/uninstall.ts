// "Uninstall this app", for an app installed by our setup or by the Store.
//
// The app never removes anything itself. A copy of our setup quits as it
// always does (with its questions about unsaved changes) and, as the very
// last thing it does, starts the uninstaller that lies beside its exe, the
// same way Windows' list of installed apps does. That one has its own window
// and its own questions, looks whether the app is still running only once the
// user has confirmed there, and waits for one that is still ending; an install
// for everyone asks for administrator rights itself. A Store package only
// opens Windows' list.
//
// The page sends no path and no name: both are the main process's own.
import { spawn } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { win32 } from 'node:path'
import type { InstallKind, UninstallAnswer } from '../core/uninstall'

/**
 * Windows' list of installed apps. Not the page of this app alone
 * (ms-settings:appsfeatures-app?<package family name>): Windows says a page
 * opened even when it shows another one, so nothing could fall back.
 */
export const INSTALLED_APPS_URL = 'ms-settings:appsfeatures'

/** How the setup registers its uninstaller with Windows (installer/core/src/uninstall_entry.rs). Its window asks the rest. */
const UNINSTALL_ARGS = ['--uninstall']

/** Who can remove this copy; null when nobody installed it (development, an unpacked folder) and nothing is offered. */
export function installKind(copy: {
  packaged: boolean
  /** The Store (MSIX) package: process.windowsStore. */
  store: boolean
  /** Our setup's install.json of this product lies beside the exe. */
  installed: boolean
}): InstallKind | null {
  if (!copy.packaged) return null
  if (copy.store) return 'store'
  return copy.installed ? 'installer' : null
}

/** An .exe's plain file name: no folder, drive, stream, quote, wildcard or control character. */
function plainExeName(name: unknown): name is string {
  return typeof name === 'string' && /^[^\s.\\/:"*?<>|\u0000-\u001f\u007f-\u009f][^\\/:"*?<>|\u0000-\u001f\u007f-\u009f]*\.exe$/i.test(name)
}

/**
 * `name` in the folder of `exePath`. Null for a name that is not an .exe's
 * plain file name or is the exe's own, and for an exe path that is not absolute.
 */
export function uninstallerPath(exePath: string, name: unknown): string | null {
  if (!plainExeName(name) || !/^(?:[A-Za-z]:\\|\\\\)/.test(exePath)) return null
  if (win32.basename(exePath).toUpperCase() === name.toUpperCase()) return null
  return win32.join(win32.dirname(exePath), name)
}

/** The uninstaller beside `exePath`: a real file (no folder, no link); null when it is not there. */
export function findUninstaller(exePath: string, name: unknown): string | null {
  const path = uninstallerPath(exePath, name)
  if (path === null) return null
  try {
    return lstatSync(path).isFile() ? path : null
  } catch {
    return null
  }
}

/**
 * Starts the uninstaller on its own: it outlives the app, has no shell in
 * between, and does not work in the folder it is to remove. False when it did
 * not start; Windows says so at once. Never throws.
 */
export function startUninstaller(path: string, deps: { spawn?: typeof spawn } = {}): boolean {
  try {
    const child = (deps.spawn ?? spawn)(path, UNINSTALL_ARGS, {
      cwd: win32.parse(path).root,
      detached: true,
      shell: false,
      stdio: 'ignore',
      windowsHide: false
    })
    child.on('error', () => {
      // Told by the missing pid below.
    })
    if (child.pid === undefined) return false
    child.unref()
    return true
  } catch {
    return false
  }
}

export interface UninstallerDeps {
  kind: InstallKind | null
  /** The uninstaller (findUninstaller); null when it is not there. Asked at the press, and again before it is started. */
  find(): string | null
  /** startUninstaller. */
  start(path: string): boolean
  /** The app's normal quit (app.quit), with its questions. */
  quit(): void
  /** Opens INSTALLED_APPS_URL; rejects when it could not. */
  openInstalledApps(): Promise<void>
  /**
   * Every window is closed and the uninstaller did not start: a native dialog
   * says so. Resolves true when the user wants Windows' list instead.
   */
  tellNotStarted(): Promise<boolean>
  /** Ends the app at once (app.exit), after `tellNotStarted`. */
  exit(): void
}

export interface Uninstaller {
  readonly kind: InstallKind | null
  /** The user confirmed: quits the app; the uninstaller starts once it has. */
  request(): UninstallAnswer
  /**
   * The app stays open after all: the user cancelled a question, or a window
   * could not close. Calls the uninstall off, so no later quit starts it.
   * Call it wherever a close is held for good; without a request it does nothing.
   */
  stay(): void
  /** From the app's 'will-quit', after everything else the app does there. */
  onWillQuit(event: { readonly defaultPrevented: boolean; preventDefault(): void }): void
  /** Opens Windows' list of installed apps; false when it could not. The app stays open. */
  openInstalledApps(): Promise<boolean>
}

export function createUninstaller(deps: UninstallerDeps): Uninstaller {
  /** The user asked for it, and the quit it began has not been called off. */
  let wanted = false

  const openInstalledApps = (): Promise<boolean> =>
    deps.openInstalledApps().then(
      () => true,
      () => false
    )

  return {
    kind: deps.kind,
    request() {
      // Looked for first: a missing one must not cost the user the open app.
      if (deps.kind !== 'installer' || deps.find() === null) return 'missing'
      wanted = true
      deps.quit()
      return wanted ? 'closing' : 'busy'
    },
    stay() {
      wanted = false
    },
    onWillQuit(event) {
      // Held by another part of the app, which quits again when it is done.
      if (!wanted || event.defaultPrevented) return
      wanted = false
      const path = deps.find()
      if (path !== null && deps.start(path)) return
      event.preventDefault()
      void deps
        .tellNotStarted()
        .then((open) => (open ? openInstalledApps() : false))
        .catch(() => false)
        .then(() => deps.exit())
    },
    openInstalledApps
  }
}
