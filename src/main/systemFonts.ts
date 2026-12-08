// The Windows fonts overlay text is stamped with when Helvetica cannot draw
// it (see src/renderer/engine/overlayFont.ts). The page names a font only by
// its id: the file names are fixed here, and the folder is Windows' own.
import { promises as fs } from 'node:fs'
import { win32 } from 'node:path'
import { isOverlayFontId, type OverlayFontId } from '../shared/ipc'
import { windowsFolder } from './convert/runner'

/** The file of each font in Windows' Fonts folder; a collection's subfont is the engine's business. */
export const SYSTEM_FONT_FILES: Readonly<Record<OverlayFontId, string>> = {
  arial: 'arial.ttf',
  yahei: 'msyh.ttc',
  yugothic: 'YuGothM.ttc',
  malgun: 'malgun.ttf'
}

/** The largest font file read: the table's fonts are 1 to 20 MB; anything past this is not the font we know. */
export const MAX_FONT_BYTES = 64 * 1024 * 1024

/**
 * The bytes of font `id` from `<systemRoot>\Fonts` (`windowsFolder`: the
 * SystemRoot when it is an absolute path on a drive, else C:\Windows). Null
 * when the file is missing or cannot be read (a Windows N edition, say, or
 * a trimmed image without the CJK fonts), or is not a file of at most
 * MAX_FONT_BYTES.
 */
export async function readSystemFont(id: OverlayFontId, systemRoot: string | undefined = process.env['SystemRoot']): Promise<Uint8Array | null> {
  const path = win32.join(windowsFolder(systemRoot), 'Fonts', SYSTEM_FONT_FILES[id])
  try {
    const info = await fs.stat(path)
    if (!info.isFile() || info.size > MAX_FONT_BYTES) return null
    const bytes = await fs.readFile(path)
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  } catch {
    return null
  }
}

/** The `fonts:read` request: `id` comes from the page and must be one of the table's ids; null otherwise. */
export function fontsRead(id: unknown, systemRoot?: string): Promise<Uint8Array | null> {
  return isOverlayFontId(id) ? readSystemFont(id, systemRoot) : Promise.resolve(null)
}
