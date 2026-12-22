import type { FileStamp } from './ipc'

/** True when both stamps are of the same, unchanged file (as a save compares them, see fs-safe). */
export const sameStamp = (a: FileStamp, b: FileStamp): boolean =>
  a.size === b.size && a.mtimeMs === b.mtimeMs && a.ino === b.ino
