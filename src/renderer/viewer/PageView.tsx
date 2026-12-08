// One page: a box of the page's size on screen with a canvas that is filled
// once the page's bitmap arrives, and on top of it the search highlights,
// the page's selectable text, the annotation layer (the selected annotation's
// frame), the form fields to fill in and its links.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnnotationLayer } from '../annot/AnnotationLayer'
import { createDrawnSignal } from '../annot/DrawTool'
import { FormLayer } from '../forms/FormLayer'
import type { LinkItem, PageChar, PageSize, Rotation } from '../engine/types'
import type { Match } from '../search/find'
import type { PageRect } from './layout'
import type { RenderQueue } from './renderQueue'
import { HighlightLayer, LinkLayer, TextLayer } from './TextLayer'

export interface PageViewProps {
  docId: string
  rect: PageRect
  /** The zoom of the page; 1 is 100%. */
  scale: number
  /** Engine scale to render at: bitmap pixels per PDF point. */
  renderScale: number
  rotation: Rotation
  /** The page's revision (docModel's `pageRev`): a new one redraws the page. */
  rev: number
  /**
   * The page's version ("epoch:rev"), which its annotations and form fields
   * are loaded by (the annotation and form layers of Task 8).
   */
  version: string
  /**
   * The document's layout revision (docModel's `allRev`): a new one means the
   * pages may have moved, so the text and links are loaded again.
   */
  layoutRev: number
  /** Called with the revision whenever the page's bitmap of it was drawn. */
  onRendered?(rev: number): void
  /** True while the page is in the viewport, false while it is only kept ready next to it. */
  visible: boolean
  /** False when the text cannot be selected (copying is not permitted, and no markup tool is in use). */
  selectable: boolean
  /** True while a markup tool is in use: presses go through the links to the text. */
  marking?: boolean
  /** Where the page gets its bitmap, text and links from. */
  renders: RenderQueue
  /** Called with the 0-based page an internal link points to. */
  onGoto(page: number): void
  /** The search matches on this page. */
  matches?: Match[]
  /** The current search match when it is on this page. */
  activeMatch?: Match | null
  /** The sentence read aloud, when it is on this page. */
  speech?: Match[]
  /**
   * The annotation layer: annotations can be selected and changed. Left out
   * in presentation mode, where the page only shows.
   */
  annotations?: { canAnnotate: boolean; size: PageSize }
  /**
   * The form layer, for a page that has form fields (left out in
   * presentation mode). `focusEdge`, `onFocused` and `onTabOut` are the
   * viewer's Tab between pages (see FormLayer).
   */
  forms?: {
    canFill: boolean
    /** False while a tool other than select is in use. */
    interactive: boolean
    focusEdge: 'first' | 'last' | null
    onFocused(found: boolean): void
    onTabOut(page: number, dir: 1 | -1): boolean
  }
}

/** What lies on top of the canvas, and the page it belongs to. */
interface Overlay {
  key: string
  chars: PageChar[]
  links: LinkItem[]
}

const NO_CHARS: PageChar[] = []
const NO_LINKS: LinkItem[] = []
const NO_MATCHES: Match[] = []

export function PageView({
  docId,
  rect,
  scale,
  renderScale,
  rotation,
  rev,
  version,
  layoutRev,
  onRendered,
  visible,
  selectable,
  marking = false,
  renders,
  onGoto,
  matches = NO_MATCHES,
  activeMatch = null,
  speech = NO_MATCHES,
  annotations,
  forms
}: PageViewProps): React.JSX.Element {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const page = rect.index
  const overlayKey = `${docId}:${page}:${layoutRev}`
  const [overlay, setOverlay] = useState<Overlay>({ key: overlayKey, chars: NO_CHARS, links: NO_LINKS })
  // Read by the render queue when it picks its next request.
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  const onRenderedRef = useRef(onRendered)
  onRenderedRef.current = onRendered
  const urgent = useCallback((): boolean => visibleRef.current, [])
  // What the canvas shows, for the drawing tools only (setting it renders nothing else).
  const [drawn] = useState(createDrawnSignal)

  useEffect(() => {
    // Leaving the screen, changing the zoom or an edit of the page (a new
    // revision) cancels the request. The canvas keeps its last picture
    // meanwhile; CSS stretches it to the new size.
    const controller = new AbortController()
    renders.request({ docId, page, rev, scale: renderScale, rotation }, controller.signal, () => visibleRef.current).then(
      (bmp) => {
        const canvas = canvasRef.current
        if (!canvas || controller.signal.aborted) return
        canvas.width = bmp.width
        canvas.height = bmp.height
        canvas.getContext('2d')?.drawImage(bmp, 0, 0)
        canvas.dataset.rendered = 'true'
        // The revision on screen, for tests that wait for an edit to show.
        if (rootRef.current) rootRef.current.dataset.rev = String(rev)
        drawn.drawn(rev)
        onRenderedRef.current?.(rev)
      },
      (error: unknown) => {
        // Cancelled: nothing to say. Anything else leaves the box blank.
        if (controller.signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
        drawn.failed()
        console.error(`Page ${page + 1} could not be rendered:`, error)
      }
    )
    return () => controller.abort()
  }, [docId, page, rev, renderScale, rotation, renders, drawn])

  // Text and links are in page space, so they are loaded once per page and
  // survive zooming and turning. They wait behind the renders of the pages in
  // view; leaving cancels them, and an answer that arrives after the page is
  // gone is ignored.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const key = `${docId}:${page}:${layoutRev}`
    const urgent = (): boolean => visibleRef.current
    const failed = (what: string) => (error: unknown) => {
      if (signal.aborted || (error as { name?: unknown } | null)?.name === 'AbortError') return
      console.error(`The ${what} of page ${page + 1} could not be loaded:`, error)
    }
    renders.chars(docId, page, signal, urgent).then((chars) => {
      if (!signal.aborted) setOverlay((old) => ({ key, chars, links: old.key === key ? old.links : NO_LINKS }))
    }, failed('text'))
    renders.links(docId, page, signal, urgent).then((links) => {
      if (!signal.aborted) setOverlay((old) => ({ key, links, chars: old.key === key ? old.chars : NO_CHARS }))
    }, failed('links'))
    return () => controller.abort()
  }, [docId, page, layoutRev, renders])

  // What was loaded for another page is never shown on this one.
  const current = overlay.key === overlayKey
  return (
    <div
      ref={rootRef}
      // A screen reader says which page its text, links and fields are on.
      role="group"
      aria-label={t('viewer.page', { page: page + 1 })}
      data-page={page}
      // What tests need to find a point of the page on screen (pagePoint):
      // the zoom without PX_PER_POINT, and the view rotation.
      data-scale={scale}
      data-rotation={rotation}
      // In the viewport, or only kept ready next to it (tests wait for it).
      data-in-view={visible ? '' : undefined}
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        // The colour of a page not drawn yet in a reading mode; print preview never sees it.
        background: 'var(--reading-page-bg, var(--page-bg))',
        boxShadow: 'var(--page-shadow)'
      }}
    >
      <canvas ref={canvasRef} className="page-canvas" style={{ display: 'block', width: '100%', height: '100%' }} />
      {matches.length > 0 && <HighlightLayer matches={matches} active={activeMatch} scale={scale} rotation={rotation} />}
      {speech.length > 0 && <HighlightLayer kind="speech" matches={speech} active={null} scale={scale} rotation={rotation} />}
      <TextLayer chars={current ? overlay.chars : NO_CHARS} scale={scale} rotation={rotation} selectable={selectable} />
      {annotations && (
        <AnnotationLayer
          docId={docId}
          page={page}
          version={version}
          scale={scale}
          rotation={rotation}
          size={annotations.size}
          box={rect}
          rootRef={rootRef}
          canAnnotate={annotations.canAnnotate}
          visible={visible}
          urgent={urgent}
          drawn={drawn}
        />
      )}
      {forms && (
        <FormLayer
          docId={docId}
          page={page}
          version={version}
          scale={scale}
          rotation={rotation}
          canFill={forms.canFill}
          interactive={forms.interactive}
          visible={visible}
          urgent={urgent}
          focusEdge={forms.focusEdge}
          onFocused={forms.onFocused}
          onTabOut={(dir) => forms.onTabOut(page, dir)}
        />
      )}
      <LinkLayer links={current ? overlay.links : NO_LINKS} scale={scale} rotation={rotation} onGoto={onGoto} inert={marking} />
    </div>
  )
}
