import { chmodSync, lstatSync, readdirSync, realpathSync, rmdirSync, unlinkSync, type Dirent } from 'node:fs'
import * as fsp from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

/**
 * Removes a folder and everything in it without ever following a link.
 *
 * `fs.rm` / `fs.rmSync` with `recursive` must not be used on the app's own
 * folders: in Electron 45 (Node 24.22) `rmSync` follows a junction inside
 * the folder and deletes the files at its other end. This walker never
 * enters a link:
 * - a folder's entries are told apart by their Dirent: a symbolic link or
 *   junction is removed as a link and never entered;
 * - `lstat` alone is not enough: a junction to a volume GUID path
 *   (`\??\Volume{…}\…`) is reported by lstat as a plain folder (its Dirent
 *   does say link). So before any folder is entered, the top one too, its
 *   real path must be its parent's real path plus its own name. One that
 *   resolves elsewhere, or cannot be resolved, is removed as a link
 *   (`rmdir`, which never touches a link's target) and not entered;
 * - files are unlinked. A path that is gone already is not an error (like `force`).
 *
 * A step that fails because the file is busy (a virus scanner, the indexer,
 * a process killed a moment ago) is tried again `retries` times, waiting
 * `delayMs`, then twice that, and so on, as `fs.rm`'s `maxRetries` does.
 */
export interface RemoveRetries {
  retries: number
  delayMs: number
}

/** The errors fs.rm also retries. */
const RETRY = new Set(['EBUSY', 'EMFILE', 'ENFILE', 'ENOTEMPTY', 'EPERM'])

function codeOf(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function sleepSync(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    const end = Date.now() + ms
    while (Date.now() < end) {
      // Waits; only where Atomics.wait is not allowed.
    }
  }
}

async function attempt(step: () => Promise<unknown>, retries: RemoveRetries, onEperm?: () => Promise<unknown>): Promise<void> {
  for (let tried = 0; ; tried++) {
    try {
      await step()
      return
    } catch (error) {
      const code = codeOf(error)
      if (code === 'ENOENT') return
      if (code === undefined || !RETRY.has(code) || tried >= retries.retries) throw error
      if (code === 'EPERM' && onEperm) await onEperm().catch(() => {})
      await sleep(retries.delayMs * (tried + 1))
    }
  }
}

function attemptSync(step: () => void, retries: RemoveRetries, onEperm?: () => void): void {
  for (let tried = 0; ; tried++) {
    try {
      step()
      return
    } catch (error) {
      const code = codeOf(error)
      if (code === 'ENOENT') return
      if (code === undefined || !RETRY.has(code) || tried >= retries.retries) throw error
      if (code === 'EPERM' && onEperm) {
        try {
          onEperm()
        } catch {
          // Tried again as it is.
        }
      }
      sleepSync(retries.delayMs * (tried + 1))
    }
  }
}

/** Removes a link itself: `unlink` (a file link or a junction), else `rmdir` (a folder link). Never its target. */
async function removeLink(path: string): Promise<void> {
  try {
    await fsp.unlink(path)
  } catch (error) {
    const code = codeOf(error)
    if (code !== 'EPERM' && code !== 'EISDIR') throw error
    await fsp.rmdir(path)
  }
}

function removeLinkSync(path: string): void {
  try {
    unlinkSync(path)
  } catch (error) {
    const code = codeOf(error)
    if (code !== 'EPERM' && code !== 'EISDIR') throw error
    rmdirSync(path)
  }
}

/** `real` is where `parent` (resolved) and `name` say it is; Windows paths compare without case. */
function isWhereItSays(real: string, realParent: string, name: string): boolean {
  return real.toLowerCase() === join(realParent, name).toLowerCase()
}

/**
 * True unless the folder's real path is its parent's real path plus its own
 * name: a reparse point lstat did not report as a link (a junction to a
 * volume GUID path, a mount point) resolves elsewhere. A path that cannot be
 * resolved counts as elsewhere.
 */
async function resolvesElsewhere(path: string): Promise<boolean> {
  try {
    // fs.promises.realpath is the native one (as realpathSync.native).
    const [real, realParent] = await Promise.all([fsp.realpath(path), fsp.realpath(dirname(path))])
    return !isWhereItSays(real, realParent, basename(path))
  } catch {
    return true
  }
}

function resolvesElsewhereSync(path: string): boolean {
  try {
    return !isWhereItSays(realpathSync.native(path), realpathSync.native(dirname(path)), basename(path))
  } catch {
    return true
  }
}

/** A folder lstat called a folder: entered only if it really is one, its links removed as links. */
async function removeFolder(path: string, retries: RemoveRetries): Promise<void> {
  if (await resolvesElsewhere(path)) {
    // Removes the link only; rmdir never touches what it points at.
    await attempt(() => fsp.rmdir(path), retries)
    return
  }
  let entries: Dirent[]
  try {
    entries = await fsp.readdir(path, { withFileTypes: true })
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return
    throw error
  }
  for (const entry of entries) {
    const child = join(path, entry.name)
    if (entry.isSymbolicLink()) await attempt(() => removeLink(child), retries)
    else await removeTree(child, retries)
  }
  await attempt(() => fsp.rmdir(path), retries)
}

function removeFolderSync(path: string, retries: RemoveRetries): void {
  if (resolvesElsewhereSync(path)) {
    attemptSync(() => rmdirSync(path), retries)
    return
  }
  let entries: Dirent[]
  try {
    entries = readdirSync(path, { withFileTypes: true })
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return
    throw error
  }
  for (const entry of entries) {
    const child = join(path, entry.name)
    if (entry.isSymbolicLink()) attemptSync(() => removeLinkSync(child), retries)
    else removeTreeSync(child, retries)
  }
  attemptSync(() => rmdirSync(path), retries)
}

export async function removeTree(path: string, retries: RemoveRetries): Promise<void> {
  let info
  try {
    info = await fsp.lstat(path)
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return
    throw error
  }
  if (info.isSymbolicLink()) {
    await attempt(() => removeLink(path), retries)
    return
  }
  if (info.isDirectory()) {
    await removeFolder(path, retries)
    return
  }
  // A read-only file refuses to go with EPERM until it is writable again.
  await attempt(() => fsp.unlink(path), retries, () => fsp.chmod(path, 0o666))
}

export function removeTreeSync(path: string, retries: RemoveRetries): void {
  let info
  try {
    info = lstatSync(path)
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return
    throw error
  }
  if (info.isSymbolicLink()) {
    attemptSync(() => removeLinkSync(path), retries)
    return
  }
  if (info.isDirectory()) {
    removeFolderSync(path, retries)
    return
  }
  attemptSync(() => unlinkSync(path), retries, () => chmodSync(path, 0o666))
}
