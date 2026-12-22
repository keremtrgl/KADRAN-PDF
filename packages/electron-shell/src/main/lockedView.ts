// Opt-in helpers for a locked view of untrusted HTML: a document that is
// someone else's program, shown in its own `WebContentsView` with no Node, no
// preload, no network and no way out. For an app that shows untrusted HTML
// (e-Belge's invoices). PDF never calls this.
//
// The guards are tied to the view in code: `serveFromMemory` and
// `lockedViewPreferences` throw unless `secureLockedSession` has secured the
// session (blockNetwork, denyAllPermissions, the session's device pickers
// cancelled, deadProxy settled), and never take `session.defaultSession`;
// `lockedViewPreferences` also checks that the partition is that session.
// `lockViewContents` locks the contents (navigation, windows, lockWebRtc,
// the Bluetooth picker).
// Each guard needs an e2e only it can fail: e-Belge's
// `apps/ebelge/test/e2e/docview.spec.ts` is the worked example. The order is
// in packages/README.md, "Add an app" step 11. Make one view per document
// and destroy it after.
//
// Nothing here can be loosened by its caller: the scheme and partition names
// are the caller's, but the CSP is one of two fixed strings (the default
// allows no script), the preferences are fixed but for the development-only
// `allowDevTools`, and the size cap only goes down.
//
// Every URL this module hands a callback (`onRequest`, `onBlocked`,
// `onRefused`) is chosen by the document, that is by an attacker: truncate
// and escape it (`safeUrlForLog`) and never log it in full. The module itself
// logs no URL.
import type { CustomScheme, Session, WebContents, WebPreferences } from 'electron'
import { blockNetwork, deadProxy, lockWebRtc } from './blockNetwork'
import { denyAllPermissions } from './permissions'

const SHARED_DIRECTIVES =
  "style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; worker-src 'none'"

/**
 * A document may run its own inline scripts and nothing else: spec §9.4,
 * tightened by Plan 4 (object-src and worker-src written out, and a sandbox).
 *
 * The `sandbox` directive puts the document, and every child frame
 * (about:blank and srcdoc included), in a sandbox whose only grant is
 * `allow-scripts`. Without `allow-modals` Chromium ignores `print()`,
 * `alert()`, `confirm()`, `prompt()` and `beforeunload` prompts; there is no
 * `allow-same-origin`, `allow-popups`, `allow-forms`, `allow-top-navigation`
 * or `allow-downloads`. The origin is opaque, so `localStorage`,
 * `sessionStorage` and `document.cookie` throw, while canvas, `data:` and
 * `blob:` URLs still work. A `<meta>` CSP cannot set `sandbox`: it is sent as
 * a response header (serveFromMemory does).
 */
export const FAITHFUL_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; " + SHARED_DIRECTIVES + '; sandbox allow-scripts'

/** No script at all, and a sandbox with no grant: the default. */
export const STRICT_CSP = "default-src 'none'; script-src 'none'; " + SHARED_DIRECTIVES + '; sandbox'

/** The CSP of a refused request. */
const DENY_ALL_CSP = "default-src 'none'; sandbox"

/** The largest document the view takes: 20 MiB of UTF-8. */
export const LOCKED_VIEW_MAX_HTML_BYTES = 20 * 1024 * 1024

export type LockedScripts = 'inline' | 'none'

/** The view's CSP: `'none'` (the default) runs no script; `'inline'` is the ceiling. */
export function lockedViewCsp(scripts: LockedScripts = 'none'): string {
  if (scripts === 'none') return STRICT_CSP
  if (scripts === 'inline') return FAITHFUL_CSP
  throw new Error(`lockedViewCsp: unknown scripts value ${String(scripts)}`)
}

const RESERVED_SCHEMES = new Set([
  'http', 'https', 'ws', 'wss', 'file', 'data', 'blob', 'about', 'javascript',
  'chrome', 'chrome-extension', 'devtools', 'filesystem', 'ftp', 'mailto'
])

/**
 * The document scheme's privileges: standard only (it has a host and relative
 * URLs resolve). Never `secure`: a secure context would hand the document's
 * inline script WebHID, WebUSB, Web Serial, Web Bluetooth, WebAuthn, the
 * async clipboard and getUserMedia (denyAllPermissions refuses them, but the
 * APIs would exist). The origin stays opaque under the CSP `sandbox` either
 * way. No fetch API, CORS, CSP bypass, streaming or service workers. Register
 * it with `protocol.registerSchemesAsPrivileged` before ready.
 */
export function docSchemePrivileges(scheme: string): CustomScheme {
  if (!/^[a-z][a-z0-9+.-]*$/.test(scheme) || RESERVED_SCHEMES.has(scheme)) {
    throw new Error(`docSchemePrivileges: not a private scheme name: ${JSON.stringify(scheme)}`)
  }
  return { scheme, privileges: { standard: true } }
}

/** Sessions secureLockedSession has secured, once their dead proxy settled. */
const securedSessions = new WeakSet<object>()
/** Each session's securing, so a second call adds nothing. */
const securing = new WeakMap<object, Promise<void>>()

export type LockedSession = Pick<
  Session,
  | 'webRequest'
  | 'setPermissionRequestHandler'
  | 'setPermissionCheckHandler'
  | 'setDevicePermissionHandler'
  | 'on'
  | 'setProxy'
>

/** `session.defaultSession`, passed in so this module needs no Electron at run time. */
export type DefaultSessionDep = { defaultSession: object }

/** `session.fromPartition`, passed in for the same reason. */
export type FromPartitionDep = { fromPartition: (partition: string) => object }

/** Cancels a device picker unless another listener already answered it. */
function cancelPicker(event: { preventDefault(): void; defaultPrevented: boolean }, callback: (id: string) => void): void {
  if (event.defaultPrevented) return
  event.preventDefault()
  callback('')
}

/**
 * Secures the view's own session: blockNetwork (its only `onBeforeRequest`
 * listener; `devOrigin` and `onBlocked` are blockNetwork's), every permission
 * and device refused, the `select-hid-device`, `select-serial-port` and
 * `select-usb-device` pickers cancelled (Electron's default picks the first
 * device), and the dead proxy, awaited. Only then is the session marked, and
 * `serveFromMemory` and `lockedViewPreferences` take it. Rejects for
 * `defaultSession`. A second call returns the first promise.
 *
 * WebRTC and `select-bluetooth-device` are WebContents matters, not the
 * session's: `lockViewContents` does both, alongside the app's
 * `web-contents-created` cancellation (packages/README.md step 9).
 */
export function secureLockedSession(
  ses: LockedSession,
  options: DefaultSessionDep & { devOrigin?: string; onBlocked?: (url: string) => void }
): Promise<void> {
  if (ses === options.defaultSession) {
    return Promise.reject(new Error('secureLockedSession: never the defaultSession'))
  }
  const known = securing.get(ses)
  if (known) return known
  blockNetwork(ses, { devOrigin: options.devOrigin, onBlocked: options.onBlocked })
  denyAllPermissions(ses)
  ses.on('select-hid-device', (event, _details, callback) => cancelPicker(event, callback))
  ses.on('select-serial-port', (event, _ports, _contents, callback) => cancelPicker(event, callback))
  ses.on('select-usb-device', (event, _details, callback) => cancelPicker(event, callback))
  const done = deadProxy(ses).then(() => {
    securedSessions.add(ses)
  })
  securing.set(ses, done)
  done.catch(() => securing.delete(ses))
  return done
}

/** Throws unless `ses` is secured and is not the default session. */
function assertLockedSession(ses: object, options: DefaultSessionDep, who: string): void {
  if (ses === options.defaultSession) throw new Error(`${who}: never the defaultSession`)
  if (!securedSessions.has(ses)) {
    throw new Error(`${who}: secure the session with secureLockedSession (and await it) first`)
  }
}

/**
 * The view's web preferences, on its own in-memory partition, with no
 * preload. `ses` must be secured by `secureLockedSession`, and
 * `fromPartition(partition)` must be `ses` itself (else a caller could secure
 * one session and name another); it throws otherwise, and for the default
 * session.
 * JavaScript is on only for `scripts: 'inline'`. `allowDevTools` is a
 * development aid only (never set it in a shipped build): it lets DevTools
 * open and changes nothing the document can do.
 */
export function lockedViewPreferences(
  ses: object,
  partition: string,
  options: DefaultSessionDep & FromPartitionDep & { scripts?: LockedScripts; allowDevTools?: boolean }
): WebPreferences {
  const scripts = options.scripts ?? 'none'
  if (partition === '' || partition.startsWith('persist:')) {
    throw new Error(`lockedViewPreferences: the partition must be in memory: ${JSON.stringify(partition)}`)
  }
  lockedViewCsp(scripts) // throws on an unknown value
  assertLockedSession(ses, options, 'lockedViewPreferences')
  if (options.fromPartition(partition) !== ses) {
    throw new Error('lockedViewPreferences: fromPartition(partition) is not the secured session')
  }
  return {
    partition,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    nodeIntegrationInSubFrames: false,
    nodeIntegrationInWorker: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    spellcheck: false,
    disableDialogs: true,
    navigateOnDragDrop: false,
    enableWebSQL: false,
    webgl: false,
    devTools: options.allowDevTools === true,
    javascript: scripts === 'inline',
    autoplayPolicy: 'document-user-activation-required'
  }
}

/** The headers every answer on the document scheme carries. */
export function LOCKED_VIEW_HEADERS(csp: string): Record<string, string> {
  return {
    'Content-Security-Policy': csp,
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  }
}

export type LockedDocument = { ok: true; html: string; csp: string }
export type LockedDocumentRefusal = { ok: false; reason: 'output_too_large' }

/**
 * A document ready to serve: its html and its CSP. Over the cap (20 MiB, or a
 * lower `maxBytes`) it is refused with a typed answer the caller can fall
 * back on.
 */
export function lockedDocument(
  html: string,
  scripts: LockedScripts = 'none',
  options: { maxBytes?: number } = {}
): LockedDocument | LockedDocumentRefusal {
  const csp = lockedViewCsp(scripts)
  if (Buffer.byteLength(html, 'utf8') > capOf(options.maxBytes)) {
    return { ok: false, reason: 'output_too_large' }
  }
  return { ok: true, html, csp }
}

function capOf(maxBytes: number | undefined): number {
  return typeof maxBytes === 'number' && maxBytes >= 0
    ? Math.min(maxBytes, LOCKED_VIEW_MAX_HTML_BYTES)
    : LOCKED_VIEW_MAX_HTML_BYTES
}

function refused(): Response {
  return new Response('', { status: 404, headers: LOCKED_VIEW_HEADERS(DENY_ALL_CSP) })
}

/** `<scheme>://<host>/<plain segments>?<plain query>`, nothing else. */
function isPlainDocUrl(url: string, scheme: string): boolean {
  const plain = new RegExp(
    '^' + scheme.replace(/[.+]/g, '\\$&') +
      '://[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*/?(?:\\?[A-Za-z0-9=&._~-]*)?$'
  )
  return plain.test(url) && !/\/\.\.?(?:[/?]|$)/.test(url)
}

export type MemoryDocumentServer = {
  /**
   * Serve `doc` at exactly `url`, and nothing else. False, with nothing
   * served, for a URL that is not plain and canonical on the scheme, a CSP
   * other than the two locked ones, or a document over the cap.
   */
  serve(url: string, doc: { html: string; csp: string }): boolean
  /** Serve nothing. */
  clear(): void
}

/**
 * Serves the scheme on the view's session from memory: one document at one
 * exact URL, its CSP always sent as a response header. Every other request
 * (another URL, query, fragment, host, an encoded slash, a method other than
 * GET) is a 404 with an empty body. Throws, serving nothing, unless
 * `secureLockedSession` has secured `ses`, and for the default session.
 * `onRequest` hears every URL: the document's choice, so see `safeUrlForLog`.
 */
export function serveFromMemory(
  ses: Pick<Session, 'protocol'>,
  scheme: string,
  options: DefaultSessionDep & { onRequest?: (url: string) => void; maxBytes?: number }
): MemoryDocumentServer {
  assertLockedSession(ses, options, 'serveFromMemory')
  const { onRequest } = options
  const cap = capOf(options.maxBytes)
  let current: { url: string; html: string; csp: string } | null = null
  ses.protocol.handle(scheme, (request) => {
    onRequest?.(request.url)
    const doc = current
    if (doc === null || request.method !== 'GET' || request.url !== doc.url) return refused()
    return new Response(doc.html, { status: 200, headers: LOCKED_VIEW_HEADERS(doc.csp) })
  })
  return {
    serve(url, doc) {
      current = null
      if (!isPlainDocUrl(url, scheme)) return false
      if (doc.csp !== STRICT_CSP && doc.csp !== FAITHFUL_CSP) return false
      if (Buffer.byteLength(doc.html, 'utf8') > cap) return false
      current = { url, html: doc.html, csp: doc.csp }
      return true
    },
    clear() {
      current = null
    }
  }
}

/** Every download the session starts is prevented and cancelled. */
export function refuseDownloads(ses: Pick<Session, 'on'>, onRefused?: () => void): void {
  ses.on('will-download', (event, item) => {
    event.preventDefault()
    item.cancel()
    onRefused?.()
  })
}

/** A `beforeunload` prompt is ignored: the unload goes ahead. */
export function ignoreUnloadPrompts(wc: Pick<WebContents, 'on'>): void {
  wc.on('will-prevent-unload', (event) => {
    event.preventDefault()
  })
}

/**
 * The view's own lock: every navigation and redirect the document starts is
 * prevented, every new window denied, and WebRTC kept on proxied traffic
 * (lockWebRtc). It adds to the app's navigation lock, never replaces it. The
 * app's own `loadURL` raises no `will-navigate`; its document is served
 * directly, so a redirect is never the app's. `onRefused` hears each refusal
 * once (a main-frame navigation raises both `will-frame-navigate` and
 * `will-navigate`; it is counted on the first), with the document's URL: see
 * `safeUrlForLog`. The `select-bluetooth-device` picker is cancelled here too,
 * as defence in depth beside the app's `web-contents-created` cancellation
 * (step 9); whichever runs second sees the event already prevented and leaves
 * it alone, so the callback is answered once.
 */
export function lockViewContents(
  wc: Pick<WebContents, 'on' | 'setWindowOpenHandler' | 'setWebRTCIPHandlingPolicy'>,
  onRefused?: (url: string) => void
): void {
  lockWebRtc(wc)
  wc.on('select-bluetooth-device', (event, _devices, callback) => cancelPicker(event, callback))
  wc.on('will-frame-navigate', (event) => {
    event.preventDefault()
    onRefused?.(event.url)
  })
  wc.on('will-navigate', (event) => {
    event.preventDefault()
    // will-frame-navigate has counted it (main frame included).
  })
  wc.on('will-redirect', (event) => {
    event.preventDefault()
    onRefused?.(event.url)
  })
  wc.setWindowOpenHandler((details) => {
    onRefused?.(details.url)
    return { action: 'deny' }
  })
}

/**
 * A runaway script: when the contents stays `unresponsive` for `ms`,
 * `onHung` is called once (the caller destroys the view). `responsive`
 * stands the timer down; the next hang arms it anew. Cleans up on
 * `destroyed`.
 */
export function watchUnresponsive(
  wc: Pick<WebContents, 'on' | 'once' | 'removeListener'>,
  onHung: () => void,
  ms = 5000
): void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const disarm = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const onUnresponsive = (): void => {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      onHung()
    }, ms)
  }
  wc.on('unresponsive', onUnresponsive)
  wc.on('responsive', disarm)
  wc.once('destroyed', () => {
    disarm()
    wc.removeListener('unresponsive', onUnresponsive)
    wc.removeListener('responsive', disarm)
  })
}

export type CspWatch = {
  /** Blocked requests heard so far (at most the cap), or null while unavailable. */
  count(): number | null
  /** Detach; also done when the contents is destroyed. */
  stop(): void
}

/**
 * Counts what the CSP blocked, through the DevTools protocol: it attaches to
 * this view's contents only, enables `Audits` and nothing else (never
 * `Runtime` or `Network`), and hears `Audits.issueAdded` CSP issues with a
 * blocked URL, up to `cap` (999 at most). The URL `onBlocked` hears is the
 * document's choice: see `safeUrlForLog`. `log` gets at most one line a second, with
 * the count and no URL. If `attach` throws (DevTools already open) or the
 * debugger is detached from outside, the count is unavailable (null,
 * `onUnavailable` once) and nothing else changes.
 */
export function watchCspBlocks(
  wc: Pick<WebContents, 'debugger' | 'once' | 'removeListener'>,
  onBlocked: (url: string) => void,
  options: { cap?: number; log?: (line: string) => void; onUnavailable?: () => void } = {}
): CspWatch {
  const cap = typeof options.cap === 'number' && options.cap >= 0 ? Math.min(options.cap, 999) : 999
  const dbg = wc.debugger
  let count: number | null = 0
  let lastLog = -Infinity
  let unavailableSaid = false
  const unavailable = (): void => {
    count = null
    if (!unavailableSaid) {
      unavailableSaid = true
      options.onUnavailable?.()
    }
  }
  try {
    dbg.attach('1.3')
  } catch {
    unavailable()
    return { count: () => null, stop: () => {} }
  }
  const onMessage = (_event: unknown, method: string, params: unknown): void => {
    if (method !== 'Audits.issueAdded' || count === null || count >= cap) return
    const issue = (params as { issue?: { code?: unknown; details?: unknown } } | null)?.issue
    if (issue?.code !== 'ContentSecurityPolicyIssue') return
    const url = (issue.details as { contentSecurityPolicyIssueDetails?: { blockedURL?: unknown } } | undefined)
      ?.contentSecurityPolicyIssueDetails?.blockedURL
    if (typeof url !== 'string') return
    count += 1
    onBlocked(url)
    const now = Date.now()
    if (options.log && now - lastLog >= 1000) {
      lastLog = now
      options.log(`locked view: ${count} request(s) blocked by the CSP`)
    }
  }
  let stopped = false
  const release = (): void => {
    if (stopped) return
    stopped = true
    dbg.removeListener('message', onMessage)
    dbg.removeListener('detach', onDetach)
    wc.removeListener('destroyed', stop)
  }
  const onDetach = (): void => {
    release()
    unavailable()
  }
  const stop = (): void => {
    if (stopped) return
    release()
    count = null
    try {
      if (dbg.isAttached()) dbg.detach()
    } catch {
      // The contents is already gone.
    }
  }
  dbg.on('message', onMessage)
  dbg.on('detach', onDetach)
  wc.once('destroyed', stop)
  dbg.sendCommand('Audits.enable').catch(() => {})
  return { count: () => count, stop }
}

/**
 * A document-chosen URL made fit for a log line: every control and non-ASCII
 * character escaped as `\uXXXX`, cut to 120 characters (and an ellipsis).
 */
export function safeUrlForLog(url: string): string {
  const escaped = url.replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  return escaped.length > 120 ? escaped.slice(0, 120) + '…' : escaped
}
