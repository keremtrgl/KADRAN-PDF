// HTML to PDF with MuPDF's own HTML layout, for the notes export. Runs in the
// engine worker (and in Node for tests); free of DOM and Node imports like
// the rest of the engine core.
//
// MuPDF lays out only what the HTML itself holds: the caller hands it text
// it has escaped, with no reference to anything outside it (no images,
// links or fonts to fetch).
import * as mupdf from 'mupdf'

/** A4 in PDF points, and the font size the layout starts from. */
const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const FONT_SIZE = 11

/** Lays `html` (UTF-8) out on A4 pages and writes them as a new PDF. */
export function htmlToPdf(html: string): Uint8Array {
  const source = mupdf.Document.openDocument(new TextEncoder().encode(html), 'text/html')
  try {
    source.layout(PAGE_WIDTH, PAGE_HEIGHT, FONT_SIZE)
    const buffer = new mupdf.Buffer()
    try {
      const writer = new mupdf.DocumentWriter(buffer, 'pdf', '')
      try {
        for (let i = 0; i < source.countPages(); i++) {
          const page = source.loadPage(i)
          try {
            const device = writer.beginPage(page.getBounds())
            page.run(device, mupdf.Matrix.identity)
            writer.endPage()
          } finally {
            page.destroy()
          }
        }
        writer.close()
      } finally {
        writer.destroy()
      }
      // A view into WASM memory: copied out before the buffer is freed.
      return buffer.asUint8Array().slice()
    } finally {
      buffer.destroy()
    }
  } finally {
    source.destroy()
  }
}
