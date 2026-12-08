// Types of windows-sdk.mjs (for the tests).

export function windowsSdkBin(
  tools: string[],
  env?: Record<string, string | undefined>,
  fs?: { readdirSync(dir: string): string[]; existsSync(path: string): boolean }
): string | null
