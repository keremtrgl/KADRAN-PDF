// One sheet of the print job as it will come out: its pages where the plan
// puts them (planSheets), drawn by the engine as they will be printed
// (renderForPrint), and the edge the printer cannot print past as a dashed
// line. The sheets are paged through one at a time. A change is drawn once
// the choices have rested a moment; what an older request brings is dropped.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { messageOf } from '@kadran/base/core/util'
import type { PrintParts } from '@kadran/pdf-engine/core/limits'
import type { EngineClient } from '@kadran/pdf-engine/ui/client'
import { IconButton } from '@kadran/ui/ui/IconButton'
import type { PrintPageSize } from '../core/printPages'
import { printableArea, type Sheet, type SheetSpec } from '../core/printSheets'

/** How long the choices rest before the sheet is drawn. */
export const PREVIEW_DELAY_MS = 150

/** The room a sheet is shown in, in CSS pixels, in a window tall enough. */
const BOX = { width: 340, height: 440 }

/** What the print dialog needs besides the preview, so that it fits the window. */
const AROUND_BOX = 272

/** The smallest the preview gets. */
const MIN_BOX_HEIGHT = 160

/** The room for a sheet in a window `windowHeight` tall: smaller in a short window, same shape. */
export function previewBox(windowHeight: number): { width: number; height: number } {
  const height = Math.max(MIN_BOX_HEIGHT, Math.min(BOX.height, windowHeight - AROUND_BOX))
  return { width: Math.round((BOX.width * height) / BOX.height), height }
}

/** The window's height, kept up to date. */
function useWindowHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)
  useEffect(() => {
    const onResize = (): void => setHeight(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return height
}

export interface PrintPreviewProps {
  docId: string
  engine: Pick<EngineClient, 'renderForPrint'>
  sheets: Sheet[]
  /** The document's page sizes, by page index. */
  sizes: PrintPageSize[]
  /** For the printable area. */
  spec: Pick<SheetSpec, 'margins'>
  parts: PrintParts
  /** Printed in black and white. */
  grey: boolean
}

export function PrintPreview({ docId, engine, sheets, sizes, spec, parts, grey }: PrintPreviewProps): React.JSX.Element {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState(0)
  // Fewer sheets than before: the last one is shown.
  const shown = Math.max(0, Math.min(chosen, sheets.length - 1))
  const sheet = sheets[shown] as Sheet | undefined
  const box = previewBox(useWindowHeight())
  const zoom = sheet ? Math.min(box.width / sheet.width, box.height / sheet.height) : 1
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const engineRef = useRef(engine)
  engineRef.current = engine

  // Everything the drawing depends on, as one value.
  const drawKey = sheet
    ? JSON.stringify([docId, parts, zoom, sheet.placements.map(({ page, rect }) => [page, rect, sizes[page]])])
    : ''
  useEffect(() => {
    if (!sheet) return
    let live = true
    const ratio = window.devicePixelRatio || 1
    const timer = setTimeout(() => {
      sheet.placements.forEach(({ page, rect }, i) => {
        const scale = (rect.width / sizes[page].width) * zoom * ratio
        engineRef.current.renderForPrint(docId, page, scale, parts).then(
          (bitmap) => {
            try {
              const canvas = canvases.current[i]
              if (live && canvas) draw(canvas, bitmap, parts)
            } finally {
              bitmap.close()
            }
          },
          (error: unknown) => {
            if (live) console.error('The print preview could not be drawn:', messageOf(error))
          }
        )
      })
    }, PREVIEW_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // drawKey stands for sheet, sizes, zoom, parts and docId.
  }, [drawKey])

  const area = sheet && printableArea(sheet, spec)
  const px = (value: number): string => `${value * zoom}px`
  return (
    <div className="print-preview" role="group" aria-label={t('printing.preview')}>
      <div className="print-preview-box" style={{ width: box.width, height: box.height }}>
        {sheet && area ? (
          <div
            className={grey ? 'print-preview-sheet print-preview-grey' : 'print-preview-sheet'}
            style={{ width: px(sheet.width), height: px(sheet.height) }}
          >
            {sheet.placements.map(({ page, rect }, i) => (
              <canvas
                key={`${shown}:${i}:${page}`}
                ref={(canvas) => {
                  canvases.current[i] = canvas
                }}
                className="print-preview-page"
                data-page={page}
                style={{ left: px(rect.x), top: px(rect.y), width: px(rect.width), height: px(rect.height) }}
              />
            ))}
            <div
              className="print-preview-margins"
              style={{ left: px(area.x), top: px(area.y), width: px(area.width), height: px(area.height) }}
            />
          </div>
        ) : (
          <p className="print-preview-empty">{t('printing.noPages')}</p>
        )}
      </div>
      <div className="print-preview-nav">
        <IconButton
          icon={ChevronLeft}
          label={t('printing.previousSheet')}
          disabled={shown === 0}
          onClick={() => setChosen(shown - 1)}
        />
        <span className="print-preview-count">
          {t('printing.sheetOf', { n: String(shown + 1), total: String(sheets.length) })}
        </span>
        <IconButton
          icon={ChevronRight}
          label={t('printing.nextSheet')}
          disabled={shown >= sheets.length - 1}
          onClick={() => setChosen(shown + 1)}
        />
      </div>
    </div>
  )
}

/** Puts a drawn page onto its canvas (drawn at the canvas's size in device pixels). */
function draw(canvas: HTMLCanvasElement, bitmap: ImageBitmap, parts: PrintParts): void {
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  canvas.dataset.parts = parts
}
