// The hidden print window. It takes the running job from the main process,
// draws the wanted pages with an engine worker of its own at the print
// resolution and lays them out one per sheet, each sheet exactly the size
// of its page. Then it tells the main process, which prints this window.
//
// A job straight to the printer goes another way: once the document is
// open and may be printed, the window asks for the printer's paper, plans
// the sheets (planSheets, as the preview does) and draws them one at a time,
// each a PNG of the whole paper, handed to the main process for the printer.
// At most one sheet is being drawn while the one before it is on its way.
// It shows no text and is never seen.
//
// The app's print page entry calls runPrintWindow with the host the preload
// gives it (`window.printHost`) and a way to start an engine worker: the
// worker's URL is the app's own (Vite resolves `new URL(...)` as a path).
import { messageOf } from '@kadran/base/core/util'
import type { EngineClient, EngineClientOptions } from '@kadran/pdf-engine/ui/client'
import type { PrintHostApi, PrintWindowJob } from '../core/types'
import {
  greyPixels,
  printGroups,
  printLayout,
  printScale,
  sheetMaker,
  type PrintPageSize
} from '../core/printPages'
import { expandCopies, planSheets, type Sheet } from '../core/printSheets'

/** Starts an engine client on a worker of its own. */
export type MakeEngine = (options: EngineClientOptions) => EngineClient

const DOC = 'print'

/** A size a page can be planned and drawn with. */
const usable = (size: PrintPageSize | undefined): size is PrintPageSize =>
  size !== undefined && Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0

/**
 * One sheet as a PNG of the whole paper, as it is turned, at `dpi` (lowered
 * for a sheet whose longer side would pass MAX_PRINT_SIDE pixels). Its pages
 * are drawn one after the other, each at the scale it has on the sheet.
 */
async function drawSheet(
  engine: EngineClient,
  sheet: Sheet,
  sizes: PrintPageSize[],
  dpi: number,
  { parts, color }: NonNullable<PrintWindowJob['direct']>['settings']
): Promise<Uint8Array> {
  const { scale } = printScale({ width: sheet.width, height: sheet.height }, dpi)
  const width = Math.max(1, Math.round(sheet.width * scale))
  const height = Math.max(1, Math.round(sheet.height * scale))
  const canvas = new OffscreenCanvas(width, height)
  try {
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    for (const { page, rect } of sheet.placements) {
      // The page's own /Rotate is applied by the engine; the viewer's view
      // rotation is not part of the document and is not printed.
      const bitmap = await engine.renderForPrint(DOC, page, (rect.width / sizes[page].width) * scale, parts)
      try {
        context.drawImage(bitmap, rect.x * scale, rect.y * scale, rect.width * scale, rect.height * scale)
      } finally {
        bitmap.close()
      }
    }
    if (!color) {
      const pixels = context.getImageData(0, 0, width, height)
      greyPixels(pixels.data)
      context.putImageData(pixels, 0, 0)
    }
    // PNG: lossless, so text stays as sharp as it was drawn.
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    // Gives the canvas's pixels back now rather than at some later collection.
    canvas.width = 0
    canvas.height = 0
  }
}

/** Sends the job's sheets straight to the printer; the main process ends the job. */
async function printDirect(
  host: PrintHostApi,
  engine: EngineClient,
  job: PrintWindowJob,
  pages: number[],
  sizes: PrintPageSize[]
): Promise<void> {
  const { settings, copies } = job.direct!
  if (!pages.every((page) => usable(sizes[page]))) throw new Error('A page to print has no usable size')
  const printer = await host.paper()
  // No printer, or the job was ended meanwhile: the main process has said so.
  if (!printer) return
  const planned = planSheets(pages, sizes, {
    paper: printer.paper,
    margins: printer.margins,
    orientation: settings.orientation,
    scale: settings.scale,
    perSheet: settings.perSheet,
    booklet: settings.booklet
  })
  // Copies the driver cannot make repeat the sheets (the same objects).
  const { sheets } = expandCopies(planned, copies, printer.maxCopies, printer.duplex)
  const next = sheetMaker(sheets, (sheet) => drawSheet(engine, sheet, sizes, job.dpi, settings))
  const total = sheets.length
  let done = 0
  host.progress(0, total)
  let onWay: Promise<boolean> | null = null
  for (const sheet of sheets) {
    // Drawn while the sheet before it is on its way to the printer.
    const png = await next(sheet)
    if (onWay) {
      if (!(await onWay)) return
      host.progress(++done, total)
    }
    onWay = host.sheet(png, sheet.landscape)
  }
  if (onWay) {
    if (!(await onWay)) return
    host.progress(++done, total)
  }
  host.ready()
}

async function prepare(host: PrintHostApi, makeEngine: MakeEngine): Promise<void> {
  const job = await host.takeJob()
  if (!job) throw new Error('There is no print job for this window')

  const engine = makeEngine({ onFailure: () => host.fail('failed') })
  const opened = await engine.open(DOC, job.bytes, job.password)
  // The password has done its work; nothing here keeps it.
  delete job.password
  if (!opened.ok) throw new Error(`The document could not be opened (${opened.reason})`)
  const { info } = opened
  // Before anything is drawn: a document that forbids printing is not printed.
  if (!info.permissions.print) {
    host.fail('not-permitted')
    return
  }
  const pages = job.pages.filter((page) => page < info.pageCount)
  if (pages.length === 0) throw new Error('None of the pages to print exists')
  if (job.direct) return printDirect(host, engine, job, pages, info.pageSizes)

  const { css, classes } = printLayout(pages.map((page) => info.pageSizes[page]))
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  // The sheets are in the document, in order, before any page is drawn.
  const images = pages.map((_page, i) => {
    const sheet = document.createElement('div')
    sheet.className = `sheet ${classes[i]}`
    const img = document.createElement('img')
    img.alt = ''
    sheet.append(img)
    document.body.append(sheet)
    return img
  })

  const scales = pages.map((page) => {
    const { scale, capped } = printScale(info.pageSizes[page], job.dpi)
    if (capped) {
      console.warn(`Page ${page + 1} is too large for ${job.dpi} dpi; drawn at ${Math.round(scale * 72)} dpi.`)
    }
    return scale
  })

  let done = 0
  const draw = async (i: number): Promise<void> => {
    const page = pages[i]
    const scale = scales[i]
    // The page's own /Rotate is applied by the engine; the viewer's view
    // rotation is not part of the document and is not printed.
    const bitmap = await engine.render(DOC, page, scale, 0)
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    let blob: Blob
    try {
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
      bitmap.close()
      // PNG: lossless, so text stays as sharp as it was drawn.
      blob = await canvas.convertToBlob({ type: 'image/png' })
    } finally {
      bitmap.close()
      // Gives the canvas's pixels back now rather than at some later collection.
      canvas.width = 0
      canvas.height = 0
    }
    const url = URL.createObjectURL(blob)
    try {
      images[i].src = url
      // Printing must not start before every image can be painted.
      await images[i].decode()
    } finally {
      // The image keeps what it loaded; the URL is not needed again.
      URL.revokeObjectURL(url)
    }
    done++
    host.progress(done, pages.length)
  }
  host.progress(0, pages.length)
  // Drawn a few at a time, by their size in pixels, so that the memory held
  // by pages being encoded stays bounded however large the pages are.
  const pixels = pages.map((page, i) => info.pageSizes[page].width * info.pageSizes[page].height * scales[i] ** 2)
  for (const group of printGroups(pixels)) await Promise.all(group.map(draw))
  host.ready()
}

/**
 * Prepares the running job in this window and hands it to the main process.
 * Without a host (the page opened anywhere but the print window) it does nothing.
 */
export function runPrintWindow(host: PrintHostApi | undefined, makeEngine: MakeEngine): void {
  if (host) {
    prepare(host, makeEngine).catch((error: unknown) => {
      console.error(`The print job could not be prepared: ${messageOf(error)}`)
      host.fail('failed')
    })
  }
}
