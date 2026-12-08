// Makes the Store package (dist/*.appx) from out/, after `electron-vite build`.
// electron-builder would download its own copy of makeappx and makepri
// (the winCodeSign archive, from GitHub) unless it is pointed at a Windows
// SDK; this points it at the newest one installed here, so nothing is
// downloaded. Its sample tile images are not used either: resources/appx
// has all of them. Unsigned (the Store signs it); extra arguments are passed on.
//   node scripts/build-appx.mjs
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { windowsSdkBin } from './windows-sdk.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const kit = windowsSdkBin(['makeappx.exe', 'makepri.exe'])
if (!kit) {
  console.error('makeappx.exe and makepri.exe not found: install the Windows 10/11 SDK (nothing is downloaded instead)')
  process.exit(1)
}
console.log(`Windows SDK: ${kit}`)

const cli = join(root, 'node_modules', 'electron-builder', 'cli.js')
const child = spawn(process.execPath, [cli, '--win', 'appx', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  windowsHide: true,
  env: { ...process.env, ELECTRON_BUILDER_WINDOWS_KITS_PATH: kit }
})
child.on('error', (e) => {
  console.error(`electron-builder could not start: ${e.message}`)
  process.exit(1)
})
child.on('close', (code) => process.exit(code ?? 1))
