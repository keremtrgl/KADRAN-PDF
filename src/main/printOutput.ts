/**
 * The file a printer that writes one (Microsoft Print to PDF, the XPS
 * writer) is given, asked for by main over the app's window (print.ts). The
 * driver writes straight to it: chosen over the open document, the user's
 * PDF would become a picture of its pages, or a broken file when the job
 * fails midway. So, as for every export (exportTargetRefused), a document the
 * program has open or opened before, by any name for it, is refused: the
 * user is told why and asked again. The name suggested is the document's
 * own with a word added (print.fileName), never the document's.
 */

/** Characters a Windows file name cannot hold. */
const NOT_IN_NAME = /[<>:"/\\|?*\u0000-\u001f]/g

/** The suggested file name: `pattern` ("{{name}} - printed") around the document's name, as a file of `type`. */
export function outputName(title: string, type: 'pdf' | 'oxps', pattern: string): string {
  const stem = title.replace(/\.pdf$/i, '').replace(NOT_IN_NAME, '_').trim() || 'document'
  const name = pattern.includes('{{name}}') ? pattern.split('{{name}}').join(stem) : stem
  return `${name.replace(NOT_IN_NAME, '_').trim()}.${type}`
}

export interface OutputChoice {
  /** The name the first dialog starts on. */
  suggested: string
  /** The save dialog, starting on `defaultPath`: the path chosen, or null. */
  show(defaultPath: string): Promise<string | null>
  /** True when the path is a document the program has open or opened (exportTargetRefused). */
  refused(path: string): Promise<boolean>
  /** Tells the user the path was refused (the export refusal's text). */
  warn(): Promise<void>
}

/** The path chosen that is not refused, or null when the user cancelled. A failed check counts as a refusal. */
export async function chooseOutputFile(choice: OutputChoice): Promise<string | null> {
  let start = choice.suggested
  for (;;) {
    const path = await choice.show(start)
    if (path === null) return null
    const refused = await choice.refused(path).catch(() => true)
    if (!refused) return path
    await choice.warn()
    start = path
  }
}
