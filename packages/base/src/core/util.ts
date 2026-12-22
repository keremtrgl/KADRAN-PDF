// Small helpers shared by the main process, the preload and the renderer.
// Pure: no Node, DOM or Electron imports.

/**
 * Canonical form of a Windows path for comparing two spellings of one file:
 * backslash separators, '.' and '..' resolved, lower case. Not for display or
 * file access.
 */
export function pathKey(path: string): string {
  const unified = path.replace(/\//g, '\\')
  const unc = unified.startsWith('\\\\')
  const parts: string[] = []
  // '..' never climbs above the drive ('C:') or the UNC server and share.
  let rootLength = unc ? 2 : 0
  for (const part of unified.split('\\')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length > rootLength) parts.pop()
      continue
    }
    if (!unc && parts.length === 0 && /^[a-z]:$/i.test(part)) rootLength = 1
    parts.push(part)
  }
  const prefix = unc ? '\\\\' : unified.startsWith('\\') ? '\\' : ''
  return (prefix + parts.join('\\')).toLowerCase()
}

/** True for a plain object (not null, not an array). */
export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** An error's message, or any other thrown value as text. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * True for an absolute path on a drive letter (`C:\...`). Everything else is
 * not: relative paths, UNC shares (`\\server\share`, `//server/share`) and
 * device paths (`\\?\`, `\\.\`).
 */
export function isLocalDrivePath(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path)
}
