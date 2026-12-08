// The page's recent errors and warnings, for a bug report: console.error and
// console.warn, uncaught errors and unhandled rejections. Only in memory,
// only the last MAX_REPORT_LINES, each cut to MAX_REPORT_LINE characters;
// nothing is written or sent. It is in the startup bundle (about 1 KB) so
// that it has the errors from the start; the report itself loads lazily.
import { MAX_REPORT_LINE, MAX_REPORT_LINES } from '../../shared/ipc'

const entries: string[] = []
let installed = false

/** One logged value as text; '?' for one that cannot be made text. */
function describe(value: unknown): string {
  try {
    if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`
    return String(value)
  } catch {
    return '?'
  }
}

function record(kind: string, values: unknown[]): void {
  try {
    const time = new Date().toTimeString().slice(0, 8)
    const line = `${time} ${kind}: ${values.map(describe).join(' ')}`
    entries.push(line.length > MAX_REPORT_LINE ? line.slice(0, MAX_REPORT_LINE) : line)
    if (entries.length > MAX_REPORT_LINES) entries.splice(0, entries.length - MAX_REPORT_LINES)
  } catch {
    // The log never breaks what logs.
  }
}

/** Starts keeping the page's errors and warnings; once per page (later calls do nothing). */
export function installErrorLog(): void {
  if (installed) return
  installed = true
  for (const level of ['error', 'warn'] as const) {
    const previous = console[level]
    console[level] = (...args: unknown[]): void => {
      record(level, args)
      previous.apply(console, args)
    }
  }
  window.addEventListener('error', (event) => record('uncaught', [event.error ?? event.message]))
  window.addEventListener('unhandledrejection', (event) => record('unhandled rejection', [event.reason]))
}

/** The kept lines, the oldest first (a copy). */
export function recentErrors(): string[] {
  return [...entries]
}
