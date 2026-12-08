import { LANGS, type Lang } from './lang'
import {
  FONT_SIZES,
  INK_COLORS,
  MARKUP_COLORS,
  PEN_WIDTHS,
  type FontSize,
  type InkColorId,
  type MarkupColorId,
  type PenWidth
} from './palette'
import type { PagesPerSheet, PrintOrientation, PrintScale } from './printSheets'
import { isRecord } from './util'

export type ViewMode = 'single' | 'continuous' | 'two-page'
export type ZoomSetting = { mode: 'fit-page' | 'fit-width' } | { mode: 'percent'; value: number }
export type Theme = 'light' | 'dark' | 'system'

/** What the annotation tools start with; the tools panel changes and remembers them. */
export interface ToolDefaults {
  highlight: MarkupColorId
  note: MarkupColorId
  /** Underline, strike-out, pen, shapes and text boxes. */
  ink: InkColorId
  penWidth: PenWidth
  fontSize: FontSize
}

/** What is printed: `all` = pages, notes and form fields; `document` = pages and form fields; `forms` = form fields only. */
export type PrintParts = 'all' | 'document' | 'forms'

/**
 * The print choices remembered for the next job. The number of copies, the
 * page range and odd/even pages are never remembered (no 50 copies by mistake).
 */
export interface PrintSettings {
  /** null: the Windows default printer. At most MAX_PRINTER_NAME characters. */
  printer: string | null
  /** The paper's PaperSize.RawKind; 9 is A4. */
  paper: number
  orientation: PrintOrientation
  scale: PrintScale
  perSheet: PagesPerSheet
  booklet: boolean
  duplex: 'simplex' | 'long' | 'short'
  color: boolean
  parts: PrintParts
}

/** The longest printer name kept, in characters (Windows allows fewer). */
export const MAX_PRINTER_NAME = 260
export const MIN_PRINT_PERCENT = 10
export const MAX_PRINT_PERCENT = 400

/** The longest author name kept, in characters. */
export const MAX_AUTHOR_NAME = 100

export type ReadingMode = 'normal' | 'night' | 'sepia' | 'contrast'
export type ContrastColors = 'yellow-on-black' | 'white-on-black' | 'black-on-white'

export interface SpeechSettings {
  /** 'onecore:<Id>' or 'web:<voiceURI>'; null: chosen by the document's language. At most MAX_VOICE_ID characters, no control characters. */
  voice: string | null
  /** MIN_SPEECH_RATE..MAX_SPEECH_RATE */
  rate: number
}

export const MIN_SPEECH_RATE = 0.5
export const MAX_SPEECH_RATE = 2
export const MAX_VOICE_ID = 512

export interface Settings {
  language: Lang | null
  theme: Theme
  restoreTabs: boolean
  defaultZoom: ZoomSetting
  defaultViewMode: ViewMode
  showSidebar: boolean
  checkUpdates: boolean
  /** Written into the annotations the user makes; '' means the system's user name. */
  authorName: string
  toolDefaults: ToolDefaults
  /** Unsaved edits are logged in the profile and offered back after a crash (never for encrypted files). */
  autoRecovery: boolean
  print: PrintSettings
  /** `in-place`: Ctrl+S writes over the file; `save-as`: Ctrl+S always asks where. */
  saveMode: 'in-place' | 'save-as'
  /** Always `instant` while Windows asks for fewer animations. */
  scrollBehavior: 'instant' | 'smooth'
  readingMode: ReadingMode
  /** The palette of the `contrast` reading mode. */
  contrastColors: ContrastColors
  /**
   * The settings merge is shallow: a change to `rate` or `voice` must send the
   * whole object, `{ speech: { ...current, rate } }`, or the other field is lost.
   */
  speech: SpeechSettings
  /** The first-run tour has been shown (or skipped). */
  tourSeen: boolean
}

export const MIN_ZOOM_PERCENT = 10
export const MAX_ZOOM_PERCENT = 800

const THEMES: readonly Theme[] = ['light', 'dark', 'system']
const VIEW_MODES: readonly ViewMode[] = ['single', 'continuous', 'two-page']
const ORIENTATIONS: readonly PrintOrientation[] = ['auto', 'portrait', 'landscape']
const PAGES_PER_SHEET: readonly PagesPerSheet[] = [1, 2, 4, 6, 9, 16]
const DUPLEX: readonly PrintSettings['duplex'][] = ['simplex', 'long', 'short']
const PARTS: readonly PrintParts[] = ['all', 'document', 'forms']
const SAVE_MODES: readonly Settings['saveMode'][] = ['in-place', 'save-as']
const SCROLL_BEHAVIORS: readonly Settings['scrollBehavior'][] = ['instant', 'smooth']
const READING_MODES: readonly ReadingMode[] = ['normal', 'night', 'sepia', 'contrast']
const CONTRAST_COLORS: readonly ContrastColors[] = ['yellow-on-black', 'white-on-black', 'black-on-white']

export const DEFAULT_SETTINGS: Settings = {
  language: null,
  theme: 'system',
  restoreTabs: true,
  defaultZoom: { mode: 'fit-width' },
  defaultViewMode: 'continuous',
  showSidebar: true,
  checkUpdates: true,
  authorName: '',
  toolDefaults: { highlight: 'yellow', note: 'yellow', ink: 'blue', penWidth: 2, fontSize: 12 },
  autoRecovery: true,
  print: {
    printer: null,
    paper: 9,
    orientation: 'auto',
    scale: { mode: 'fit' },
    perSheet: 1,
    booklet: false,
    duplex: 'simplex',
    color: true,
    parts: 'all'
  },
  saveMode: 'in-place',
  scrollBehavior: 'instant',
  readingMode: 'normal',
  contrastColors: 'yellow-on-black',
  speech: { voice: null, rate: 1 },
  tourSeen: false
}

const MARKUP_IDS = Object.keys(MARKUP_COLORS) as MarkupColorId[]
const INK_IDS = Object.keys(INK_COLORS) as InkColorId[]

function oneOf<T extends string | number>(allowed: readonly T[], x: unknown, fallback: T): T {
  return allowed.includes(x as T) ? (x as T) : fallback
}

/** At most MAX_AUTHOR_NAME characters, never cutting one in half. */
export function capAuthorName(name: string): string {
  const chars = Array.from(name)
  return chars.length > MAX_AUTHOR_NAME ? chars.slice(0, MAX_AUTHOR_NAME).join('') : name
}

/** A capped author name; '' for anything but text. */
function validateAuthor(x: unknown): string {
  return typeof x === 'string' ? capAuthorName(x) : ''
}

function validateToolDefaults(x: unknown): ToolDefaults {
  const input = isRecord(x) ? x : {}
  const d = DEFAULT_SETTINGS.toolDefaults
  return {
    highlight: oneOf(MARKUP_IDS, input.highlight, d.highlight),
    note: oneOf(MARKUP_IDS, input.note, d.note),
    ink: oneOf(INK_IDS, input.ink, d.ink),
    penWidth: oneOf(PEN_WIDTHS, input.penWidth, d.penWidth),
    fontSize: oneOf(FONT_SIZES, input.fontSize, d.fontSize)
  }
}

function bool(x: unknown, fallback: boolean): boolean {
  return typeof x === 'boolean' ? x : fallback
}

function validateZoom(x: unknown): ZoomSetting {
  if (isRecord(x)) {
    if (x.mode === 'fit-page' || x.mode === 'fit-width') return { mode: x.mode }
    if (x.mode === 'percent' && typeof x.value === 'number' && Number.isFinite(x.value)) {
      return {
        mode: 'percent',
        value: Math.min(MAX_ZOOM_PERCENT, Math.max(MIN_ZOOM_PERCENT, x.value))
      }
    }
  }
  return { ...DEFAULT_SETTINGS.defaultZoom }
}

/** C0 and C1 control characters. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** A printer name of 1..MAX_PRINTER_NAME characters without control characters; null otherwise. */
function validatePrinter(x: unknown): string | null {
  return typeof x === 'string' && x.length >= 1 && x.length <= MAX_PRINTER_NAME && !CONTROL.test(x) ? x : null
}

/** A voice id of 1..MAX_VOICE_ID characters without control characters; null otherwise. */
function validateVoice(x: unknown): string | null {
  return typeof x === 'string' && x.length >= 1 && x.length <= MAX_VOICE_ID && !CONTROL.test(x) ? x : null
}

function validateSpeech(x: unknown): SpeechSettings {
  const input = isRecord(x) ? x : {}
  const rate = input.rate
  return {
    voice: validateVoice(input.voice),
    rate:
      typeof rate === 'number' && Number.isFinite(rate)
        ? Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate))
        : DEFAULT_SETTINGS.speech.rate
  }
}

function validatePrintScale(x: unknown): PrintScale {
  if (isRecord(x)) {
    if (x.mode === 'actual') return { mode: 'actual' }
    if (x.mode === 'custom' && typeof x.percent === 'number' && Number.isFinite(x.percent)) {
      return { mode: 'custom', percent: Math.min(MAX_PRINT_PERCENT, Math.max(MIN_PRINT_PERCENT, x.percent)) }
    }
  }
  return { mode: 'fit' }
}

function validatePrint(x: unknown): PrintSettings {
  const input = isRecord(x) ? x : {}
  const d = DEFAULT_SETTINGS.print
  const paper = input.paper
  return {
    printer: validatePrinter(input.printer),
    paper: Number.isInteger(paper) && (paper as number) >= 1 && (paper as number) <= 65535 ? (paper as number) : d.paper,
    orientation: oneOf(ORIENTATIONS, input.orientation, d.orientation),
    scale: validatePrintScale(input.scale),
    perSheet: oneOf(PAGES_PER_SHEET, input.perSheet, d.perSheet),
    booklet: bool(input.booklet, d.booklet),
    duplex: oneOf(DUPLEX, input.duplex, d.duplex),
    color: bool(input.color, d.color),
    parts: oneOf(PARTS, input.parts, d.parts)
  }
}

/**
 * Builds a complete, fresh Settings object from untrusted input: unknown
 * fields are dropped and invalid fields fall back to their defaults.
 */
export function validateSettings(x: unknown): Settings {
  const input = isRecord(x) ? x : {}
  return {
    language: (LANGS as readonly unknown[]).includes(input.language) ? (input.language as Lang) : null,
    theme: oneOf(THEMES, input.theme, DEFAULT_SETTINGS.theme),
    restoreTabs: bool(input.restoreTabs, DEFAULT_SETTINGS.restoreTabs),
    defaultZoom: validateZoom(input.defaultZoom),
    defaultViewMode: oneOf(VIEW_MODES, input.defaultViewMode, DEFAULT_SETTINGS.defaultViewMode),
    showSidebar: bool(input.showSidebar, DEFAULT_SETTINGS.showSidebar),
    checkUpdates: bool(input.checkUpdates, DEFAULT_SETTINGS.checkUpdates),
    authorName: validateAuthor(input.authorName),
    toolDefaults: validateToolDefaults(input.toolDefaults),
    autoRecovery: bool(input.autoRecovery, DEFAULT_SETTINGS.autoRecovery),
    print: validatePrint(input.print),
    saveMode: oneOf(SAVE_MODES, input.saveMode, DEFAULT_SETTINGS.saveMode),
    scrollBehavior: oneOf(SCROLL_BEHAVIORS, input.scrollBehavior, DEFAULT_SETTINGS.scrollBehavior),
    readingMode: oneOf(READING_MODES, input.readingMode, DEFAULT_SETTINGS.readingMode),
    contrastColors: oneOf(CONTRAST_COLORS, input.contrastColors, DEFAULT_SETTINGS.contrastColors),
    speech: validateSpeech(input.speech),
    tourSeen: input.tourSeen === true
  }
}
