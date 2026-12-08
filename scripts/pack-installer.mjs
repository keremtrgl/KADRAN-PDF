// Makes the setup exe with one command, offline:
//   npm run build:installer        dist/installer/KadranPDF-Setup-<version>-x64.exe
//   npm run build:installer:test   build/installer-test/KadranPDF-Setup-test.exe
//                                  (the stub with its test hooks; never shipped)
//   node scripts/pack-installer.mjs [--test-hooks] [--out <exe>]
// The steps: the app folder (npm run build:dir: always for a release, so it
// never ships an app folder left from other code; a test build reuses one
// unless it is missing or stale; either way it must hold the Office
// converter, which build:dir takes from build/converter-dist, or the build
// stops),
// signing the app's exes, the setup window, kadran-pack, the setup stub, a
// signed copy of the stub as the uninstaller, packing (the stub itself stays
// unsigned: kadran-pack refuses a signed one; it also refuses a test-hooks
// stub unless the build is --test-hooks), signing the finished installer,
// and kadran-pack inspect. Signing is scripts/sign.mjs: with no certificate it
// says so and signs nothing. The test build signs nothing at all.
// Cargo runs --locked and offline (CARGO_NET_OFFLINE); on a computer that has
// never fetched the crates, run `cargo fetch --manifest-path installer/Cargo.toml`
// once. The WebView2 bootstrapper is neither downloaded nor packed: the stub
// shows a message box when WebView2 is missing.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { signFile } from './sign.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OFFLINE = { CARGO_NET_OFFLINE: 'true' }
/** Left in an app folder built before the converter's extraResources filter (makeappx rejects it, python-docx never reads it). */
const EXCLUDED_CONVERTER_DIR = 'resources\\converter\\_internal\\docx\\templates\\default-docx-template'

/** The setup exe's file name for `version` (x.y.z). */
export function installerFileName(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`version ${JSON.stringify(version)}: not x.y.z`)
  return `KadranPDF-Setup-${version}-x64.exe`
}

/**
 * The build as a list of steps, without running anything.
 * opts: { testHooks, version, root?, out? }.
 */
export function packSteps({ testHooks, version, root = ROOT, out }) {
  const j = win32.join
  const name = installerFileName(version)
  const app = j(root, 'dist', 'win-unpacked')
  const appExe = j(app, 'pdf-viewer.exe')
  const converter = j(app, 'resources', 'converter', 'converter.exe')
  const installer = j(root, 'installer')
  // The test stub builds into its own target folder, so a release never picks it up.
  const target = testHooks ? j(installer, 'target', 'test-hooks') : j(installer, 'target')
  const stub = j(target, 'release', 'kadran-setup.exe')
  const uninstaller = j(target, 'release', 'kadran-setup-uninstaller.exe')
  const packer = j(installer, 'target', 'release', 'kadran-pack.exe')
  const output =
    out ?? (testHooks ? j(root, 'build', 'installer-test', 'KadranPDF-Setup-test.exe') : j(root, 'dist', 'installer', name))
  const sign = (title, files) => (testHooks ? [] : [{ kind: 'sign', title, files }])

  return [
    { kind: 'app', title: 'app folder', dir: app, exe: appExe, converter, stale: j(app, EXCLUDED_CONVERTER_DIR), always: !testHooks, build: { cmd: 'npm', args: ['run', 'build:dir'], cwd: root } },
    ...sign('sign the app', [appExe, converter]),
    { kind: 'run', title: 'setup window', cmd: 'npm', args: ['run', 'installer:ui'], cwd: root },
    { kind: 'run', title: 'kadran-pack', cmd: 'cargo', args: ['build', '--release', '--locked', '-p', 'kadran-pack'], cwd: installer, env: OFFLINE },
    {
      kind: 'run',
      title: testHooks ? 'setup stub (test hooks)' : 'setup stub',
      cmd: 'cargo',
      args: [
        'tauri', 'build', '--no-bundle', '--config', JSON.stringify({ version }),
        ...(testHooks ? ['--features', 'test-hooks'] : []),
        '--', '--locked',
        ...(testHooks ? ['--target-dir', target] : [])
      ],
      cwd: j(installer, 'src-tauri'),
      env: OFFLINE
    },
    { kind: 'copy', title: 'uninstaller copy', from: stub, to: uninstaller },
    ...sign('sign the uninstaller', [uninstaller]),
    {
      kind: 'run',
      title: 'pack',
      cmd: packer,
      args: ['pack', '--stub', stub, '--app', app, '--config', j(installer, 'products', 'kadran-pdf.json'), '--version', version, '--uninstaller', uninstaller, '--out', output,
        // Only a test installer may carry a test-hooks stub; kadran-pack refuses one otherwise.
        ...(testHooks ? ['--test-build'] : [])],
      cwd: root,
      creates: output
    },
    ...sign('sign the installer', [output]),
    { kind: 'inspect', title: 'inspect', exe: output, version, packer }
  ]
}

function seconds(ms) {
  return `${(ms / 1000).toFixed(1)} s`
}

/** Runs the steps in order; each one logs its time. Rejects at the first failure. */
export async function runSteps(steps, deps) {
  const { log, now } = deps
  const started = now()
  for (const [i, step] of steps.entries()) {
    log(`[${i + 1}/${steps.length}] ${step.title}`)
    const begun = now()
    await runStep(step, deps)
    log(`[${i + 1}/${steps.length}] ${step.title}: ${seconds(now() - begun)}`)
  }
  log(`done in ${seconds(now() - started)}`)
}

async function run(deps, cmd, args, opts) {
  const result = await deps.run(cmd, args, opts)
  if (result.code !== 0) throw new Error(`${cmd} ${args[0] ?? ''}: exited with code ${result.code}`)
  return result.stdout
}

/** The app folder carries the Office converter: without it a release would ship without Word and Office conversion. */
function haveConverter(step, deps) {
  if (!deps.exists(step.converter)) {
    throw new Error(`${step.converter}: missing (run npm run build:converter, then build again)`)
  }
}

async function runStep(step, deps) {
  switch (step.kind) {
    case 'app': {
      const missing = !deps.exists(step.exe)
      if (!step.always && !missing && !deps.exists(step.stale)) {
        deps.log(`${step.dir}: present, not rebuilt (test build)`)
        haveConverter(step, deps)
        return
      }
      deps.log(
        step.always
          ? `${step.dir}: built from the current source for the release`
          : missing
            ? `${step.exe} missing: building it`
            : `${step.dir} predates the converter filter: building it again`
      )
      await run(deps, step.build.cmd, step.build.args, { cwd: step.build.cwd })
      if (!deps.exists(step.exe)) throw new Error(`${step.exe}: still missing after the build`)
      if (deps.exists(step.stale)) throw new Error(`${step.stale}: still there after the build`)
      haveConverter(step, deps)
      return
    }
    case 'sign':
      for (const file of step.files) await deps.sign(file)
      return
    case 'run':
      if (step.creates) deps.mkdir(win32.dirname(step.creates))
      await run(deps, step.cmd, step.args, { cwd: step.cwd, env: step.env })
      return
    case 'copy':
      deps.copy(step.from, step.to)
      return
    case 'inspect': {
      const stdout = await run(deps, step.packer, ['inspect', step.exe], { cwd: dirname(step.exe), capture: true })
      for (const line of stdout.trimEnd().split(/\r?\n/)) deps.log(`  ${line}`)
      const lines = stdout.split(/\r?\n/).map((l) => l.trim())
      if (!lines.includes('sha256 ok')) throw new Error(`${step.exe}: inspect did not say "sha256 ok"`)
      if (!lines.some((l) => l.includes(`, version ${step.version}, `))) throw new Error(`${step.exe}: not version ${step.version}`)
      const { size, sha256 } = await deps.fileInfo(step.exe)
      deps.log(`${step.exe}`)
      deps.log(`  ${size} bytes (${(size / 1024 / 1024).toFixed(1)} MiB)`)
      deps.log(`  SHA-256 ${sha256}`)
      return
    }
    default:
      throw new Error(`unknown step ${step.kind}`)
  }
}

/** npm's own CLI, run by this Node without a shell (npm.cmd cannot be spawned without one). */
function npmCli() {
  const fromNpm = process.env.npm_execpath
  if (fromNpm && /npm-cli\.js$/i.test(fromNpm)) return fromNpm
  return win32.join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
}

function cargoBin() {
  return win32.join(process.env.USERPROFILE ?? '', '.cargo', 'bin')
}

/** Runs a command hidden, without a shell; its output is shown (or captured for inspect). */
function spawnRun(cmd, args, { cwd, env, capture } = {}) {
  let exe = cmd
  let argv = args
  if (cmd === 'npm') {
    exe = process.execPath
    argv = [npmCli(), ...args]
  } else if (cmd === 'cargo') {
    const cargo = win32.join(cargoBin(), 'cargo.exe')
    exe = existsSync(cargo) ? cargo : 'cargo'
  }
  const childEnv = { ...process.env, ...env, PATH: `${cargoBin()};${process.env.PATH ?? ''}` }
  return new Promise((done, fail) => {
    const child = spawn(exe, argv, {
      cwd,
      env: childEnv,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit']
    })
    let stdout = ''
    child.stdout?.setEncoding('utf8').on('data', (d) => (stdout += d))
    child.on('error', (e) => fail(new Error(`${cmd} could not start: ${e.message}`)))
    child.on('close', (code) => done({ code: code ?? 1, stdout }))
  })
}

async function fileInfo(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return { size: statSync(file).size, sha256: hash.digest('hex') }
}

const realDeps = {
  exists: existsSync,
  run: spawnRun,
  sign: (file) => signFile(file),
  copy: copyFileSync,
  mkdir: (dir) => mkdirSync(dir, { recursive: true }),
  fileInfo,
  log: (line) => console.log(line),
  now: () => performance.now()
}

function parseArgs(argv) {
  const opts = { testHooks: false, out: undefined }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--test-hooks' && !opts.testHooks) opts.testHooks = true
    else if (argv[i] === '--out' && opts.out === undefined && argv[i + 1]) opts.out = resolve(argv[++i])
    else return null
  }
  return opts
}

const isMain = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()
if (isMain) {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts) {
    console.error('usage: node scripts/pack-installer.mjs [--test-hooks] [--out <exe>]')
    process.exit(2)
  }
  try {
    const { version } = JSON.parse(readFileSync(win32.join(ROOT, 'package.json'), 'utf8'))
    await runSteps(packSteps({ ...opts, version, root: ROOT }), realDeps)
  } catch (e) {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  }
}
