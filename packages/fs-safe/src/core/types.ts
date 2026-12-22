/**
 * A file's identity on disk, taken when it is read or saved. A save to the
 * same path is refused while the file on disk no longer matches it.
 */
export interface FileStamp {
  size: number
  mtimeMs: number
  /** The file index (inode), as a decimal string: a file replaced by another one has a new one. */
  ino: string
}

/**
 * Why a save failed. 'changed-on-disk': another program changed (or removed)
 * the file since it was read; 'read-only': the file is marked read-only;
 * 'locked': the file could not be replaced, because another program has it
 * open or because replacing it is not permitted (Windows reports both the
 * same way), so the message must cover both; 'no-permission': the folder
 * cannot be written to; 'disk-full': no space left. 'not-allowed': the path
 * is not writable for the page (see Api.saveFile).
 */
export type SaveErrorCode =
  | 'not-allowed'
  | 'changed-on-disk'
  | 'read-only'
  | 'locked'
  | 'no-permission'
  | 'disk-full'
  | 'failed'

/**
 * A save's outcome. `path` is set only by a save with `ifExists: 'suffix'`:
 * the path written, which may be the target with a number added.
 */
export type SaveResult = { ok: true; stamp: FileStamp; path?: string } | { ok: false; code: SaveErrorCode }
