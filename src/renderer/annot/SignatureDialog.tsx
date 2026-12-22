// The signature dialog: the user's saved signatures (a click uses one, ×
// deletes it), and a new one (NewSignature), drawn with the mouse or a pen
// ("Draw") or taken from a picture of a signature on paper ("From image",
// its white paper made see-through). "Save and use" keeps the new one in
// the user's profile (main/signatures.ts) and hands it on to be placed. The
// settings make new signatures with NewSignature too.
//
// Also here: turning image bytes into what a stamp is made of (decoded
// upright as the file's EXIF orientation says, cropped, scaled down, and
// encoded again). The pure parts are in imageTools.ts.
import { X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { imageSize } from '../../shared/imageHeader'
import type { SignatureEntry } from '../../shared/ipc'
import { INK_COLORS, rgbToCss } from '../../shared/palette'
import { Dialog } from '../../shared/ui/Dialog'
import { cropToContent, fitInside, whiteToAlpha } from './imageTools'
import type { PendingImage } from './toolState'

/** The longest side of a signature, in pixels. */
export const MAX_SIGNATURE_PX = 1200
/** The longest side of a picture placed with the image tool, in pixels. */
export const MAX_PICTURE_PX = 2000
/** A picture of a signature is worked on at most this large, before it is cropped. */
const WORK_PX = 2400
/** As many signatures as the main process keeps (MAX_SIGNATURES there). */
export const MAX_SAVED_SIGNATURES = 20

/** The drawing area, in CSS pixels; drawn on at twice that, for a sharp signature. */
const DRAW_WIDTH = 600
const DRAW_HEIGHT = 200
const DRAW_SCALE = 2
/** The pen's width, in CSS pixels. */
const PEN_PX = 2.5
const DRAW_INKS = ['black', 'blue'] as const
type DrawInk = (typeof DRAW_INKS)[number]

// ---------------------------------------------------------------------------
// Images.

/** The image decoded upright (as its EXIF orientation says); null when it cannot be decoded. */
async function decode(bytes: Uint8Array): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), { imageOrientation: 'from-image' })
  } catch {
    return null
  }
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

async function encode(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Uint8Array | null> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9))
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}

/**
 * A picture for the image tool: upright, its longer side at most
 * MAX_PICTURE_PX, a JPEG again for a JPEG (a photo), a PNG for a PNG (its
 * transparency kept). Null when it cannot be decoded.
 */
export async function preparePicture(bytes: Uint8Array): Promise<PendingImage | null> {
  const bitmap = await decode(bytes)
  if (!bitmap) return null
  try {
    const { width, height } = fitInside(bitmap.width, bitmap.height, MAX_PICTURE_PX)
    const canvas = canvasOf(width, height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, width, height)
    const out = await encode(canvas, bytes[0] === 0xff ? 'image/jpeg' : 'image/png')
    return out ? { bytes: out, width, height } : null
  } finally {
    bitmap.close()
  }
}

/**
 * A signature from what was drawn or from a picture: white paper made
 * see-through when asked, cropped to what is left, its longer side at most
 * MAX_SIGNATURE_PX, as a PNG. 'empty' when nothing is left; null when it
 * could not be made.
 */
export async function prepareSignature(
  source: CanvasImageSource,
  width: number,
  height: number,
  removeWhite: boolean
): Promise<PendingImage | 'empty' | null> {
  const work = fitInside(width, height, WORK_PX)
  const canvas = canvasOf(work.width, work.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, work.width, work.height)
  const pixels = ctx.getImageData(0, 0, work.width, work.height)
  if (removeWhite) {
    whiteToAlpha(pixels)
    ctx.putImageData(pixels, 0, 0)
  }
  const crop = cropToContent(pixels)
  if (!crop) return 'empty'
  const [x0, y0, x1, y1] = crop
  const size = fitInside(x1 - x0, y1 - y0, MAX_SIGNATURE_PX)
  const out = canvasOf(size.width, size.height)
  const outCtx = out.getContext('2d')
  if (!outCtx) return null
  outCtx.imageSmoothingQuality = 'high'
  outCtx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, size.width, size.height)
  const bytes = await encode(out, 'image/png')
  return bytes ? { bytes, width: size.width, height: size.height } : null
}

/** A saved signature as an image to place; null when its PNG header gives no size. */
function savedImage(entry: SignatureEntry): PendingImage | null {
  const size = imageSize(entry.png)
  return size ? { bytes: entry.png, ...size } : null
}

/** Object URLs of the images, revoked when they change or the caller goes. */
export function useObjectUrls(images: readonly Uint8Array[]): string[] {
  const urls = useMemo(
    () => images.map((bytes) => URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' }))),
    [images]
  )
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls])
  return urls
}

// ---------------------------------------------------------------------------
// A new signature, drawn or taken from an image. The signature tool and the
// settings (notes and signatures) both make one with it.

type Tab = 'draw' | 'image'
type Stroke = [number, number][]

/** The message for an image file that could not be used. */
export const IMAGE_ERRORS = { 'too-large': 'image.tooLarge', unsupported: 'image.unsupported', 'read-failed': 'image.readFailed' } as const

export interface NewSignatureProps {
  /** The name of the button that takes the new signature. */
  saveLabel: string
  /** Takes the new signature; its button stays off until this is done. */
  onSave(image: PendingImage): Promise<void> | void
  onCancel(): void
}

/**
 * A new signature: drawn with the mouse or a pen ("Draw"), or taken from a
 * picture of a signature on paper ("From image", its white paper made
 * see-through), with the buttons that take it or cancel. What becomes of
 * it is `onSave`'s.
 */
export function NewSignature({ saveLabel, onSave, onCancel }: NewSignatureProps): React.JSX.Element {
  const { t } = useTranslation()
  const ids = useId()
  const [tab, setTab] = useState<Tab>('draw')
  const [ink, setInk] = useState<DrawInk>('black')
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [removeWhite, setRemoveWhite] = useState(true)
  // The picture chosen on the image tab, decoded, and the signature made of it.
  const [picture, setPicture] = useState<{ name: string; bitmap: ImageBitmap } | null>(null)
  const [fromPicture, setFromPicture] = useState<PendingImage | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<{ pointerId: number } | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // The decoded picture goes with the form, or when another one is chosen.
  useEffect(() => () => picture?.bitmap.close(), [picture])

  const previewBytes = useMemo(() => (fromPicture ? [fromPicture.bytes] : []), [fromPicture])
  const [preview] = useObjectUrls(previewBytes)

  // The strokes, drawn again whenever they or the ink change.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = rgbToCss(INK_COLORS[ink])
    ctx.fillStyle = ctx.strokeStyle
    ctx.lineWidth = PEN_PX * DRAW_SCALE
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const stroke of strokes) {
      if (stroke.length === 1) {
        const [x, y] = stroke[0]
        ctx.beginPath()
        ctx.arc(x, y, ctx.lineWidth / 2, 0, 2 * Math.PI)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      stroke.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
      ctx.stroke()
    }
  }, [strokes, ink, tab])

  // The signature made of the picture, again when "Remove white background" changes.
  useEffect(() => {
    if (!picture) return
    let current = true
    setWorking(true)
    void prepareSignature(picture.bitmap, picture.bitmap.width, picture.bitmap.height, removeWhite).then((result) => {
      if (!current || !alive.current) return
      setWorking(false)
      setFromPicture(result !== null && result !== 'empty' ? result : null)
      setProblem(result === 'empty' ? 'signature.empty' : result === null ? 'image.unsupported' : null)
    })
    return () => {
      current = false
    }
  }, [picture, removeWhite])

  /** Where a pointer event is on the drawing canvas, in its own pixels. */
  const canvasPoint = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect()
    const sx = r.width > 0 ? canvasRef.current!.width / r.width : DRAW_SCALE
    const sy = r.height > 0 ? canvasRef.current!.height / r.height : DRAW_SCALE
    return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]
  }

  const chooseImage = async (): Promise<void> => {
    setProblem(null)
    const result = await window.api.openImageFile()
    if (!alive.current) return
    if (!result.ok) {
      if (result.reason !== 'cancelled') setProblem(IMAGE_ERRORS[result.reason])
      return
    }
    const bitmap = await decode(result.bytes)
    if (!alive.current) {
      bitmap?.close()
      return
    }
    if (!bitmap) {
      setProblem('image.unsupported')
      return
    }
    setFromPicture(null)
    setPicture({ name: result.name, bitmap })
  }

  const save = async (): Promise<void> => {
    if (working) return
    setWorking(true)
    let image: PendingImage | null = null
    if (tab === 'image') image = fromPicture
    else if (canvasRef.current && strokes.length > 0) {
      const made = await prepareSignature(canvasRef.current, canvasRef.current.width, canvasRef.current.height, false)
      image = made === 'empty' ? null : made
    }
    if (!alive.current) return
    if (!image) {
      setWorking(false)
      setProblem('signature.empty')
      return
    }
    await onSave(image)
    if (alive.current) setWorking(false)
  }

  const ready = !working && (tab === 'draw' ? strokes.length > 0 : fromPicture !== null)
  const tabId = (which: Tab): string => `${ids}-${which}`

  return (
    <>
      <div className="signature-tabs" role="tablist" aria-label={t('signature.title')}>
        {(['draw', 'image'] as const).map((which) => (
          <button
            key={which}
            type="button"
            role="tab"
            id={tabId(which)}
            className="signature-tab"
            aria-selected={tab === which}
            onClick={() => {
              setTab(which)
              setProblem(null)
            }}
          >
            {t(which === 'draw' ? 'signature.draw' : 'signature.fromImage')}
          </button>
        ))}
      </div>
      <div className="signature-panel" role="tabpanel" aria-labelledby={tabId(tab)}>
        {tab === 'draw' ? (
          <>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={t('signature.canvas')}
              className="signature-canvas"
              data-signature-canvas=""
              width={DRAW_WIDTH * DRAW_SCALE}
              height={DRAW_HEIGHT * DRAW_SCALE}
              // In a narrow window the pad is smaller, in the same shape (canvasPoint measures it).
              style={{
                width: DRAW_WIDTH,
                maxWidth: '100%',
                aspectRatio: `${DRAW_WIDTH} / ${DRAW_HEIGHT}`,
                touchAction: 'none'
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.preventDefault()
                try {
                  e.currentTarget.setPointerCapture(e.pointerId)
                } catch {
                  // Not a live pointer.
                }
                drawing.current = { pointerId: e.pointerId }
                const p = canvasPoint(e)
                setStrokes((s) => [...s, [p]])
              }}
              onPointerMove={(e) => {
                if (drawing.current?.pointerId !== e.pointerId) return
                const native = e.nativeEvent
                const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
                const points = (events.length > 0 ? events : [native]).map(canvasPoint)
                setStrokes((s) => (s.length === 0 ? s : [...s.slice(0, -1), [...s[s.length - 1], ...points]]))
              }}
              onPointerUp={() => {
                drawing.current = null
              }}
              onPointerCancel={() => {
                drawing.current = null
              }}
            />
            <p className="signature-hint">{t('signature.drawHint')}</p>
            <div className="signature-row">
              <div className="annot-swatches" role="group" aria-label={t('signature.ink')}>
                {DRAW_INKS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="annot-swatch"
                    aria-label={t(`palette.${name}`)}
                    aria-pressed={ink === name}
                    style={{ background: rgbToCss(INK_COLORS[name]) }}
                    onClick={() => setInk(name)}
                  />
                ))}
              </div>
              <button type="button" className="button" disabled={strokes.length === 0} onClick={() => setStrokes([])}>
                {t('signature.clear')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="signature-row">
              <button type="button" className="button" onClick={() => void chooseImage()}>
                {t('signature.chooseImage')}
              </button>
              {/* The file's name is plain text, never markup. */}
              {picture && <span className="signature-file">{picture.name}</span>}
            </div>
            <label className="signature-check">
              <input type="checkbox" checked={removeWhite} onChange={(e) => setRemoveWhite(e.target.checked)} />
              {t('signature.removeWhite')}
            </label>
            <div className="signature-preview">{preview && <img src={preview} alt="" data-signature-preview="" />}</div>
          </>
        )}
        {problem && (
          <p className="signature-problem" role="alert">
            {t(problem)}
          </p>
        )}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={onCancel}>
          {t('signature.cancel')}
        </button>
        <button type="button" className="button button-primary" disabled={!ready} onClick={() => void save()}>
          {saveLabel}
        </button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// The dialog.

export interface SignatureDialogProps {
  /** A signature to place: a saved one, or the new one (saved first when it could be). */
  onUse(image: PendingImage): void
  onCancel(): void
  /** Shows a short message for the user, by its i18n key. */
  notify(key: string): void
}

export function SignatureDialog({ onUse, onCancel, notify }: SignatureDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [saved, setSaved] = useState<SignatureEntry[]>([])
  // Why the saved signatures could not be read, or one deleted.
  const [problem, setProblem] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    // A failure says nothing of why (the main process gives no reason, so no path reaches the page).
    window.api
      .listSignatures()
      .catch(() => null)
      .then((list) => {
        if (!alive.current) return
        if (list) setSaved(list)
        else setProblem('signature.listFailed')
      })
    return () => {
      alive.current = false
    }
  }, [])

  const thumbs = useObjectUrls(useMemo(() => saved.map((s) => s.png), [saved]))

  /** The new signature: kept in the user's profile when it can be, and placed in any case. */
  const saveAndUse = async (image: PendingImage): Promise<void> => {
    const entry = await window.api.addSignature(image.bytes).catch(() => null)
    if (!alive.current) return
    if (!entry) notify('signature.notSaved')
    onUse(image)
  }

  const remove = async (entry: SignatureEntry): Promise<void> => {
    setProblem(null)
    const deleted = await window.api.deleteSignature(entry.id).catch(() => false)
    if (!alive.current) return
    if (deleted) setSaved((list) => list.filter((s) => s.id !== entry.id))
    else setProblem('signature.deleteFailed')
  }

  return (
    <Dialog title={t('signature.title')} open onClose={onCancel}>
      <div className="signature-dialog" data-signature-dialog="">
        {saved.length > 0 && (
          <section className="signature-saved" aria-label={t('signature.saved')}>
            <h3 className="signature-heading">{t('signature.saved')}</h3>
            <ul className="signature-list">
              {saved.map((entry, i) => (
                <li key={entry.id} className="signature-item">
                  <button
                    type="button"
                    className="signature-use"
                    aria-label={t('signature.use', { n: i + 1 })}
                    onClick={() => {
                      const image = savedImage(entry)
                      if (image) onUse(image)
                    }}
                  >
                    <img src={thumbs[i]} alt="" draggable={false} />
                  </button>
                  <button
                    type="button"
                    className="signature-delete"
                    aria-label={t('signature.delete', { n: i + 1 })}
                    onClick={() => void remove(entry)}
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {saved.length >= MAX_SAVED_SIGNATURES && <p className="signature-note">{t('signature.full')}</p>}
          </section>
        )}
        {problem && (
          <p className="signature-problem" role="alert">
            {t(problem)}
          </p>
        )}
        <NewSignature saveLabel={t('signature.saveAndUse')} onSave={saveAndUse} onCancel={onCancel} />
      </div>
    </Dialog>
  )
}
