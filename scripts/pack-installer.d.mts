// Types of pack-installer.mjs (for the tests).

export type PackStep =
  | {
      kind: 'app'
      title: string
      dir: string
      exe: string
      /** resources\converter\converter.exe: the build stops without it. */
      converter: string
      stale: string
      /** Build even when the folder is there (a release); otherwise only when it is missing or stale. */
      always: boolean
      build: { cmd: string; args: string[]; cwd: string }
    }
  | { kind: 'sign'; title: string; files: string[] }
  | { kind: 'run'; title: string; cmd: string; args: string[]; cwd: string; env?: Record<string, string>; creates?: string }
  | { kind: 'copy'; title: string; from: string; to: string }
  | { kind: 'inspect'; title: string; exe: string; version: string; packer: string }

export interface PackOptions {
  testHooks: boolean
  version: string
  /** The repository; this script's parent folder by default. */
  root?: string
  /** The installer to write instead of the default path. */
  out?: string
}

export interface RunDeps {
  exists(path: string): boolean
  run(
    cmd: string,
    args: string[],
    opts: { cwd: string; env?: Record<string, string>; capture?: boolean }
  ): Promise<{ code: number; stdout: string }>
  sign(file: string): Promise<'signed' | 'skipped'>
  copy(from: string, to: string): void
  mkdir(dir: string): void
  fileInfo(file: string): Promise<{ size: number; sha256: string }>
  log(line: string): void
  now(): number
}

export function installerFileName(version: string): string

export function packSteps(opts: PackOptions): PackStep[]

export function runSteps(steps: PackStep[], deps: RunDeps): Promise<void>
