// The notes export: every annotation of a document as one list, written to a
// text file or a new PDF (laid out from HTML by the engine, see
// engine/notesPdf.ts). Pure functions plus the flow, which gets everything it
// needs passed in; free of DOM imports.
import type { TFunction } from 'i18next'
import type { NoteItem } from '../engine/types'
import type { Lang } from '../../shared/lang'
import type { SaveExportResult } from '../../shared/ipc'

export type NotesExportKind = 'txt' | 'pdf'

export interface NotesDoc {
  /** The document's file name, as its tab shows it. */
  fileName: string
  items: NoteItem[]
  /** ms since epoch. */
  exportedAt: number
}

const CRLF = '\r\n'
/** Notepad needs it to read UTF-8 (Turkish letters) right. */
const UTF8_BOM = [0xef, 0xbb, 0xbf]

/** `text` as UTF-8 after a BOM, in one buffer. */
export function withBom(text: string): Uint8Array {
  const body = new TextEncoder().encode(text)
  const bytes = new Uint8Array(UTF8_BOM.length + body.length)
  bytes.set(UTF8_BOM)
  bytes.set(body, UTF8_BOM.length)
  return bytes
}

/** Escapes the characters HTML gives a meaning to; every text from the PDF goes through it. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c])
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function dateFormat(lang: Lang): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' })
}

/** A note's contents, line by line, whatever line breaks it was written with; none when it is empty. */
const linesOf = (text: string): string[] => (text === '' ? [] : text.split(/\r\n|\r|\n/))

/** What the list shows of one note: its heading, the text it marks (if any) and its contents. */
interface NoteView {
  heading: string
  marked: string | null
  lines: string[]
  reply: boolean
}

function views(doc: NotesDoc, t: TFunction, lang: Lang): { title: string; exported: string; notes: NoteView[] } {
  const dates = dateFormat(lang)
  return {
    title: t('export.title', { name: doc.fileName }),
    exported: t('export.exportedAt', { date: dates.format(doc.exportedAt) }),
    notes: doc.items.map((item) => {
      const what = item.reply
        ? t('export.reply')
        : t('export.pageKind', { page: item.page + 1, kind: t(`annot.kind.${item.kind}`) })
      const by = [item.author, item.modified === null ? '' : dates.format(item.modified)].filter((s) => s !== '')
      return {
        heading: by.length > 0 ? `${what} — ${by.join(', ')}` : what,
        marked: item.markedText === '' ? null : `"${item.markedText}"`,
        lines: linesOf(item.contents),
        reply: item.reply
      }
    })
  }
}

/**
 * The notes as plain text: a title and the export's date, a blank line, then
 * one block per note (heading, the marked text in quotes, the contents
 * indented), with blank lines between the blocks. A reply is indented
 * further. Lines end in CRLF.
 */
export function formatNotesText(doc: NotesDoc, t: TFunction, lang: Lang): string {
  const { title, exported, notes } = views(doc, t, lang)
  const blocks = notes.map((note) => {
    const indent = note.reply ? '  ' : ''
    const body = [...(note.marked === null ? [] : [note.marked]), ...note.lines]
    return [indent + note.heading, ...body.map((line) => `${indent}  ${line}`)].join(CRLF)
  })
  return [title, exported, '', blocks.join(CRLF + CRLF)].join(CRLF) + CRLF
}

/**
 * The same list as an HTML page for the engine to lay out (2 cm margins,
 * 11 pt). Everything in it that came from the file is escaped, and it
 * refers to nothing outside itself.
 */
export function notesHtml(doc: NotesDoc, t: TFunction, lang: Lang): string {
  const { title, exported, notes } = views(doc, t, lang)
  const style = [
    '@page { margin: 2cm; }',
    'body { margin: 0; font-size: 11pt; }',
    'h1 { font-size: 16pt; margin: 0 0 4pt; }',
    'h2 { font-size: 11pt; margin: 12pt 0 2pt; }',
    'p { margin: 0 0 2pt; }',
    '.date { margin-bottom: 8pt; }',
    '.marked { font-style: italic; }',
    '.reply { margin-left: 18pt; }'
  ].join(' ')
  const blocks = notes.map((note) => {
    const parts = [`<h2>${escapeHtml(note.heading)}</h2>`]
    if (note.marked !== null) parts.push(`<p class="marked">${escapeHtml(note.marked)}</p>`)
    if (note.lines.length > 0) parts.push(`<p>${note.lines.map(escapeHtml).join('<br>')}</p>`)
    return `<div${note.reply ? ' class="reply"' : ''}>${parts.join('')}</div>`
  })
  return [
    '<!DOCTYPE html>',
    `<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8">`,
    `<title>${escapeHtml(title)}</title><style>${style}</style></head><body>`,
    `<h1>${escapeHtml(title)}</h1><p class="date">${escapeHtml(exported)}</p>`,
    ...blocks,
    '</body></html>'
  ].join('\n')
}

/** The name the save dialog suggests: "<document> - notes.txt", in the app's language. */
export function notesFileName(fileName: string, kind: NotesExportKind, t: TFunction): string {
  const stem = fileName.replace(/\.pdf$/i, '')
  return `${stem} - ${t('export.fileSuffix')}.${kind}`
}

export interface NotesExportDeps {
  fileName: string
  t: TFunction
  lang: Lang
  now(): number
  /** Sends the edits the user has begun but not sent (a drag, a comment being typed). */
  flush(): void
  /** Resolves once the document's queued edits are done. */
  idle(): Promise<void>
  /** The document's notes, from the engine. */
  notes(): Promise<NoteItem[]>
  /** HTML laid out as a PDF, in the engine. */
  notesPdf(html: string): Promise<Uint8Array>
  /** Asks where to save and writes the bytes there (Api.saveExport). */
  save(kind: NotesExportKind, suggestedName: string, bytes: Uint8Array): Promise<SaveExportResult>
  /** Shows a short message to the user. */
  tell(text: string): void
}

export type NotesExportOutcome = 'saved' | 'empty' | 'cancelled' | 'failed'

/**
 * Exports the document's notes as they are now, unsaved edits included: the
 * edits begun and those on their way go in first. With no notes, it says so
 * and asks nothing. The user hears how it went, except after a cancel.
 */
export async function runNotesExport(kind: NotesExportKind, deps: NotesExportDeps): Promise<NotesExportOutcome> {
  const { t } = deps
  let result: SaveExportResult
  try {
    deps.flush()
    await deps.idle()
    const items = await deps.notes()
    if (items.length === 0) {
      deps.tell(t('export.empty'))
      return 'empty'
    }
    const doc: NotesDoc = { fileName: deps.fileName, items, exportedAt: deps.now() }
    const bytes = kind === 'txt' ? withBom(formatNotesText(doc, t, deps.lang)) : await deps.notesPdf(notesHtml(doc, t, deps.lang))
    result = await deps.save(kind, notesFileName(deps.fileName, kind, t), bytes)
  } catch (error) {
    console.error('The notes could not be exported:', error)
    deps.tell(t('export.error.failed'))
    return 'failed'
  }
  if (result.ok) {
    deps.tell(t('export.done', { name: result.path.split(/[\\/]/).pop() ?? '' }))
    return 'saved'
  }
  if (result.reason === 'cancelled') return 'cancelled'
  deps.tell(t(`export.error.${result.reason}`))
  return 'failed'
}
