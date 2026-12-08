// The text file a document's text is saved as. Pure: no DOM.
import { withBom } from '../annot/exportNotes'

/**
 * The texts of some pages as one file: UTF-8 after a BOM, lines that end in
 * CRLF (Notepad reads both right), and a form feed between two pages, as
 * pdftotext writes it [KS-2].
 */
export function textFileBytes(pages: string[]): Uint8Array {
  return withBom(pages.map((text) => text.replace(/\r?\n/g, '\r\n')).join('\f'))
}
