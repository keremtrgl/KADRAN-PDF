import { randomUUID } from 'node:crypto'
import { lstatSync, readdirSync, unlinkSync } from 'node:fs'
import * as fsp from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { imageSize, sniffImage } from '../shared/imageHeader'
import type { OpenImageResult, SignatureEntry } from '../shared/ipc'

export { imageSize, sniffImage }

/**
 * The user's saved signatures: PNG files in `<userData>/signatures`, one per
 * signature, named `<uuid>.png`. The folder name is fixed, so the uninstaller
 * (Plan 6, "also delete my settings and signatures") can find it.
 *
 * A signature is personal data. Files are written through a temp file and a
 * rename, so a crash never leaves half of one; a delete really removes the
 * file; nothing about them is logged. Everything the page sends is checked
 * here before the file system is touched: the bytes must be a PNG within the
 * byte and pixel limits, and an id must be a UUID, which is all a path is
 * ever built from.
 *
 * No error leaves this module: a failure is answered with a plain result
 * (null, false), so no message with a path (and the Windows user name in it)
 * ever reaches the page.
 *
 * Also here: reading an image file the user picked (`readImageFile`), with
 * the same limits, so a huge or malicious file never reaches the page.
 */

export const SIGNATURES_DIR = 'signatures'
export const MAX_SIGNATURES = 20
export const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024
/**
 * At most this many pixels (40 MP): a small file can claim a huge image
 * (a decompression bomb), which would take the page's memory when decoded.
 */
export const MAX_SIGNATURE_IMAGE_PIXELS = 40_000_000
/** A signature's longest side, in pixels, at most; the page makes them 1200 px at most. */
export const MAX_SIGNATURE_SIDE = 2400

const ID = /^[0-9a-f-]{36}$/
const FILE = /^([0-9a-f-]{36})\.png$/
/** The temp file of a signature being written (`addSignature`). */
const TEMP_FILE = /^[0-9a-f-]{36}\.png\.tmp$/

let dir: string | null = null

/**
 * Where the signatures live from now on: `<userData>/signatures`. Nothing is
 * created. Temp files left by a write a crash cut short (half a signature)
 * are removed: only files named `<uuid>.png.tmp` in that folder.
 */
export function initSignatures(userData: string): void {
  const base = resolve(userData, SIGNATURES_DIR)
  dir = base
  let names: string[]
  try {
    names = readdirSync(base)
  } catch {
    // No folder yet (or none that can be read): nothing left over.
    return
  }
  for (const name of names) {
    if (!TEMP_FILE.test(name)) continue
    const path = resolve(base, name)
    try {
      if (dirname(path) === base && lstatSync(path).isFile()) unlinkSync(path)
    } catch {
      // Best effort: tried again at the next start.
    }
  }
}

function folder(): string {
  if (dir === null) throw new Error('initSignatures must be called first')
  return dir
}

/** The file of signature `id`; null unless `id` is a signature id and the path stays in the folder. */
function signaturePath(id: unknown): string | null {
  if (typeof id !== 'string' || !ID.test(id)) return null
  const base = folder()
  const path = resolve(base, `${id}.png`)
  return dirname(path) === base ? path : null
}

/** True when the image's header gives a size of at least one pixel and at most `maxPixels`. */
function sizeOk(size: { width: number; height: number }, maxPixels = MAX_SIGNATURE_IMAGE_PIXELS): boolean {
  return size.width > 0 && size.height > 0 && size.width * size.height <= maxPixels
}

/** True for bytes that may be stored as a signature. */
function validSignature(png: unknown): png is Uint8Array {
  if (!(png instanceof Uint8Array) || png.length === 0 || png.length > MAX_SIGNATURE_BYTES) return false
  if (sniffImage(png) !== 'png') return false
  const size = imageSize(png)
  return size !== null && sizeOk(size) && Math.max(size.width, size.height) <= MAX_SIGNATURE_SIDE
}

/** A copy that owns its memory (a Buffer may be a view of a larger pool, all of which IPC would send). */
const own = (bytes: Uint8Array): Uint8Array => new Uint8Array(bytes)

/**
 * Reads at most `max` bytes of a file (one more, to tell a larger file):
 * 'too-large' when it has more, null when it cannot be read (not a file,
 * say). Never reads a file whole that grew after it was looked at.
 */
export async function readBounded(path: string, max: number): Promise<Uint8Array | 'too-large' | null> {
  let handle: fsp.FileHandle
  try {
    handle = await fsp.open(path, 'r')
  } catch {
    return null
  }
  try {
    const info = await handle.stat()
    if (!info.isFile()) return null
    if (info.size > max) return 'too-large'
    // One byte more than the file had, to see whether it grew meanwhile.
    const buffer = new Uint8Array(info.size + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length)
      if (bytesRead === 0) break
      length += bytesRead
    }
    // It grew: too large now, or changing under us (not read as half of it).
    if (length === buffer.length) return info.size + 1 > max ? 'too-large' : null
    return length === buffer.length - 1 ? buffer.subarray(0, length).slice() : null
  } catch {
    return null
  } finally {
    await handle.close().catch(() => {})
  }
}

/**
 * The signature files with their times, the newest first; files that are
 * not signatures are left out. Null when the folder cannot be read.
 */
async function stored(): Promise<{ id: string; path: string; createdAt: number }[] | null> {
  let names: string[]
  try {
    names = await fsp.readdir(folder())
  } catch (error) {
    return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT' ? [] : null
  }
  const found: { id: string; path: string; createdAt: number }[] = []
  for (const name of names) {
    const id = FILE.exec(name)?.[1]
    const path = id === undefined ? null : signaturePath(id)
    if (id === undefined || path === null) continue
    try {
      const info = await fsp.stat(path)
      if (info.isFile() && info.size > 0 && info.size <= MAX_SIGNATURE_BYTES) found.push({ id, path, createdAt: info.mtimeMs })
    } catch {
      // Gone meanwhile.
    }
  }
  // The newest first; the same time (never written so) by id, so the order is stable.
  return found.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1))
}

/** Adds and deletes one after another, so the count limit holds for adds at once. */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => {})
  return run
}

/**
 * The saved signatures, the newest first (at most MAX_SIGNATURES). Files
 * that are not valid ones, or cannot be read, are left out. Null when the
 * folder cannot be read.
 */
export async function listSignatures(): Promise<SignatureEntry[] | null> {
  const files = await stored()
  if (files === null) return null
  const entries: SignatureEntry[] = []
  for (const { id, path, createdAt } of files) {
    if (entries.length >= MAX_SIGNATURES) break
    const png = await readBounded(path, MAX_SIGNATURE_BYTES)
    if (png instanceof Uint8Array && validSignature(png)) entries.push({ id, png, createdAt })
  }
  return entries
}

/**
 * Saves `png` as a new signature. Null when it is not a valid PNG within the
 * limits, when MAX_SIGNATURES are saved already, or when it could not be
 * written (nothing is left behind then).
 */
export function addSignature(png: unknown): Promise<SignatureEntry | null> {
  if (!validSignature(png)) return Promise.resolve(null)
  const bytes = own(png)
  return serial(async () => {
    const existing = await stored()
    if (existing === null || existing.length >= MAX_SIGNATURES) return null
    const id = randomUUID()
    const path = signaturePath(id)
    if (path === null) return null
    // Later than every other one, so the newest is listed first even when the clock went back.
    const createdAt = Math.max(Date.now(), ...existing.map((s) => Math.floor(s.createdAt) + 1))
    const temp = join(folder(), `${id}.png.tmp`)
    try {
      await fsp.mkdir(folder(), { recursive: true })
      const handle = await fsp.open(temp, 'wx')
      try {
        await handle.writeFile(bytes)
        await handle.sync()
      } finally {
        await handle.close()
      }
      await fsp.utimes(temp, createdAt / 1000, createdAt / 1000)
      await fsp.rename(temp, path)
    } catch {
      await fsp.rm(temp, { force: true }).catch(() => {})
      return null
    }
    return { id, png: bytes, createdAt }
  })
}

/**
 * Removes signature `id`'s file. True when it is gone (also when it was
 * gone already); false for an id that is not a signature id (nothing is
 * touched) or a file that could not be removed.
 */
export function deleteSignature(id: unknown): Promise<boolean> {
  const path = signaturePath(id)
  if (path === null) return Promise.resolve(false)
  return serial(async () => {
    try {
      await fsp.unlink(path)
      return true
    } catch (error) {
      return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
    }
  })
}

/**
 * Reads an image file the user picked: a PNG or JPEG (told by its bytes) of
 * at most `maxBytes` (MAX_IMAGE_BYTES unless given; checked before it is
 * read, and never more read) and `maxPixels` (MAX_SIGNATURE_IMAGE_PIXELS
 * unless given; as its header claims). Only the file's name goes back, never its path.
 */
export async function readImageFile(
  path: string,
  limits: { maxBytes?: number; maxPixels?: number } = {}
): Promise<OpenImageResult> {
  const bytes = await readBounded(path, limits.maxBytes ?? MAX_IMAGE_BYTES)
  if (bytes === null) return { ok: false, reason: 'read-failed' }
  if (bytes === 'too-large') return { ok: false, reason: 'too-large' }
  const size = sniffImage(bytes) === null ? null : imageSize(bytes)
  if (size === null || size.width <= 0 || size.height <= 0) return { ok: false, reason: 'unsupported' }
  if (!sizeOk(size, limits.maxPixels)) return { ok: false, reason: 'too-large' }
  return { ok: true, name: basename(path), bytes }
}
