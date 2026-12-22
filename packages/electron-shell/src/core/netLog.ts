// Reading a Chromium net log (`--log-net-log`): the e2e helper an offline app
// (one that calls applyOfflineSwitches, blockNetwork and deadProxy) uses to
// prove that nothing left the machine. It checks what the log must not hold
// (a hint host, a DNS query, proxy auto-detection, a connection or a byte
// sent) and what it must hold (enough events and a resolver request for a
// loopback control host), so that an empty, truncated or stripped log never
// passes. resolverStateProblems reads the same log's end-of-run resolver
// state: the proof that configureOfflineResolver took effect. A pure parser:
// no Electron, no Node. Worked example: Kadran e-Belge's
// apps/ebelge/test/e2e/network.spec.ts (it lands with the Kadran e-Belge app).

/** Where Chromium's IPv6 reachability check points a UDP socket (Google Public DNS). */
export const IPV6_PROBE = '[2001:4860:4860::8888]:443'

/**
 * Events that mean something left (or tried to leave) the machine: a DNS
 * query (built-in resolver), getaddrinfo (system resolver), WPAD (the app is
 * Windows-only, so the Windows DHCP event is the one to watch), a TCP or UDP
 * connection, a byte sent on any socket.
 */
export const FORBIDDEN_EVENTS = [
  'DNS_TRANSACTION',
  'HOST_RESOLVER_SYSTEM_TASK',
  'PAC_FILE_DECIDER_FETCH_PAC_SCRIPT',
  'WPAD_DHCP_WIN_FETCH',
  'TCP_CONNECT',
  'UDP_CONNECT',
  'UDP_BYTES_SENT',
  'SOCKET_BYTES_SENT'
] as const

interface NetLogEvent {
  type: number
  source: { id: number; type: number }
  params?: Record<string, unknown>
}

interface NetLog {
  constants: { logEventTypes: Record<string, number>; logSourceType: Record<string, number> }
  events: NetLogEvent[]
}

export interface NetLogExpectations {
  /** A host that must not appear anywhere in the log. */
  forbiddenHost: string
  /**
   * A host whose resolver request must appear in the events (the positive
   * control), matched exactly: the host, optionally with a scheme and a port.
   */
  controlHost: string
  /** The fewest events a real log of the run holds. */
  minEvents: number
}

/** True when a resolver request's `host` names exactly `host` (`[scheme://]host[:port]`). */
function namesHost(requested: string, host: string): boolean {
  const bare = requested.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  if (!bare.startsWith(host)) return false
  return /^(?::\d+)?$/.test(bare.slice(host.length))
}

/** Every problem with the log; an empty list means it passes. */
export function netLogProblems(text: string, expect: NetLogExpectations): string[] {
  const problems: string[] = []
  if (text.includes(expect.forbiddenHost)) problems.push(`the log names ${expect.forbiddenHost}`)
  let log: NetLog
  try {
    log = JSON.parse(text) as NetLog
  } catch {
    return [...problems, 'the log is not complete JSON']
  }
  const types = log.constants?.logEventTypes ?? {}
  const sourceTypes = log.constants?.logSourceType ?? {}
  const events = Array.isArray(log.events) ? log.events : []
  const names = new Map(Object.entries(types).map(([name, id]) => [id, name]))
  const sources = new Map(Object.entries(sourceTypes).map(([name, id]) => [id, name]))

  if (events.length < expect.minEvents) problems.push(`only ${events.length} events (at least ${expect.minEvents})`)
  const control = events.some(
    (event) =>
      event.type === types['HOST_RESOLVER_MANAGER_REQUEST'] &&
      typeof event.params?.['host'] === 'string' &&
      namesHost(event.params['host'], expect.controlHost)
  )
  if (!control) problems.push(`no resolver request for ${expect.controlHost} (the positive control)`)

  for (const name of FORBIDDEN_EVENTS) {
    if (typeof types[name] !== 'number') problems.push(`the log has no event type ${name}`)
  }
  // The IPv6 check's socket: its UDP_CONNECT names the probe address; the
  // same source's closing UDP_CONNECT names none. It connect()s and sends
  // nothing, a routing-table question rather than traffic.
  const probeSources = new Set(
    events
      .filter((event) => event.type === types['UDP_CONNECT'] && event.params?.['address'] === IPV6_PROBE)
      .map((event) => event.source.id)
  )
  for (const event of events) {
    const name = names.get(event.type)
    if (!name || !(FORBIDDEN_EVENTS as readonly string[]).includes(name)) continue
    if (name === 'UDP_CONNECT' && probeSources.has(event.source.id)) {
      const address = event.params?.['address']
      if (address === undefined || address === IPV6_PROBE) continue
    }
    problems.push(`${name} from ${sources.get(event.source.type)}: ${JSON.stringify(event.params ?? {})}`)
  }
  return problems
}

/**
 * The resolver state every network context must report at the log's end: the
 * built-in DNS client off (no insecure DNS transactions) and DNS-over-HTTPS off
 * (no secure transactions, secure DNS mode 0, "off").
 */
export const OFFLINE_RESOLVER_STATE = {
  can_use_insecure_dns_transactions: false,
  can_use_secure_dns_transactions: false,
  secure_dns_mode: 0
} as const

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The network contexts in a log's `polledData`. Electron 45's
 * `--log-net-log` writes an array with one entry per network context, each a
 * dict of sections (`hostResolverInfo`, `proxySettings`, ...); Chromium's
 * net-export writes one context's dict of sections on its own. Anything else
 * holds no context.
 */
function polledContexts(polledData: unknown): unknown[] {
  if (Array.isArray(polledData)) return polledData
  if (isObject(polledData)) return [polledData]
  return []
}

/**
 * Every problem with the resolver state the log's network contexts report at
 * its end (`polledData`, written when the app quits); an empty list means it
 * passes. Each context's `hostResolverInfo.dns_config` must match
 * OFFLINE_RESOLVER_STATE, the state `configureOfflineResolver` sets. While the
 * resolver rules map every name away, losing that call shows in no event, only
 * here: on Windows, Electron 45 starts with its built-in DNS client on,
 * contrary to its documentation. A log with no context fails, so the check is
 * never vacuous. A context with no DNS client or no effective config (an empty
 * `dns_config`, or one without `secure_dns_mode`) fails too: safe, but it can
 * fail on a machine with no nameservers. Separate from netLogProblems: call
 * both on the text of a complete log (after quit). Never throws.
 */
export function resolverStateProblems(text: string): string[] {
  let log: unknown
  try {
    log = JSON.parse(text)
  } catch {
    return ['the log is not complete JSON']
  }
  if (!isObject(log)) return ['the log is not a JSON object']
  const contexts = polledContexts(log['polledData'])
  if (contexts.length === 0) return ['the log has no network context resolver state (polledData)']
  const problems: string[] = []
  contexts.forEach((context, index) => {
    const resolver = isObject(context) ? context['hostResolverInfo'] : undefined
    const config = isObject(resolver) ? resolver['dns_config'] : undefined
    if (!isObject(config)) {
      problems.push(`network context ${index}: no hostResolverInfo.dns_config`)
      return
    }
    for (const [field, want] of Object.entries(OFFLINE_RESOLVER_STATE)) {
      if (config[field] !== want) {
        problems.push(`network context ${index}: ${field} is ${JSON.stringify(config[field]) ?? 'undefined'} (want ${want})`)
      }
    }
  })
  return problems
}
