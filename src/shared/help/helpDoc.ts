// Help pages written in a small subset of Markdown, one file per language.
// Nothing in a source is markup for the browser: what is not one of the
// marks below is text, "<" included, and an unknown mark shows as written.
//
//   # Title {#id}      starts a page (id: a-z, 0-9 and "-")
//   ## Heading         a heading inside the page
//   1. Step            a numbered step; "- item" a list item; "> text" a note
//   (an indented line goes on with the step or item above it)
//   (a blank line ends a paragraph, a list or a note)
//
// Inline marks: **bold**, [[shortcut:print]] (the command's keys, as the
// interface names them), [[icon:Printer]] (the interface's icon),
// [[ui:toolbar.print]] (a button's or label's name in the language shown),
// [[page:print|text]] (a link to another page), [[settings:view|text]]
// (opens the settings on that tab). Names and keys are filled in when the
// page is shown, so the text never drifts from the interface.
import type { LucideIcon } from 'lucide-react'

export type HelpInline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'shortcut'; command: string }
  | { kind: 'icon'; name: string }
  | { kind: 'ui'; key: string }
  | { kind: 'page'; id: string; text: string }
  | { kind: 'settings'; tab: string; text: string }

export type HelpBlock =
  | { kind: 'heading' | 'paragraph' | 'note'; inlines: HelpInline[] }
  | { kind: 'steps' | 'list'; items: HelpInline[][] }

export interface HelpPage {
  id: string
  title: string
  blocks: HelpBlock[]
}

/** What the marks stand for in the language shown. */
export interface HelpResolver {
  /** The keys of a command ("Ctrl+P"), or null when there is no such command. */
  shortcut(command: string): string | null
  /** A button's or label's name. */
  ui(key: string): string
  /** The icon of that name, or null when the interface has none. */
  icon(name: string): LucideIcon | null
}

const PAGE_LINE = /^#\s+(.*?)\s*\{#([a-z0-9-]+)\}\s*$/
const HEADING_LINE = /^##\s+(.*)$/
const STEP_LINE = /^\d+\.\s+(.*)$/
const ITEM_LINE = /^-\s+(.*)$/
const NOTE_LINE = /^>\s?(.*)$/
/** A token: [[kind:value]] or [[kind:value|text]]; the value and the text hold no brackets or bar. */
const TOKEN = /\[\[([a-z]+):([^\]|[]+)(?:\|([^\][]+))?\]\]/y
const BOLD = /\*\*([^*]+)\*\*/y

/** The inlines of one line of text (joined lines of a paragraph, an item or a note). */
function parseInlines(source: string): HelpInline[] {
  const out: HelpInline[] = []
  let text = ''
  const flush = (): void => {
    if (text !== '') out.push({ kind: 'text', text })
    text = ''
  }
  let i = 0
  while (i < source.length) {
    const inline = source.startsWith('[[', i) ? token(source, i) : source.startsWith('**', i) ? bold(source, i) : null
    if (inline) {
      flush()
      out.push(inline.inline)
      i = inline.end
    } else {
      text += source[i]
      i += 1
    }
  }
  flush()
  return out
}

function bold(source: string, at: number): { inline: HelpInline; end: number } | null {
  BOLD.lastIndex = at
  const m = BOLD.exec(source)
  return m ? { inline: { kind: 'bold', text: m[1] }, end: BOLD.lastIndex } : null
}

function token(source: string, at: number): { inline: HelpInline; end: number } | null {
  TOKEN.lastIndex = at
  const m = TOKEN.exec(source)
  if (!m) return null
  const [, kind, value, text] = m
  const end = TOKEN.lastIndex
  const plain = text === undefined
  switch (kind) {
    case 'shortcut':
      return plain ? { inline: { kind, command: value }, end } : null
    case 'icon':
      return plain ? { inline: { kind, name: value }, end } : null
    case 'ui':
      return plain ? { inline: { kind, key: value }, end } : null
    case 'page':
      return plain ? null : { inline: { kind, id: value, text }, end }
    case 'settings':
      return plain ? null : { inline: { kind, tab: value, text }, end }
    default:
      return null
  }
}

/** A block being gathered line by line: a paragraph's or a note's lines, or a list's items' lines. */
type Gathering = { kind: 'paragraph' | 'note'; lines: string[] } | { kind: 'steps' | 'list'; items: string[][] }

/** Parses a help file into its pages; text before the first page is dropped. */
export function parseHelp(source: string): HelpPage[] {
  const pages: HelpPage[] = []
  let page: HelpPage | null = null
  // The block being gathered: its kind and its lines (a list's items' lines).
  let open = null as Gathering | null

  const close = (): void => {
    const block = open
    open = null
    if (!block || !page) return
    if ('lines' in block) page.blocks.push({ kind: block.kind, inlines: parseInlines(block.lines.join(' ')) })
    else page.blocks.push({ kind: block.kind, items: block.items.map((lines) => parseInlines(lines.join(' '))) })
  }

  for (const raw of source.split(/\r?\n/)) {
    const indented = /^\s/.test(raw)
    const line = raw.trim()
    if (line === '') {
      close()
      continue
    }
    const pageMatch = PAGE_LINE.exec(line)
    if (pageMatch) {
      close()
      page = { id: pageMatch[2], title: pageMatch[1], blocks: [] }
      pages.push(page)
      continue
    }
    if (!page) continue
    // An indented line goes on with the step or item above it.
    if (indented && open && 'items' in open) {
      open.items[open.items.length - 1].push(line)
      continue
    }
    const heading = HEADING_LINE.exec(line)
    if (heading) {
      close()
      page.blocks.push({ kind: 'heading', inlines: parseInlines(heading[1].trim()) })
      continue
    }
    const step = STEP_LINE.exec(line)
    const item = step ? null : ITEM_LINE.exec(line)
    if (step || item) {
      const kind = step ? 'steps' : 'list'
      let list = open
      if (list?.kind !== kind || !('items' in list)) {
        close()
        list = open = { kind, items: [] }
      }
      list.items.push([(step ?? item)![1].trim()])
      continue
    }
    const note = NOTE_LINE.exec(line)
    const kind = note ? 'note' : 'paragraph'
    let text = open
    if (text?.kind !== kind || !('lines' in text)) {
      close()
      text = open = { kind, lines: [] }
    }
    text.lines.push(note ? note[1].trim() : line)
  }
  close()
  return pages
}

/** The text of some inlines as they read: names and keys filled in, icons left out. */
export function inlineText(inlines: HelpInline[], resolve: HelpResolver): string {
  return inlines
    .map((inline) => {
      switch (inline.kind) {
        case 'text':
        case 'bold':
        case 'page':
        case 'settings':
          return inline.text
        case 'shortcut':
          return resolve.shortcut(inline.command) ?? ''
        case 'ui':
          return resolve.ui(inline.key)
        case 'icon':
          return ''
      }
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The text of a page's blocks as they read, one line each (an item each), without its title. */
export function plainText(page: HelpPage, resolve: HelpResolver): string {
  return page.blocks
    .flatMap((block) => ('items' in block ? block.items : [block.inlines]))
    .map((inlines) => inlineText(inlines, resolve))
    .join('\n')
}
