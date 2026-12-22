// Bundling rule: the `__dirname` paths below (rendererDir: ../renderer;
// secureWebPreferences: ../preload/index.js) are right only because this file
// is bundled into the app's main bundle, out/main/index.js. Moving it to
// another bundle or chunk would point them at the wrong folders.
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  screen,
  shell,
  type BrowserWindowConstructorOptions,
  type Rectangle,
  type WebContents,
  type WebFrameMain,
  type WebPreferences
} from 'electron'
import { WINDOW_ROLE_ARG, type WindowRole } from '../core/windowRole'

export interface HardenOptions {
  /**
   * Origin of the Vite dev server (e.g. "http://localhost:5173"). Only passed
   * for unpackaged dev runs, so that full reloads keep working. Never set in
   * a packaged build.
   */
  devOrigin?: string
  /**
   * Called when the contents ended up on a page that is not the app's own
   * (see below); the caller brings it back or gives it up.
   */
  onStray?(url: string): void
}

/** The folder of the app's own pages (index.html, print.html). */
function rendererDir(): string {
  return join(__dirname, '../renderer')
}

/** A URL without its query and fragment; null when it is not a URL. */
function documentUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    parsed.search = ''
    parsed.hash = ''
    return parsed.href
  } catch {
    return null
  }
}

/**
 * True when a contents whose own page is `home` has arrived on a page that
 * is not the app's. `home` is the page the contents was first loaded with,
 * as Chromium itself reported it; comparing with that, rather than with a
 * URL built from the install folder, holds for any folder name (one with
 * `%` or `#` in it, say). The app's own pages are that document (whatever
 * its query or fragment) and, in a dev run, anything on the dev server.
 * Chromium's own error page is left alone.
 */
export function isStrayUrl(url: string, home: string | undefined, devOrigin: string | undefined): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return true
  }
  if (parsed.protocol === 'chrome-error:') return false
  if (devOrigin !== undefined && parsed.origin === devOrigin) return false
  return home === undefined || documentUrl(url) !== home
}

/** A contents' own page: the first one it was loaded with. */
const homes = new WeakMap<WebContents, string>()

/** True when the contents is, right now, on a page that is not the app's own. */
export function isStrayPage(wc: WebContents): boolean {
  return isStrayUrl(wc.getURL(), homes.get(wc), undefined)
}

type Verdict = 'allow' | 'external' | 'block'

function classify(url: string, devOrigin: string | undefined): Verdict {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return 'block'
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'block'
  if (devOrigin !== undefined && parsed.origin === devOrigin) return 'allow'
  return 'external'
}

/**
 * Locks a WebContents to the document it was loaded with: every navigation
 * (main frame and subframes) and every new window is blocked. Main-frame
 * navigations and window.open calls that target an external http(s) URL are
 * handed to the default browser instead. The app's own dev-server origin is
 * the single exception: navigating to it is allowed and it is never sent to
 * the browser.
 *
 * A few navigations never ask (`will-navigate` is not emitted for them):
 * a page can still send itself to `about:blank`. Those cannot be stopped,
 * so they are caught once they happened: when the contents has arrived on a
 * page that is not its own (see isStrayUrl), `onStray` is called.
 */
export function hardenWebContents(wc: WebContents, options: HardenOptions = {}): void {
  const { devOrigin, onStray } = options
  wc.on('did-navigate', (_event, url) => {
    // The first page a contents arrives on is the one the app loaded into it
    // (nothing else can load anything before that). `about:` is never it.
    if (!homes.has(wc) && !url.startsWith('about:') && !url.startsWith('chrome-error:')) {
      const home = documentUrl(url)
      if (home !== null) homes.set(wc, home)
      return
    }
    if (isStrayUrl(url, homes.get(wc), devOrigin)) onStray?.(url)
  })
  wc.on('will-navigate', (event, url) => {
    const verdict = classify(url, devOrigin)
    if (verdict === 'allow') return
    event.preventDefault()
    if (verdict === 'external') void shell.openExternal(url)
  })
  wc.on('will-frame-navigate', (details) => {
    if (classify(details.url, devOrigin) !== 'allow') details.preventDefault()
  })
  wc.setWindowOpenHandler(({ url }) => {
    if (classify(url, devOrigin) === 'external') void shell.openExternal(url)
    return { action: 'deny' }
  })
}

/**
 * True when an IPC message comes from the app's own window: from its
 * `appContents`, from that page's main frame (not a subframe), and while it
 * is on the app's own page. Every request of `window.api` is answered only
 * then; the print window, a subframe or a foreign page get nothing.
 */
export function isAppSender(
  event: { sender: WebContents; senderFrame: WebFrameMain | null },
  appContents: WebContents | null | undefined
): boolean {
  if (!appContents || appContents.isDestroyed()) return false
  const { sender, senderFrame } = event
  return (
    sender === appContents && senderFrame !== null && senderFrame === sender.mainFrame && !isStrayPage(sender)
  )
}

/**
 * The web preferences of every window of the app (the main window and the
 * hidden print window): the page is isolated from the preload, sandboxed and
 * has no Node. `role` is passed on the renderer's command line, where the
 * preload reads it to expose only that window's API; unlike the page's
 * address, a page cannot change it.
 */
export function secureWebPreferences(role: WindowRole): WebPreferences {
  return {
    preload: join(__dirname, '../preload/index.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    additionalArguments: [`${WINDOW_ROLE_ARG}${role}`]
  }
}

/**
 * The Vite dev server's URL. Honoured only in unpackaged runs; a packaged
 * build always loads its own bundled files and never remote content.
 */
export function rendererDevUrl(): string | undefined {
  return app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
}

/** Loads one of the app's own pages (`index.html`, `print.html`) into a window. */
export function loadRendererPage(win: BrowserWindow, page: string): Promise<void> {
  const devUrl = rendererDevUrl()
  return devUrl ? win.loadURL(new URL(page, devUrl).href) : win.loadFile(join(rendererDir(), page))
}

/**
 * For end-to-end tests only: with E2E_OFFSCREEN=1 every window of the app is
 * kept off the user's screens. It stands far outside every monitor, has no
 * taskbar button and is shown without being activated, so a test run never
 * flashes a window or takes the focus. To Chromium the window is shown, so
 * pages draw and animate as usual. Full screen is played off screen as well
 * (see fakeFullScreen). A packaged build ignores the variable.
 */
export function isOffscreenForTests(): boolean {
  return !app.isPackaged && process.env['E2E_OFFSCREEN'] === '1'
}

/** Far outside any monitor. */
const OFFSCREEN_POSITION = -32000

/**
 * Creates every window of the app, with the secure web preferences of its
 * `role` (and off screen, full screen included, in end-to-end tests, see
 * isOffscreenForTests).
 */
export function createSecureWindow(
  role: WindowRole,
  options: Omit<BrowserWindowConstructorOptions, 'webPreferences'>
): BrowserWindow {
  const offscreen: BrowserWindowConstructorOptions = isOffscreenForTests()
    ? { x: OFFSCREEN_POSITION, y: OFFSCREEN_POSITION, skipTaskbar: true }
    : {}
  const win = new BrowserWindow({ ...options, ...offscreen, webPreferences: secureWebPreferences(role) })
  if (isOffscreenForTests()) fakeFullScreen(win)
  return win
}

/**
 * For end-to-end tests only (see isOffscreenForTests): real full screen would
 * put the window on a monitor, so the window's full screen is played instead.
 * Entering it gives the window the primary display's size, still off screen;
 * leaving it brings the old bounds back. The window emits
 * `enter-full-screen` / `leave-full-screen` as a real one does, so the app's
 * own wiring (IPC, events, renderer) runs unchanged.
 */
function fakeFullScreen(win: BrowserWindow): void {
  let fullScreen = false
  let saved: Rectangle | null = null
  win.isFullScreen = () => fullScreen
  win.setFullScreen = (flag: boolean) => {
    if (win.isDestroyed() || flag === fullScreen) return
    fullScreen = flag
    if (flag) {
      saved = win.getBounds()
      const { width, height } = screen.getPrimaryDisplay().size
      win.setBounds({ x: OFFSCREEN_POSITION, y: OFFSCREEN_POSITION, width, height })
    } else if (saved) {
      win.setBounds(saved)
      saved = null
    }
    setImmediate(() => {
      if (!win.isDestroyed()) win.emit(flag ? 'enter-full-screen' : 'leave-full-screen')
    })
  }
}

/** Shows a window; in off-screen tests without activating it. */
export function showWindow(win: BrowserWindow): void {
  if (isOffscreenForTests()) win.showInactive()
  else win.show()
}

/**
 * Brings a window back in front of the user: out of the taskbar if it was
 * minimized, shown and focused. In off-screen tests it is only restored and
 * shown, without being activated.
 */
export function bringToFront(win: BrowserWindow): void {
  if (isOffscreenForTests()) {
    win.showInactive()
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** Gives a window the focus; in off-screen tests nothing, as that would activate it. */
export function focusWindow(win: BrowserWindow): void {
  if (!isOffscreenForTests()) win.focus()
}
