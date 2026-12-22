// Opt-in offline helpers: cancel every network request a session makes and
// turn off Chromium's own background traffic, host name lookups and proxy
// auto-detection. UDF and e-Belge call these; `crashReporter` and
// `autoUpdater` are simply never started. Kadran PDF uses only
// applyOfflineSwitches and configureOfflineResolver (src/main/offline.ts).
//
// webRequest never sees WebRTC (UDP, STUN), resource hints or proxy
// auto-detection, so an app must call `applyOfflineSwitches` before the app
// is ready, `configureOfflineResolver` once it is, `deadProxy` on every
// session and `lockWebRtc` on every web contents. `setProxy` is async: await
// `deadProxy(session.defaultSession)` before any page loads.
// `/%5C` (one encoded backslash) counts as a UNC path and is blocked: a
// deliberate over-block (see isRemoteFileUrl).
//
// Rules for an app that uses them (see packages/README.md, "Add an app" step 9):
// - Scope: blockNetwork sees only Chromium session traffic. Node `http`,
//   `https`, `net`, `tls`, `dgram`, `dns`, `http2`, `undici` and the global
//   `fetch`/`WebSocket` in main or a `utilityProcess` bypass it: the app
//   must not use them, and a unit test that walks its imports should say so.
// - One `disable-features` value only: Chromium keeps the last switch, so
//   pass the app's own features to applyOfflineSwitches, never a second one.
// - blockNetwork must be the session's only `onBeforeRequest` listener: a
//   later call to onBeforeRequest replaces it, and the block is gone.
// - Await `deadProxy` before loading anything into a partition you create
//   (`session-created` gives you the session), or create none.
// - Resource hints and proxy auto-detection skip both webRequest and the dead
//   proxy: Electron 45 resolves a `<link rel=dns-prefetch>` host through the
//   system resolver (`--dns-prefetch-disable` is ignored), and a network
//   context starts on the system proxy settings, whose WPAD asks DHCP and
//   looks up `wpad`. applyOfflineSwitches therefore also appends
//   `--host-resolver-rules` (HOST_RESOLVER_RULES), `--proxy-server` and
//   `--proxy-bypass-list` (deadProxy's rules) and `--disable-quic`, and
//   configureOfflineResolver turns off the built-in resolver and DoH.
// - Prove it: an offline app runs a net-log e2e with
//   `@kadran/electron-shell/core/netLog` (Kadran e-Belge's
//   apps/ebelge/test/e2e/network.spec.ts, landing with Kadran e-Belge, is the worked example).
import type { App, ConfigureHostResolverOptions, Session, WebContents } from 'electron'

const NETWORK_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:'])

/** The scheme an origin is compared under: a socket counts as its page's. */
const ORIGIN_SCHEME: Record<string, string> = { 'ws:': 'http:', 'wss:': 'https:' }

function pageOrigin(url: URL): string {
  const scheme = ORIGIN_SCHEME[url.protocol] ?? url.protocol
  return `${scheme}//${url.host}`
}

/**
 * True when a `file:` URL would reach another machine: Chromium opens an SMB
 * connection for a host other than localhost (WHATWG parsing already turns
 * `localhost` into an empty host) or for a UNC-shaped path, slashes or
 * backslashes, percent-encoded or not. A path that cannot be decoded counts.
 */
function isRemoteFileUrl(url: URL): boolean {
  if (url.host !== '') return true
  let path: string
  try {
    path = decodeURIComponent(url.pathname)
  } catch {
    return true
  }
  return /^[\\/]{2}/.test(path)
}

/**
 * True for an `http:`, `https:`, `ws:` or `wss:` URL, unless it is on
 * `devOrigin` (the Vite dev server of an unpackaged run; its HMR socket
 * counts too), and for a `file:` URL that reaches another machine (SMB).
 * An unparsable URL is blocked; every other scheme is not.
 */
export function isBlockedUrl(url: string, devOrigin?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return true
  }
  if (parsed.protocol === 'file:') return isRemoteFileUrl(parsed)
  if (!NETWORK_SCHEMES.has(parsed.protocol)) return false
  if (devOrigin === undefined) return true
  try {
    return pageOrigin(parsed) !== pageOrigin(new URL(devOrigin))
  } catch {
    return true
  }
}

/** Cancels every blocked request the session makes; `onBlocked` hears each one. */
export function blockNetwork(
  ses: Pick<Session, 'webRequest'>,
  opts: { devOrigin?: string; onBlocked?(url: string): void } = {}
): void {
  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    if (isBlockedUrl(details.url, opts.devOrigin)) {
      opts.onBlocked?.(details.url)
      callback({ cancel: true })
    } else {
      callback({})
    }
  })
}

/**
 * Chromium resolves no host name at all, loopback aside (the Vite dev origin
 * of an unpackaged run). Without it a `<link rel=dns-prefetch>` host is looked
 * up through the system resolver even behind the dead proxy. HostMappingRules
 * compares unbracketed hosts, so IPv6 loopback is `::1`, not `[::1]`.
 */
export const HOST_RESOLVER_RULES = 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE ::1'

/** deadProxy's proxy: a closed local port (discard, 9) for every scheme. */
export const DEAD_PROXY_RULES = 'http=127.0.0.1:9;https=127.0.0.1:9;socks=127.0.0.1:9'

/** deadProxy's bypass: loopback by name (the bypass list does take `[::1]`). */
export const DEAD_PROXY_BYPASS_RULES = 'localhost;127.0.0.1;[::1]'

/**
 * Chromium switches that stop the browser's own background traffic, every
 * host name lookup but loopback, QUIC (UDP a proxy does not carry) and proxy
 * auto-detection (every network context starts on the dead proxy).
 * `--dns-prefetch-disable` is ignored by Electron 45 and kept for a later one.
 */
export const OFFLINE_SWITCHES: readonly { name: string; value?: string }[] = [
  { name: 'disable-background-networking' },
  { name: 'disable-component-update' },
  { name: 'disable-domain-reliability' },
  { name: 'no-pings' },
  { name: 'disable-breakpad' },
  { name: 'force-webrtc-ip-handling-policy', value: 'disable_non_proxied_udp' },
  { name: 'dns-prefetch-disable' },
  { name: 'disable-quic' },
  { name: 'host-resolver-rules', value: HOST_RESOLVER_RULES },
  { name: 'proxy-server', value: DEAD_PROXY_RULES },
  { name: 'proxy-bypass-list', value: DEAD_PROXY_BYPASS_RULES },
  { name: 'disable-features', value: 'AutofillServerCommunication,OptimizationHints,MediaRouter' }
]

/**
 * Appends each offline switch once; call before the app is ready.
 * `extraDisabledFeatures` join the defaults in the one `disable-features`
 * value (Chromium keeps only the last `disable-features` switch).
 */
export function applyOfflineSwitches(
  commandLine: { appendSwitch(name: string, value?: string): void },
  extraDisabledFeatures: readonly string[] = []
): void {
  for (const { name, value } of OFFLINE_SWITCHES) {
    if (value === undefined) commandLine.appendSwitch(name)
    else if (name === 'disable-features') {
      const features = [...new Set([...value.split(','), ...extraDisabledFeatures])]
      commandLine.appendSwitch(name, features.join(','))
    } else commandLine.appendSwitch(name, value)
  }
}

/**
 * Defence in depth behind HOST_RESOLVER_RULES: no built-in resolver (its own
 * UDP DNS queries), no DNS-over-HTTPS, no extra query types.
 */
export const OFFLINE_HOST_RESOLVER: ConfigureHostResolverOptions = {
  enableBuiltInResolver: false,
  secureDnsMode: 'off',
  enableAdditionalDnsQueryTypes: false
}

/** Applies OFFLINE_HOST_RESOLVER; call once the app is ready. */
export function configureOfflineResolver(app: Pick<App, 'configureHostResolver'>): void {
  app.configureHostResolver(OFFLINE_HOST_RESOLVER)
}

/**
 * Points the session's proxy at a closed local port (discard, 9), so a
 * socket that skips webRequest goes nowhere instead of to the internet.
 * Loopback is bypassed by name so the Vite dev origin still loads in an
 * unpackaged run; `<-loopback>` would send it to the dead proxy too.
 */
export function deadProxy(ses: Pick<Session, 'setProxy'>): Promise<void> {
  return ses.setProxy({
    mode: 'fixed_servers',
    proxyRules: DEAD_PROXY_RULES,
    proxyBypassRules: DEAD_PROXY_BYPASS_RULES
  })
}

/** WebRTC may use proxied traffic only, which `deadProxy` sends nowhere. */
export function lockWebRtc(wc: Pick<WebContents, 'setWebRTCIPHandlingPolicy'>): void {
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
}
