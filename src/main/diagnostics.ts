// The diagnostic text of a bug report. The main process writes it, from what
// it knows itself and the little the page passes (checked here), and hides
// paths, the user name, e-mail addresses and file names in all of it. Nothing
// is sent anywhere: the user copies or saves the text.
import { homedir, userInfo } from 'node:os'
import {
  MAX_REPORT_LINE,
  MAX_REPORT_LINES,
  type BugReportInput,
  type ReportSpeech
} from '../shared/ipc'
import type { Lang } from '../shared/lang'
import { redact, type RedactSecrets } from '../shared/redact'
import type { Settings } from '../shared/settings-schema'
import { isRecord } from '../shared/util'
import { allowList, exportedList, writeList, writtenList } from './files'
import { getRecent } from './recent'

const SPEECH: readonly ReportSpeech[] = ['onecore', 'web', 'none', 'unknown']

/** The most documents a report counts; more than any window holds. */
const MAX_DOCUMENTS = 100_000

/**
 * The settings a report names. Never the author name, the printer or
 * anything else that may name a person or a place.
 */
export const REPORTED_SETTINGS = [
  'language',
  'theme',
  'readingMode',
  'defaultViewMode',
  'saveMode',
  'autoRecovery'
] as const satisfies readonly (keyof Settings)[]

/** What the main process knows for a report. */
export interface ReportFacts {
  product: string
  version: string
  versions: { electron: string; chrome: string; node: string }
  /** Windows' version (process.getSystemVersion). */
  windows: string
  arch: string
  /** The language the UI is in. */
  language: Lang
  settings: Settings
}

/** At most `max` characters of `text` (code points: a character outside the BMP is never split). */
function cut(text: string, max: number): string {
  if (text.length <= max) return text
  const chars = [...text]
  return chars.length <= max ? text : chars.slice(0, max).join('')
}

/**
 * The page's report request, checked: null for anything that is not one (a
 * log that is no list of texts, a count that is no count, an engine that is
 * none). An overlong log keeps its last MAX_REPORT_LINES lines and each line
 * its first MAX_REPORT_LINE characters. Nothing else of it is kept.
 */
export function reportInput(input: unknown): BugReportInput | null {
  if (!isRecord(input)) return null
  const { log, openDocuments, speech } = input
  if (!Array.isArray(log) || !log.every((line) => typeof line === 'string')) return null
  if (!Number.isSafeInteger(openDocuments) || (openDocuments as number) < 0 || (openDocuments as number) > MAX_DOCUMENTS) {
    return null
  }
  if (!SPEECH.includes(speech as ReportSpeech)) return null
  return {
    log: (log as string[]).slice(-MAX_REPORT_LINES).map((line) => cut(line, MAX_REPORT_LINE)),
    openDocuments: openDocuments as number,
    speech: speech as ReportSpeech
  }
}

/** The report's text, every line of it passed through `redact`. */
export function buildReport(input: BugReportInput, facts: ReportFacts, secrets: RedactSecrets): string {
  const { electron, chrome, node } = facts.versions
  const settings = REPORTED_SETTINGS.map((key) => `${key} ${JSON.stringify(facts.settings[key])}`).join(', ')
  const errors =
    input.log.length === 0
      ? ['Recent errors: none']
      : [`Recent errors (${input.log.length}):`, ...input.log.map((line) => `  ${line.replace(/\r?\n/g, '\n  ')}`)]
  const lines = [
    `${facts.product} ${facts.version}`,
    `Electron ${electron}, Chrome ${chrome}, Node ${node}`,
    `Windows ${facts.windows} (${facts.arch})`,
    `UI language: ${facts.language}`,
    `Settings: ${settings}`,
    `Open documents: ${input.openDocuments}`,
    `Read aloud: ${input.speech}`,
    ...errors
  ]
  return redact(lines.join('\n'), secrets)
}

/**
 * What a report hides besides paths and e-mail addresses: the Windows user
 * name, the home folder, and the files of this run and of the recent list
 * (the open documents among them), whose names an error may carry bare.
 */
export function reportSecrets(): RedactSecrets {
  let userName = process.env['USERNAME'] ?? ''
  try {
    userName = userInfo().username
  } catch {
    // No such account information: the environment's name stays.
  }
  return {
    userName,
    home: homedir(),
    names: [
      ...allowList,
      ...writeList,
      ...writtenList.keys(),
      ...exportedList.keys(),
      ...getRecent().map((entry) => entry.path)
    ]
  }
}
