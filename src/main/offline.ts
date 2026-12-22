// Kadran PDF never goes online (README). Before the app is ready Chromium's
// own background traffic, every host name lookup but loopback, QUIC and proxy
// auto-detection (WPAD) are switched off (the shared applyOfflineSwitches,
// the only `disable-features` the app sets); once it is ready the built-in
// resolver and DNS-over-HTTPS are turned off (configureOfflineResolver), and
// every session refuses every web permission and has no spell checker
// language (audit A1, A11).
//
// Permissions: the app needs none. Full screen is set by main
// (BrowserWindow.setFullScreen over IPC, never the page's requestFullscreen)
// and a whole document's text reaches the clipboard through main
// (`clipboard:write-text`), so neither `fullscreen` nor
// `clipboard-sanitized-write` is asked of Chromium; Ctrl+C on a selection is
// an editing command, not a permission.
//
// The spell checker: for a language Windows has no spell checker for,
// Chromium downloads a dictionary from Google as the first window opens, even
// for a page without a text field. `spellcheck: false` on the window,
// setSpellCheckerEnabled(false) and a webRequest block do not stop that
// request; an empty language list does. The app's text fields turn spell
// checking off anyway.
//
// Proof: the net-log e2e (tests/e2e/network.spec.ts).
import type { App, Session } from 'electron'
import { applyOfflineSwitches, configureOfflineResolver } from '@kadran/electron-shell/main/blockNetwork'
import { denyAllPermissions } from '@kadran/electron-shell/main/permissions'

/** Gives the session no spell checker language, so Chromium fetches no dictionary. Call before the first window. */
export function stopDictionaryDownloads(ses: Pick<Session, 'setSpellCheckerLanguages'>): void {
  ses.setSpellCheckerLanguages([])
}

type SealableSession = Pick<
  Session,
  'setSpellCheckerLanguages' | 'setPermissionRequestHandler' | 'setPermissionCheckHandler' | 'setDevicePermissionHandler'
>

/** One session: every permission refused, no spell checker language. */
export function sealSession(ses: SealableSession): void {
  denyAllPermissions(ses)
  stopDictionaryDownloads(ses)
}

/** Call at the top of main, before the app is ready: the offline switches, and every later session sealed. */
export function prepareOffline(app: Pick<App, 'commandLine' | 'on'>): void {
  applyOfflineSwitches(app.commandLine)
  app.on('session-created', (ses) => sealSession(ses))
}

/** Call once the app is ready, before the first window: the resolver, and the default session sealed. */
export function goOffline(app: Pick<App, 'configureHostResolver'>, defaultSession: SealableSession): void {
  configureOfflineResolver(app)
  sealSession(defaultSession)
}
