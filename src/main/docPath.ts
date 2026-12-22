import { isLocalDrivePath } from '../shared/util'

/**
 * True for a path on a network share: `\\server\share\...` (or with forward
 * slashes), the server and the share named. Device paths (`\\?\`, `\\.\`)
 * are not: their "server" is `?` or `.`. Pure: no file system call, since
 * merely looking at a UNC path opens a network connection.
 */
export function isSharePath(path: string): boolean {
  return /^[\\/]{2}[^\\/?.][^\\/]*[\\/][^\\/]+[\\/][^\\/]/.test(path)
}

/**
 * True for the shape of a document's path: on a local drive or a network
 * share. Not a test of whether the page may use it: that is the allow list,
 * checked next and before any file system call (a path a PDF or the
 * renderer makes up is never on it).
 */
export function isDocumentPathShape(path: string): boolean {
  return isLocalDrivePath(path) || isSharePath(path)
}

/**
 * The drive or share a path is on (`c:`, `\\server\share`), in lower case:
 * what a dead server makes slow is every path on it. Null for any other shape.
 */
export function volumeOf(path: string): string | null {
  if (isLocalDrivePath(path)) return path.slice(0, 2).toLowerCase()
  const share = /^[\\/]{2}([^\\/?.][^\\/]*)[\\/]([^\\/]+)/.exec(path)
  return share ? `\\\\${share[1]}\\${share[2]}`.toLowerCase() : null
}
