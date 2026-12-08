// One sheet of the print job as it will come out: its pages where the plan
// puts them (planSheets), drawn by the engine as they will be printed
// (renderForPrint), and the edge the printer cannot print past as a dashed
// line. The sheets are paged through one at a time. A change is drawn once
// the choices have rested a moment; what an older request brings is dropped.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../shared/ui/IconButton'
import type { PrintPageSize } from '../../shared/printPages'
import { printableArea, type Sheet, type SheetSpec } from '../../shared/printSheets'
import type { PrintParts } from '../../shared/settings-schema'
import { messageOf } from '../../shared/util'
import type { EngineClient } from '../engine/client'

/** How long the choices rest before the sheet is drawn. */
export const PREVIEW_DELAY_MS = 150

/** The room a sheet is shown in, in CSS pixels. */
const BOX = { width: 340, height: 440 }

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
  const zoom = sheet ? Math.min(BOX.width / sheet.width, BOX.height / sheet.height) : 1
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
      <div className="print-preview-box" style={{ width: BOX.width, height: BOX.height }}>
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
