// Finds the Windows SDK's tools on this computer (makeappx, makepri,
// signtool), so the build never downloads a copy of them.
import { existsSync, readdirSync } from 'node:fs'
import { win32 } from 'node:path'

/** 10.0.26100.0 → [10, 0, 26100, 0]; null for a folder that is not a version. */
function versionOf(name) {
  return /^\d+(\.\d+)*$/.test(name) ? name.split('.').map(Number) : null
}

function newerFirst(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (b[i] ?? 0) - (a[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * The x64 tool folder of the newest installed Windows 10/11 SDK that has
 * every file of `tools`, e.g. `C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64`;
 * null when there is none.
 */
export function windowsSdkBin(tools, env = process.env, fs = { readdirSync, existsSync }) {
  const programFiles = env['ProgramFiles(x86)'] || env['ProgramFiles'] || 'C:\\Program Files (x86)'
  const bin = win32.join(programFiles, 'Windows Kits', '10', 'bin')
  let names
  try {
    names = fs.readdirSync(bin)
  } catch {
    return null
  }
  const versions = names
    .map((name) => ({ name, version: versionOf(name) }))
    .filter((v) => v.version !== null)
    .sort((a, b) => newerFirst(a.version, b.version))
  for (const { name } of versions) {
    const dir = win32.join(bin, name, 'x64')
    if (tools.every((tool) => fs.existsSync(win32.join(dir, tool)))) return dir
  }
  return null
}
