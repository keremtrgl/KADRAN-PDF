// The layers that lie on top of a page's canvas: the search highlights, the
// invisible, selectable text and the links. Both are laid out in PDF points and brought to the
// page's box by one transform (see textGeometry.ts), so they follow the zoom
// and the view rotation exactly like the canvas.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LinkItem, PageChar, Rotation } from '../engine/types'
import type { Match } from '../search/find'
import { lineCharStarts, offsetToChar, type PageRange } from '../annot/markup'
import { PX_PER_POINT } from './layout'
import { layerStyle, splitLines, viewTransform } from './textGeometry'

/** How long the "copying is not allowed" notice stays, in milliseconds. */
const NOTICE_MS = 3000

function useLayerStyle(scale: number, rotation: Rotation): React.CSSProperties {
  return useMemo(
    () => ({ position: 'absolute', width: 0, height: 0, ...layerStyle(viewTransform(scale, rotation)) }),
    [scale, rotation]
  )
}

export interface TextLayerProps {
  chars: PageChar[]
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  /** False when the document does not permit copying: the text cannot be selected. */
  selectable?: boolean
}

/** The characters each text layer on screen shows, for `selectionRanges`. */
const layerChars = new WeakMap<Element, PageChar[]>()

export function TextLayer({ chars, scale, rotation, selectable = true }: TextLayerProps): React.JSX.Element {
  const layerRef = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => splitLines(chars), [chars])
  const style = useLayerStyle(scale, rotation)

  useLayoutEffect(() => {
    const layer = layerRef.current
    if (layer) layerChars.set(layer, chars)
  }, [chars])

  // The layer's font is not the document's, so a line comes out wider or
  // narrower than the drawn one: stretch each line to the width of its box.
  useLayoutEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const spans = [...layer.querySelectorAll('span')]
    for (const span of spans) span.style.transform = ''
    // The boxes are measured on screen, where the layer is scaled and turned.
    const k = scale * PX_PER_POINT
    const turned = rotation === 90 || rotation === 270
    const natural = spans.map((span) => {
      const box = span.getBoundingClientRect()
      return (turned ? box.height : box.width) / k
    })
    spans.forEach((span, i) => {
      const width = lines[i]?.width ?? 0
      if (natural[i] > 0 && width > 0) span.style.transform = `scaleX(${width / natural[i]})`
    })
  }, [lines, scale, rotation])

  return (
    <div
      ref={layerRef}
      data-text-layer=""
      style={{ ...style, userSelect: selectable ? 'text' : 'none', cursor: selectable ? 'text' : 'default' }}
    >
      {lines.map((line, i) => (
        <Fragment key={i}>
          <span
            data-line={i}
            style={{
              position: 'absolute',
              left: line.x,
              top: line.y,
              fontSize: line.height,
              lineHeight: 1,
              fontFamily: 'sans-serif',
              whiteSpace: 'pre',
              color: 'transparent',
              transformOrigin: '0 0'
            }}
          >
            {line.text}
          </span>
          {/* The lines are placed one by one; the break is what ends the line in copied text. */}
          <br />
        </Fragment>
      ))}
    </div>
  )
}

/** The characters the text layer of page element `pageEl` shows; null when it has none on screen. */
export function pageChars(pageEl: Element): PageChar[] | null {
  const layer = pageEl.querySelector('[data-text-layer]')
  return (layer && layerChars.get(layer)) ?? null
}

/**
 * The character a boundary point of a selection stands before, in a layer
 * that shows `chars`. A point inside a line's text is turned into its
 * character; any other point (the layer itself, a <br>, a span's edge) is
 * moved to the nearest line boundary after it.
 */
function charAt(layer: Element, chars: PageChar[], starts: number[], node: Node, offset: number): number {
  const spans = layer.querySelectorAll('[data-line]')
  const span = document.createRange()
  for (const el of spans) {
    const line = Number(el.getAttribute('data-line'))
    span.selectNodeContents(el)
    const where = span.comparePoint(node, offset)
    if (where < 0) return starts[line] ?? chars.length
    if (where > 0) continue
    if (node.nodeType === Node.TEXT_NODE) return offsetToChar(chars, line, offset, starts)
    // On the span itself (or inside it but not in its text): its start or its end.
    return offset === 0 && node === el ? starts[line] : (starts[line + 1] ?? chars.length)
  }
  return chars.length
}

/** A place in a page's text: before character `char` of page `page`. */
export interface TextPoint {
  page: number
  char: number
}

/**
 * The place in a page's text of the boundary point (node, offset) of a
 * selection, or null when it is not in the text layer of a page of `root`
 * (or that layer has no characters).
 */
export function textPoint(root: HTMLElement, node: Node | null, offset: number): TextPoint | null {
  if (!node || !node.isConnected || !root.contains(node)) return null
  const el = node instanceof Element ? node : node.parentElement
  const layer = el?.closest('[data-text-layer]')
  const chars = layer && layerChars.get(layer)
  const pageEl = layer?.closest('[data-page]')
  if (!layer || !chars || chars.length === 0 || !pageEl || !root.contains(pageEl)) return null
  return {
    page: Number(pageEl.getAttribute('data-page')),
    char: charAt(layer, chars, lineCharStarts(chars), node, offset)
  }
}

/**
 * The text selected in the viewer `root`, as runs of characters per page in
 * page order. The pages are the `[data-page]` elements of the root; a page
 * whose text is not on screen has none.
 */
export function selectionRanges(sel: Selection, root: HTMLElement): PageRange[] {
  const ranges: PageRange[] = []
  if (sel.isCollapsed) return ranges
  for (let r = 0; r < sel.rangeCount; r++) {
    const range = sel.getRangeAt(r)
    if (range.collapsed) continue
    for (const pageEl of root.querySelectorAll('[data-page]')) {
      const layer = pageEl.querySelector('[data-text-layer]')
      const chars = layer && layerChars.get(layer)
      if (!layer || !chars || chars.length === 0 || !range.intersectsNode(layer)) continue
      const starts = lineCharStarts(chars)
      const start = layer.contains(range.startContainer)
        ? charAt(layer, chars, starts, range.startContainer, range.startOffset)
        : 0
      const end = layer.contains(range.endContainer)
        ? charAt(layer, chars, starts, range.endContainer, range.endOffset)
        : chars.length
      if (start < end) ranges.push({ page: Number(pageEl.getAttribute('data-page')), start, end })
    }
  }
  return ranges
}

export interface HighlightLayerProps {
  /** The search matches on this page, or the sentence read aloud. */
  matches: Match[]
  /** The current match, drawn stronger; null when it is on another page or there is none. */
  active: Match | null
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  /** What is marked: search matches (the default) or the sentence read aloud. */
  kind?: 'search' | 'speech'
}

/** The search matches of a page, or the sentence read aloud: a see-through box over each line of each. */
export function HighlightLayer({ matches, active, scale, rotation, kind = 'search' }: HighlightLayerProps): React.JSX.Element {
  const style = useLayerStyle(scale, rotation)
  const hit = kind === 'speech' ? 'speech-hit' : 'search-hit'
  return (
    <div data-highlight-layer={kind === 'speech' ? 'speech' : ''} style={{ ...style, pointerEvents: 'none' }}>
      {matches.map((match, i) =>
        match.rects.map(([x0, y0, x1, y1], j) => (
          <div
            key={`${i}:${j}`}
            {...{ [`data-${hit}`]: '' }}
            data-active={match === active ? '' : undefined}
            className={match === active ? `${hit} ${hit}-active` : hit}
            style={{ position: 'absolute', left: x0, top: y0, width: x1 - x0, height: y1 - y0, pointerEvents: 'none' }}
          />
        ))
      )}
    </div>
  )
}

/**
 * The address of a link that may be handed to the default browser, or null.
 * A PDF can carry any scheme (file:, javascript:, ms-settings:, UNC paths...);
 * only absolute http and https URLs pass.
 */
function externalUrl(uri: string | undefined): string | null {
  if (!uri) return null
  let parsed: URL
  try {
    parsed = new URL(uri)
  } catch {
    return null
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? uri : null
}

export interface LinkLayerProps {
  links: LinkItem[]
  /** The zoom of the page; 1 is 100%. */
  scale: number
  rotation: Rotation
  /** Called with the 0-based page an internal link points to. */
  onGoto(page: number): void
  /** True while a markup tool is in use: presses go through the links to the text. */
  inert?: boolean
}

export function LinkLayer({ links, scale, rotation, onGoto, inert = false }: LinkLayerProps): React.JSX.Element {
  const { t } = useTranslation()
  const style = useLayerStyle(scale, rotation)
  const items: React.JSX.Element[] = []
  links.forEach((link, i) => {
    const { page } = link
    const url = page === undefined ? externalUrl(link.uri) : null
    // A link that leads nowhere we are willing to go is not drawn at all.
    if (page === undefined && url === null) return
    const follow = (): void => {
      if (page !== undefined) onGoto(page)
      // The main process denies the window and passes the URL to the default browser.
      else if (url !== null) window.open(url)
    }
    const [x0, y0, x1, y1] = link.rect
    items.push(
      <div
        key={i}
        role="link"
        tabIndex={0}
        data-link={page !== undefined ? 'internal' : 'external'}
        // Where it leads is its name: the text under it is not part of it.
        aria-label={page !== undefined ? t('viewer.linkToPage', { page: page + 1 }) : t('viewer.linkTo', { url })}
        title={url ?? undefined}
        onClick={follow}
        onKeyDown={(e) => {
          if (e.key === 'Enter') follow()
        }}
        style={{ position: 'absolute', left: x0, top: y0, width: x1 - x0, height: y1 - y0, cursor: 'pointer' }}
      />
    )
  })
  return (
    <div data-link-layer="" style={inert ? { ...style, pointerEvents: 'none' } : style}>
      {items}
    </div>
  )
}

/** True when a range of the selection takes in some of `el`. */
function takesIn(sel: Selection, el: Node): boolean {
  for (let i = 0; i < sel.rangeCount; i++) if (sel.getRangeAt(i).intersectsNode(el)) return true
  return false
}

/**
 * For a document that does not permit copying: stops every copy of a
 * selection that takes in any of `root` (the document's viewer), and every
 * drag of text out of its pages (into another program, or the search
 * field), and says why for a moment. A copy from anywhere else (the other
 * document side by side) and text fields are left alone. Without `root`
 * every copy is stopped.
 */
export function CopyBlockedNotice({ root }: { root?: React.RefObject<HTMLElement | null> } = {}): React.JSX.Element {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const block = (e: Event): void => {
      e.preventDefault()
      setShown(true)
      clearTimeout(timer)
      timer = setTimeout(() => setShown(false), NOTICE_MS)
    }
    /** True when `node` is in the document this notice is for. */
    const ours = (node: Node | null): boolean => {
      if (!root) return true
      const el = root.current
      return el !== null && node !== null && el.contains(node)
    }
    const onCopy = (e: Event): void => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (root) {
        // What is selected takes in some of the document (also a selection
        // begun outside it); with nothing selected, the copy is where the focus is.
        const sel = document.getSelection()
        const el = root.current
        const inDocument = sel && !sel.isCollapsed ? el !== null && takesIn(sel, el) : ours(e.target as Node | null)
        if (!inDocument) return
      }
      block(e)
    }
    const onDragStart = (e: DragEvent): void => {
      // A drag of selected text starts at the text node under the pointer.
      const target = e.target as Node | null
      const el = target instanceof Element ? target : (target?.parentElement ?? null)
      if (el?.closest('[data-page]') && ours(el)) block(e)
    }
    document.addEventListener('copy', onCopy)
    document.addEventListener('dragstart', onDragStart, true)
    return () => {
      document.removeEventListener('copy', onCopy)
      document.removeEventListener('dragstart', onDragStart, true)
      clearTimeout(timer)
    }
  }, [root])

  return (
    <div
      role="status"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 24, textAlign: 'center', pointerEvents: 'none' }}
    >
      {shown && (
        <span
          style={{
            display: 'inline-block',
            padding: 'var(--space-2) var(--space-3)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            background: 'var(--surface)',
            color: 'var(--text)',
            boxShadow: 'var(--popup-shadow)',
            font: 'var(--font-size) var(--font)'
          }}
        >
          {t('viewer.copyBlocked')}
        </span>
      )}
    </div>
  )
}
