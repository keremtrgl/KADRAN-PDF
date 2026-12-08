// Types of sign.mjs (for the tests and the installer build).

export interface SignConfig {
  thumbprint?: string
  pfx?: string
  password?: string
  timestampUrl: string
}

export interface SignDeps {
  log?: (line: string) => void
  /** The full path of signtool.exe, or null when the Windows SDK is not installed. */
  findSigntool?: (env: Record<string, string | undefined>) => string | null
  run?: (signtool: string, args: string[]) => Promise<void>
}

export function signConfig(env: Record<string, string | undefined>): SignConfig | null

export function signtoolArgs(file: string, cfg: SignConfig): string[]

export function signFile(file: string, env?: Record<string, string | undefined>, deps?: SignDeps): Promise<'signed' | 'skipped'>
