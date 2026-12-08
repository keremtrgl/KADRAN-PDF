// Files dropped on the window: which of them may be opened.
import type { Api } from '../shared/ipc'

/** A PDF goes by its extension; a file that only claims to be one fails to open as 'corrupt'. */
export function isPdfName(name: string): boolean {
  return name.toLowerCase().endsWith('.pdf')
}

/**
 * The paths of the dropped PDFs that the main process allowed, in drop
 * order. Other files are skipped without asking for their path; a PDF with
 * no real path, or one that is refused, is left out.
 */
export async function droppedPdfPaths(
  files: Iterable<File>,
  api: Pick<Api, 'pathForDroppedFile' | 'allowDroppedPath'>
): Promise<string[]> {
  const paths = [...files].filter((f) => isPdfName(f.name)).map((f) => api.pathForDroppedFile(f))
  const allowed = await Promise.all(
    paths.map((path) => (path === '' ? false : api.allowDroppedPath(path).catch(() => false)))
  )
  return paths.filter((_, i) => allowed[i])
}
