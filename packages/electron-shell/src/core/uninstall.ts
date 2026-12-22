// "Uninstall this app" in an app's settings: what the page and the main
// process tell each other (main/uninstall.ts, ui's UninstallSection).

/**
 * How this copy came to the computer, and so who removes it: 'installer'
 * (our setup: its uninstaller lies beside the exe) or 'store' (the Microsoft
 * Store: only Windows can remove it).
 */
export type InstallKind = 'installer' | 'store'

/**
 * What became of the request to uninstall:
 * - 'closing': the app closes (it may still ask about unsaved changes);
 *   once it has, the uninstaller opens.
 * - 'busy': the app cannot close just now; nothing happens, now or later.
 * - 'missing': there is no uninstaller to open; the app stays open.
 */
export type UninstallAnswer = 'closing' | 'busy' | 'missing'
