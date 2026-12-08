// Placing a signature or an image stamp: while the signature or image tool
// has an image waiting (`pendingImage`), a see-through copy of it follows
// the pointer over the page, and a click makes a stamp of it there (centred
// on the click, kept on the page). The new stamp is then selected with the
// select tool, so it can be moved and resized at once.
import { useEffect, useRef, useState } from 'react'
import type { Box, EditOp, PageSize, Point, Rotation } from '../engine/types'
import { fromView, layerStyle, viewTransform } from '../viewer/textGeometry'
import type { EditContextValue } from './EditContext'
import { sendEdit } from './gestures'
import { fitStampRect, placeOnPage } from './imageTools'
import { useTools, type PendingImage } from './toolState'

/** How wide a new stamp is at most, in points: a signature is small, a picture may be larger. */
export const MAX_STAMP_WIDTH_PT = { signature: 150, image: 300 } as const

// One object URL for the image waiting, shared by the pages that show it;
// revoked when another image (or none) is waiting.
let preview: { image: PendingImage; url: string } | null = null
function previewUrl(image: PendingImage): string {
  if (preview?.image !== image) {
    if (preview) URL.revokeObjectURL(preview.url)
    const type = image.bytes[0] === 0xff ? 'image/jpeg' : 'image/png'
    preview = { image, url: URL.createObjectURL(new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type })) }
  }
  return preview.url
}
useTools.subscribe((s) => {
  if (preview && s.pendingImage !== preview.image) {
    URL.revokeObjectURL(preview.url)
    preview = null
  }
})

export interface StampToolProps {
  ctx: EditContextValue
  docId: string
  page: number
  scale: number
  rotation: Rotation
  size: PageSize
  /** The page's box on screen, in CSS pixels. */
  box: { width: number; height: number }
  image: PendingImage
  kind: 'signature' | 'image'
}

export function StampTool({ ctx, docId, page, scale, rotation, size, box, image, kind }: StampToolProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Box | null>(null)
  const pressed = useRef(false)
  // A stamp on its way: no second one until it is answered.
  const placing = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  /** The stamp's box for a pointer at client (x, y). */
  const boxAt = (clientX: number, clientY: number): Box | null => {
    const el = ref.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    const p = fromView(viewTransform(scale, rotation), box, clientX - r.left, clientY - r.top)
    const center: Point = [p.x, p.y]
    return placeOnPage(fitStampRect(center, image.width, image.height, MAX_STAMP_WIDTH_PT[kind]), size)
  }

  const place = (rect: Box): void => {
    if (placing.current || ctx.model.store.getState().docs[docId]?.saving) return
    placing.current = true
    const tool = kind
    const op: EditOp = { type: 'create', page, spec: { kind: 'stamp', rect, image: image.bytes }, author: ctx.author, at: Date.now() }
    void sendEdit(ctx, docId, op).then((outcome) => {
      placing.current = false
      if (!outcome.ok || outcome.result.created.length === 0) return
      const tools = useTools.getState()
      // The user went on to another tool meanwhile: that one stays.
      if (tools.tool !== tool) return
      tools.setTool('select')
      useTools.getState().select({ docId, page, id: outcome.result.created[0] })
    })
  }

  const t = viewTransform(scale, rotation)
  return (
    <div
      ref={ref}
      data-stamp-tool=""
      data-annot-ui=""
      data-annots-ready=""
      className="capture-surface stamp-tool"
      style={{ position: 'absolute', inset: 0, touchAction: 'none', cursor: 'copy' }}
      onPointerMove={(e) => setHover(boxAt(e.clientX, e.clientY))}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        // No text selection and no focus change from this press.
        e.preventDefault()
        pressed.current = true
      }}
      onPointerUp={(e) => {
        if (!pressed.current || e.button !== 0) return
        pressed.current = false
        const rect = boxAt(e.clientX, e.clientY)
        if (rect && alive.current) place(rect)
      }}
    >
      {hover && (
        <div style={{ position: 'absolute', pointerEvents: 'none', ...layerStyle(t) }}>
          <img
            data-stamp-preview=""
            alt=""
            draggable={false}
            src={previewUrl(image)}
            className="stamp-preview"
            style={{ position: 'absolute', left: hover[0], top: hover[1], width: hover[2] - hover[0], height: hover[3] - hover[1] }}
          />
        </div>
      )}
    </div>
  )
}
