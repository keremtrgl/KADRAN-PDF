// The tools that draw on the page with the pointer: the pen, the eraser and
// the shapes (rectangle, ellipse, line, arrow). They take the pointer over
// the whole page (CaptureSurface) and send their edit when the pointer is
// released.
//
// The pen draws one Ink annotation per stroke. The eraser deletes, in one
// edit (one undo step), every unlocked Ink annotation its path touches. A
// shape tool draws one Square, Circle or Line annotation per drag, a square
// or a line at a multiple of 45 degrees while Shift is held.
// From the press to the release the gesture is an open edit, which a save
// or a close sends first (`commitGestures`). While a save holds the
// document a press draws nothing.
//
// What was drawn stays on screen after the release ("held") until the
// page's canvas shows the revision the edit made, so the page never
// flickers between the end of the gesture and its new picture.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { rgbToCss } from '../../shared/palette'
import { MAX_BATCH } from '../engine/ops'
import type { AnnotInfo, AnnotSpec, Box, EditOp, PageSize, Point, Rgb, Rotation } from '../engine/types'
import { pageRev, type EditOutcome } from '../state/docModel'
import { PX_PER_POINT } from '../viewer/layout'
import { layerStyle, viewTransform } from '../viewer/textGeometry'
import { CaptureSurface } from './CaptureSurface'
import { annotCaps } from './caps'
import type { EditContextValue } from './EditContext'
import { clampBox, clampPoint, viewBox } from './geometry'
import { changed, nextToken, sendEdit, setOpenGesture } from './gestures'
import { prepareStroke, strokeHits } from './ink'
import { boxFromDrag, lineFromDrag, shapeBox, shapeLine } from './shapes'
import { useTools, type ToolId } from './toolState'

/** The tools that draw a shape with a drag. */
export type ShapeToolId = Extract<ToolId, 'rect' | 'ellipse' | 'line' | 'arrow'>
/** The tools that draw on the page with the pointer. */
export type DrawToolId = Extract<ToolId, 'pen' | 'eraser'> | ShapeToolId

const SHAPE_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>(['rect', 'ellipse', 'line', 'arrow'])
const DRAW_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>(['pen', 'eraser', ...SHAPE_TOOLS])

export const isDrawTool = (tool: ToolId): tool is DrawToolId => DRAW_TOOLS.has(tool)
const isShapeTool = (tool: ToolId): tool is ShapeToolId => SHAPE_TOOLS.has(tool)

/** How far (CSS pixels) past a stroke's half width the eraser reaches. */
const ERASER_REACH_PX = 3
/** A point nearer than this (CSS pixels) to the one before is not kept while drawing. */
const MIN_STEP_PX = 0.5
/** What is held on screen goes after this long, even if the canvas never showed the edit. */
export const HOLD_MAX_MS = 3000
/** Room between a stroke and its eraser mark, in CSS pixels. */
const MARK_PAD_PX = 3

// ---------------------------------------------------------------------------
// What the page's canvas shows: PageView tells, only the drawing tools listen.

export interface Drawn {
  /** The newest revision of the page whose bitmap is on the canvas (-1 before the first). */
  rev: number
  /** Goes up whenever a render of the page failed. */
  failures: number
}

export interface DrawnSignal {
  get(): Drawn
  subscribe(fn: () => void): () => void
  drawn(rev: number): void
  failed(): void
}

/** A signal of what one page's canvas shows. Setting it renders nothing but its listeners. */
export function createDrawnSignal(): DrawnSignal {
  let value: Drawn = { rev: -1, failures: 0 }
  const listeners = new Set<() => void>()
  const set = (next: Drawn): void => {
    value = next
    for (const fn of [...listeners]) fn()
  }
  return {
    get: () => value,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    drawn: (rev) => {
      if (rev > value.rev) set({ ...value, rev })
    },
    failed: () => set({ ...value, failures: value.failures + 1 })
  }
}

// ---------------------------------------------------------------------------

/** A shape as it is drawn on screen (page space): `box` for a rectangle or an ellipse, `line` for a line or an arrow. */
interface ShapeView {
  kind: ShapeToolId
  box?: Box
  line?: [Point, Point]
  color: string
  width: number
}

/** What stays on screen after a gesture ended, until the canvas shows revision `until` (null: the edit is on its way). */
interface Held {
  token: number
  until: number | null
  stroke?: { points: string; color: string; width: number }
  shape?: ShapeView
  marks?: Box[]
}

interface DrawGesture {
  points: Point[]
  /** `points` as the live polyline's `points` attribute. */
  text: string
  frame: number
  color: Rgb
  width: number
  /** The strokes the eraser touched so far. */
  hits: Map<string, AnnotInfo>
  /** A shape tool: Shift was held at the last pointer event. */
  shift: boolean
}

export interface DrawToolProps {
  tool: DrawToolId
  ctx: EditContextValue
  docId: string
  page: number
  scale: number
  rotation: Rotation
  size: PageSize
  box: { width: number; height: number }
  /** The page's annotations of its current version, null until they are loaded. */
  annots: AnnotInfo[] | null
  /** Loads them now (the eraser asks on its first press). */
  load(): unknown
  drawn: DrawnSignal
}

const toText = (pts: Point[]): string => pts.map(([x, y]) => ` ${x.toFixed(2)},${y.toFixed(2)}`).join('')

/** The bounds of the points, grown by `pad`. */
function boundsOf(pts: Point[], pad: number): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of pts) {
    if (x < x0) x0 = x
    if (y < y0) y0 = y
    if (x > x1) x1 = x
    if (y > y1) y1 = y
  }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad]
}

/** The shape a drag draws (from its first point to its last), or null when it is too small for one. */
function shapeOf(tool: ShapeToolId, g: DrawGesture, size: PageSize): ShapeView | null {
  const a = g.points[0]
  const b = g.points[g.points.length - 1]
  const color = rgbToCss(g.color)
  if (tool === 'rect' || tool === 'ellipse') {
    const box = shapeBox(boxFromDrag(a, b, g.shift), size)
    return box && { kind: tool, box, color, width: g.width }
  }
  const [from, to] = lineFromDrag(a, b, g.shift)
  const line = shapeLine(from, to, size)
  return line && { kind: tool, line, color, width: g.width }
}

/** The two arms of an open arrow head at the line's end, as a polyline's points (a preview of MuPDF's OpenArrow). */
function arrowHead([from, to]: [Point, Point], width: number): string {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
  const len = 5 * Math.max(1, width)
  const arm = (turn: number): string => {
    const a = angle + Math.PI + turn
    return `${(to[0] + len * Math.cos(a)).toFixed(2)},${(to[1] + len * Math.sin(a)).toFixed(2)}`
  }
  return `${arm(Math.PI / 6)} ${to[0].toFixed(2)},${to[1].toFixed(2)} ${arm(-Math.PI / 6)}`
}

/** A shape in the preview svg; `mark` names the data attribute tests find it by. */
function ShapeShown({ shape, mark }: { shape: ShapeView; mark: 'data-live-shape' | 'data-held-shape' }): React.JSX.Element {
  const data = { [mark]: '' }
  const paint = {
    fill: 'none',
    stroke: shape.color,
    strokeWidth: shape.width,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const
  }
  if (shape.box) {
    const [x0, y0, x1, y1] = shape.box
    // MuPDF draws the border inside the rect.
    const w = Math.max(0, x1 - x0 - shape.width)
    const h = Math.max(0, y1 - y0 - shape.width)
    return shape.kind === 'ellipse' ? (
      <ellipse {...data} {...paint} cx={(x0 + x1) / 2} cy={(y0 + y1) / 2} rx={w / 2} ry={h / 2} />
    ) : (
      <rect {...data} {...paint} x={x0 + shape.width / 2} y={y0 + shape.width / 2} width={w} height={h} />
    )
  }
  const line = shape.line!
  return (
    <g {...data}>
      <line {...paint} x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} />
      {shape.kind === 'arrow' && <polyline {...paint} points={arrowHead(line, shape.width)} />}
    </g>
  )
}

const overlap = (a: Box, b: Box): boolean => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]

/** The delete of `hits`: one op, a batch of deletes when there are more than one delete takes. */
function deleteOp(page: number, hits: AnnotInfo[]): EditOp {
  const targets = hits.map((a) => ({ page, id: a.id }))
  if (targets.length <= MAX_BATCH) return { type: 'delete', targets }
  const ops: Extract<EditOp, { type: 'delete' }>[] = []
  for (let i = 0; i < targets.length && ops.length < MAX_BATCH; i += MAX_BATCH) {
    ops.push({ type: 'delete', targets: targets.slice(i, i + MAX_BATCH) })
  }
  return { type: 'batch', ops }
}

export function DrawTool({ tool, ctx, docId, page, scale, rotation, size, box, annots, load, drawn }: DrawToolProps): React.JSX.Element {
  const [held, setHeld] = useState<Held[]>([])
  const [live, setLive] = useState<{ color: string; width: number } | null>(null)
  const [liveShape, setLiveShape] = useState<ShapeView | null>(null)
  const [marks, setMarks] = useState<AnnotInfo[]>([])
  const lineRef = useRef<SVGPolylineElement>(null)
  const gesture = useRef<DrawGesture | null>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const shown = useSyncExternalStore(drawn.subscribe, drawn.get)
  /** CSS pixels per page point at this zoom. */
  const k = scale * PX_PER_POINT
  const latest = useRef({ annots, k })
  latest.current = { annots, k }

  // What the canvas shows now replaces what was held for it.
  useEffect(() => {
    setHeld((h) => {
      const next = h.filter((x) => x.until === null || shown.rev < x.until)
      return next.length === h.length ? h : next
    })
  }, [shown.rev])
  // A render that failed will not show the edit: nothing is held for it any longer.
  useEffect(() => {
    if (shown.failures > 0) setHeld((h) => (h.some((x) => x.until !== null) ? h.filter((x) => x.until === null) : h))
  }, [shown.failures])
  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const t of pending) clearTimeout(t)
    }
  }, [])

  const drop = (token: number): void => setHeld((h) => h.filter((x) => x.token !== token))

  /** Lets go of what was held for an edit once the canvas shows it (at once when it changed nothing, at the latest after HOLD_MAX_MS). */
  const settle = (token: number, outcome: EditOutcome): void => {
    const state = ctx.model.store.getState().docs[docId]
    const until = changed(outcome) && state ? pageRev(state, page) : null
    if (until === null || drawn.get().rev >= until) {
      drop(token)
      return
    }
    setHeld((h) => h.map((x) => (x.token === token ? { ...x, until } : x)))
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      drop(token)
    }, HOLD_MAX_MS)
    timers.current.add(timer)
  }

  /** Adds the strokes the eraser path from point `from` on touches; true when any was added. */
  const erase = (g: DrawGesture, from: number): boolean => {
    const { annots: list, k: px } = latest.current
    if (!list) return false
    const path = g.points.slice(Math.max(0, from - 1))
    const pathBox = boundsOf(path, 0)
    let added = false
    for (const a of list) {
      if (a.kind !== 'ink' || !a.ink || !annotCaps(a, true).remove || g.hits.has(a.id)) continue
      const reach = a.borderWidth / 2 + ERASER_REACH_PX / px
      const grown: Box = [pathBox[0] - reach, pathBox[1] - reach, pathBox[2] + reach, pathBox[3] + reach]
      if (!overlap(a.bounds, grown)) continue
      if (a.ink.some((stroke) => strokeHits(stroke, path, reach))) {
        g.hits.set(a.id, a)
        added = true
      }
    }
    return added
  }

  // The page's annotations arrived, or changed, while erasing: the whole path is tested again.
  useEffect(() => {
    const g = gesture.current
    if (!g || tool !== 'eraser') return
    g.hits.clear()
    erase(g, 0)
    setMarks([...g.hits.values()])
  }, [annots, tool])

  const end = (): DrawGesture | null => {
    const g = gesture.current
    if (!g) return null
    gesture.current = null
    cancelAnimationFrame(g.frame)
    setOpenGesture(commitOpen, null)
    setLive(null)
    setLiveShape(null)
    setMarks([])
    return g
  }

  const commitRef = useRef<() => void>(() => {})
  commitRef.current = (): void => {
    const g = end()
    if (!g) return
    const token = nextToken()
    if (isShapeTool(tool)) {
      const shape = shapeOf(tool, g, size)
      if (!shape) return
      setHeld((h) => [...h, { token, until: null, shape }])
      const { color, width } = g
      const spec: AnnotSpec =
        shape.kind === 'rect' || shape.kind === 'ellipse'
          ? { kind: shape.kind, rect: shape.box!, color, width }
          : { kind: shape.kind, from: shape.line![0], to: shape.line![1], color, width }
      const op: EditOp = { type: 'create', page, spec, author: ctx.author, at: Date.now() }
      void sendEdit(ctx, docId, op).then((outcome) => settle(token, outcome))
      return
    }
    if (tool === 'pen') {
      const stroke = prepareStroke(g.points)
      if (stroke.length === 0) return
      setHeld((h) => [...h, { token, until: null, stroke: { points: g.text, color: rgbToCss(g.color), width: g.width } }])
      const op: EditOp = {
        type: 'create',
        page,
        spec: { kind: 'ink', strokes: [stroke], color: g.color, width: g.width },
        author: ctx.author,
        at: Date.now()
      }
      void sendEdit(ctx, docId, op).then((outcome) => settle(token, outcome))
      return
    }
    const hits = [...g.hits.values()]
    if (hits.length === 0) return
    setHeld((h) => [...h, { token, until: null, marks: hits.map((a) => a.bounds) }])
    void sendEdit(ctx, docId, deleteOp(page, hits)).then((outcome) => settle(token, outcome))
  }
  const [commitOpen] = useState(() => () => commitRef.current())

  // A gesture never outlives the tool.
  useEffect(() => () => void end(), [])

  // The live stroke's first points; the later ones are added once per frame (onMove).
  useLayoutEffect(() => {
    if (live && gesture.current) lineRef.current?.setAttribute('points', gesture.current.text)
  }, [live])

  const onStart = (p: Point, e: PointerEvent): void => {
    end()
    if (ctx.model.store.getState().docs[docId]?.saving) return
    const { colorFor, defaults } = useTools.getState()
    const first = clampPoint(p, size)
    const g: DrawGesture = {
      points: [first],
      text: toText([first]),
      frame: 0,
      color: colorFor(tool),
      width: defaults.penWidth,
      hits: new Map(),
      shift: e.shiftKey
    }
    gesture.current = g
    setOpenGesture(commitOpen, docId)
    if (tool === 'pen') setLive({ color: rgbToCss(g.color), width: g.width })
    else if (tool === 'eraser') {
      if (!latest.current.annots) load()
      else if (erase(g, 0)) setMarks([...g.hits.values()])
    }
  }

  /**
   * Adds the points to the gesture, leaving out those (but `keepLast`)
   * nearer than MIN_STEP_PX to the one before; a shape keeps only its first
   * point and the newest.
   */
  const onMove = (pts: Point[], shift: boolean, keepLast = false): void => {
    const g = gesture.current
    if (!g) return
    if (isShapeTool(tool)) {
      g.points = [g.points[0], clampPoint(pts[pts.length - 1], size)]
      g.shift = shift
      setLiveShape(shapeOf(tool, g, size))
      return
    }
    const from = g.points.length
    const step = MIN_STEP_PX / latest.current.k
    const added: Point[] = []
    for (let i = 0; i < pts.length; i++) {
      const p = clampPoint(pts[i], size)
      const q = added.length > 0 ? added[added.length - 1] : g.points[g.points.length - 1]
      if (Math.abs(p[0] - q[0]) < step && Math.abs(p[1] - q[1]) < step && !(keepLast && i === pts.length - 1)) continue
      added.push(p)
    }
    if (added.length === 0) return
    for (const p of added) g.points.push(p)
    if (tool === 'eraser') {
      if (erase(g, from)) setMarks([...g.hits.values()])
      return
    }
    g.text += toText(added)
    if (!g.frame) {
      g.frame = requestAnimationFrame(() => {
        g.frame = 0
        lineRef.current?.setAttribute('points', g.text)
      })
    }
  }

  const onEnd = (p: Point, e: PointerEvent): void => {
    if (!gesture.current) return
    onMove([p], e.shiftKey, true)
    commitRef.current()
  }

  const t = viewTransform(scale, rotation)
  const frames = [...marks.map((a) => a.bounds), ...held.flatMap((h) => h.marks ?? [])]
  const strokes = held.filter((h) => h.stroke)
  const shapes = held.filter((h) => h.shape)
  return (
    <CaptureSurface
      pageBox={box}
      scale={scale}
      rotation={rotation}
      onStart={onStart}
      onMove={(pts, e) => onMove(pts, e.shiftKey)}
      onEnd={onEnd}
      onCancel={() => void end()}
      ready={annots !== null}
    >
      {(live || liveShape || strokes.length > 0 || shapes.length > 0) && (
        <svg
          className="ink-live"
          width={size.width}
          height={size.height}
          style={{ position: 'absolute', overflow: 'visible', pointerEvents: 'none', ...layerStyle(t) }}
          aria-hidden="true"
        >
          {strokes.map((h) => (
            <polyline
              key={h.token}
              data-held-stroke=""
              points={h.stroke!.points}
              fill="none"
              stroke={h.stroke!.color}
              strokeWidth={h.stroke!.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {shapes.map((h) => (
            <ShapeShown key={h.token} mark="data-held-shape" shape={h.shape!} />
          ))}
          {liveShape && <ShapeShown mark="data-live-shape" shape={liveShape} />}
          {live && (
            <polyline
              ref={lineRef}
              data-live-stroke=""
              fill="none"
              stroke={live.color}
              strokeWidth={live.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      )}
      {frames.map((b, i) => {
        const v = viewBox(t, box, clampBox(b, size))
        return (
          <div
            key={i}
            data-erase-mark=""
            className="annot-erase-mark"
            style={{
              left: v.left - MARK_PAD_PX,
              top: v.top - MARK_PAD_PX,
              width: v.width + 2 * MARK_PAD_PX,
              height: v.height + 2 * MARK_PAD_PX
            }}
          />
        )
      })}
    </CaptureSurface>
  )
}
