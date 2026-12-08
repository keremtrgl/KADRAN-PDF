// The signing hook. There is no code signing certificate today (the Store
// signs the MSIX itself), so this signs nothing and says so. Once there is
// one, it is switched on from the environment, with no code change:
//   KADRAN_SIGN_THUMBPRINT  a certificate in the Windows certificate store, or
//   KADRAN_SIGN_PFX         a .pfx file, with KADRAN_SIGN_PASSWORD if it has one;
//   KADRAN_SIGN_TIMESTAMP   the RFC 3161 time stamp server (default DigiCert's).
// The password is never printed.
//   node scripts/sign.mjs <file>…
import { spawn } from 'node:child_process'
import { resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { windowsSdkBin } from './windows-sdk.mjs'

const DEFAULT_TIMESTAMP = 'http://timestamp.digicert.com'

function value(env, name) {
  const v = env[name]
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

/**
 * The certificate the environment names: a thumbprint (preferred), or a pfx
 * file with its password; null when there is none.
 */
export function signConfig(env) {
  const timestampUrl = value(env, 'KADRAN_SIGN_TIMESTAMP') ?? DEFAULT_TIMESTAMP
  const thumbprint = value(env, 'KADRAN_SIGN_THUMBPRINT')
  // Copied from the certificate dialog it may carry spaces and an invisible left-to-right mark.
  if (thumbprint) return { thumbprint: thumbprint.replace(/[\s‎]/g, ''), timestampUrl }
  const pfx = value(env, 'KADRAN_SIGN_PFX')
  if (!pfx) return null
  const password = env['KADRAN_SIGN_PASSWORD']
  return password ? { pfx, password, timestampUrl } : { pfx, timestampUrl }
}

/** signtool's arguments that sign `file` with SHA-256 and an RFC 3161 time stamp. */
export function signtoolArgs(file, cfg) {
  const cert = cfg.thumbprint ? ['/sha1', cfg.thumbprint] : ['/f', cfg.pfx, ...(cfg.password ? ['/p', cfg.password] : [])]
  return ['sign', '/fd', 'SHA256', '/tr', cfg.timestampUrl, '/td', 'SHA256', ...cert, file]
}

/** The Windows SDK's signtool.exe on this computer, or null. */
function findSigntool(env) {
  const dir = windowsSdkBin(['signtool.exe'], env)
  return dir && win32.join(dir, 'signtool.exe')
}

/** Runs signtool hidden, without a shell; its own output is shown, the arguments never are. */
function runSigntool(signtool, args) {
  return new Promise((done, fail) => {
    const child = spawn(signtool, args, { shell: false, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] })
    child.on('error', (e) => fail(new Error(`signtool could not start: ${e.code ?? 'error'}`)))
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(`signtool exited with code ${code}`))))
  })
}

/**
 * Signs `file` with the certificate the environment names: 'skipped' (and a
 * line saying so) when there is none, 'signed' after the Windows SDK's
 * signtool signed it. Rejects when signtool is missing or fails.
 */
export async function signFile(file, env = process.env, deps = {}) {
  const log = deps.log ?? console.log
  const cfg = signConfig(env)
  if (!cfg) {
    log(`${file}: imzalanmadı: sertifika yok (not signed: no certificate)`)
    return 'skipped'
  }
  const signtool = (deps.findSigntool ?? findSigntool)(env)
  if (!signtool) throw new Error('signtool.exe not found: install the Windows 10/11 SDK')
  log(`${file}: signing with ${cfg.thumbprint ? `certificate ${cfg.thumbprint}` : cfg.pfx}`)
  try {
    await (deps.run ?? runSigntool)(signtool, signtoolArgs(file, cfg))
  } catch (e) {
    throw new Error(`${file}: not signed: ${e instanceof Error ? e.message : 'signtool failed'}`)
  }
  return 'signed'
}

const isMain = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()
if (isMain) {
  const files = process.argv.slice(2)
  if (files.length === 0) {
    console.error('usage: node scripts/sign.mjs <file>…')
    process.exit(2)
  }
  try {
    for (const file of files) await signFile(resolve(file))
  } catch (e) {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  }
}
