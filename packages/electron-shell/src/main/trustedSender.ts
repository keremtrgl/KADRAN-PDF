// Bundling rule (as in security.ts): the `__dirname` below is right only
// because this file is bundled into the app's main bundle, out/main/index.js,
// so the app's page is out/renderer/index.html.
import { isAbsolute, join, normalize, posix, relative, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, type BrowserWindow, type WebContents, type WebFrameMain } from 'electron'
import { isStrayUrl } from './security'

export interface TrustedSenderOptions {
  /** The app's window; its contents is the only trusted sender. */
  window: () => BrowserWindow | null | undefined
  /**
   * Origin of the Vite dev server (e.g. "http://localhost:5173", the origin of
   * `rendererDevUrl()`). Honoured only in unpackaged runs, as in security.ts.
   */
  devOrigin?: string
  /**
   * The renderer page the sender must be on, relative to out/renderer (e.g.
   * 'print.html' for a print window). Default 'index.html'. On the dev server
   * the URL's path must be this page too. It must stay inside out/renderer:
   * a page that is absolute or has `..`, `\`, `:` or a drive letter is never
   * trusted (see trustedSenderOptions, which throws on one).
   */
  page?: string
}

const DEFAULT_PAGE = 'index.html'

/**
 * True when `page` names a file inside `rendererDir`: a relative path with
 * forward slashes only, no `..` or empty segment, no drive letter or `:`
 * (nor an NTFS stream), and one that resolves inside the folder.
 */
function isRendererPage(page: unknown, rendererDir: string): page is string {
  if (typeof page !== 'string' || page === '') return false
  if (page.includes('\\') || page.includes(':') || page.includes('\0')) return false
  if (isAbsolute(page) || posix.isAbsolute(page) || win32.isAbsolute(page)) return false
  if (page.split('/').some((segment) => segment === '..' || segment === '')) return false
  const inside = relative(rendererDir, resolve(rendererDir, page))
  return inside !== '' && !inside.startsWith('..') && !isAbsolute(inside)
}

/**
 * Checks a call site's options once, where they are made: throws when `page`
 * is not a page inside out/renderer, so a bad call site fails loudly. The
 * check at each message fails closed on its own (an invalid page is never
 * trusted); this only makes the mistake visible.
 */
export function trustedSenderOptions(opts: TrustedSenderOptions): TrustedSenderOptions {
  if (opts.page !== undefined && !isRendererPage(opts.page, join(__dirname, '../renderer'))) {
    throw new Error(`isTrustedIpcSender: page must be a file inside out/renderer: ${JSON.stringify(opts.page)}`)
  }
  return opts
}

type IpcEvent = { sender: WebContents; senderFrame: WebFrameMain | null }

/** The origin of `devOrigin`, or undefined when it is missing or not a URL. */
function originOf(devOrigin: string | undefined): string | undefined {
  if (devOrigin === undefined) return undefined
  try {
    const origin = new URL(devOrigin).origin
    return origin === 'null' ? undefined : origin
  } catch {
    return undefined
  }
}

/** A path made comparable: normalized, and case-folded on Windows. */
function comparablePath(path: string): string {
  const normalized = normalize(path)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

/**
 * The local path a `file:` URL names, or null when it is not a local file
 * URL (another scheme, or a host other than none or `localhost`, such as a
 * UNC share). The query and hash are dropped. A `%` that does not start an
 * escape is taken literally, as Chromium's file loader does: `loadFile`
 * leaves `%` unescaped in the URL, so a folder named `a%b` arrives as `a%b`.
 */
function localPathOf(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'file:') return null
  if (parsed.hostname !== '' && parsed.hostname !== 'localhost') return null
  parsed.hostname = ''
  parsed.search = ''
  parsed.hash = ''
  parsed.pathname = parsed.pathname.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')
  try {
    return fileURLToPath(parsed)
  } catch {
    return null
  }
}

/**
 * True when a dev-server URL's path (decoded) ends in `/<page>`, as
 * loadRendererPage resolves the page against the dev URL; for the default
 * page a path ending in `/` (the server's index) counts too.
 *
 * An end match, not an exact one, because the dev URL may carry a base path
 * (`new URL(page, devUrl)` keeps it). It cannot widen trust: the origin is
 * already the app's own dev server, in unpackaged runs only, and the `/`
 * before the page keeps `x-print.html` from passing for `print.html`.
 */
function isDevPagePath(url: string, page: string): boolean {
  let pathname: string
  try {
    pathname = decodeURIComponent(new URL(url).pathname)
  } catch {
    return false
  }
  const wanted = `/${page}`
  return pathname.endsWith(wanted) || (page === DEFAULT_PAGE && pathname.endsWith('/'))
}

/**
 * True when `url` is the app's page: the file `pagePath` (compared as a
 * path, so however the URL spells it, with any query or hash), or, when
 * `devOrigin` is given, the page `page` on that origin (isStrayUrl's rule
 * for the origin).
 */
function isAppPageUrl(url: string, pagePath: string, page: string, devOrigin: string | undefined): boolean {
  const path = localPathOf(url)
  if (path !== null) return comparablePath(path) === comparablePath(pagePath)
  // Only the dev origin is left. isStrayUrl with no home trusts nothing else
  // but Chromium's error page, which is not the app's.
  if (devOrigin === undefined || url.startsWith('chrome-error:')) return false
  return !isStrayUrl(url, undefined, devOrigin) && isDevPagePath(url, page)
}

/**
 * isTrustedIpcSender for a main bundle in `mainDir` (the app's pages are in
 * `../renderer` from it). Exported for tests only; apps call
 * isTrustedIpcSender.
 */
export function isTrustedIpcSenderFor(mainDir: string): (event: IpcEvent, opts: TrustedSenderOptions) => boolean {
  const rendererDir = join(mainDir, '../renderer')
  return (event, opts) => {
    try {
      const win = opts.window()
      if (!win || win.isDestroyed()) return false
      const { sender, senderFrame } = event
      if (sender !== win.webContents || sender.isDestroyed()) return false
      if (!senderFrame || senderFrame.detached || senderFrame !== sender.mainFrame) return false
      const devOrigin = app.isPackaged ? undefined : originOf(opts.devOrigin)
      const page = opts.page ?? DEFAULT_PAGE
      if (!isRendererPage(page, rendererDir)) return false
      return isAppPageUrl(senderFrame.url, join(rendererDir, page), page, devOrigin)
    } catch {
      // A disposed frame throws on access: not a sender to trust.
      return false
    }
  }
}

/**
 * True when an IPC message may be trusted, for an app that does not use
 * hardenWebContents (and so has no record of its contents' first page, which
 * isAppSender relies on). The message must come from the given window's
 * contents (not destroyed), from its live main frame (not a subframe, not
 * detached), while that frame is on the app's page: the file
 * out/renderer/index.html (or `opts.page` in out/renderer), or that page on
 * the dev server in an unpackaged run. Every
 * `ipcMain.handle` / `ipcMain.on` handler checks it before doing anything.
 */
export function isTrustedIpcSender(event: IpcEvent, opts: TrustedSenderOptions): boolean {
  return isTrustedIpcSenderFor(__dirname)(event, opts)
}
