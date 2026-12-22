// Builds the PDF to Word helper (scripts/converter) into
// build/converter-dist/converter/converter.exe: a PyInstaller one-folder
// bundle of Python 3.13 + pdf2docx, from pinned, hashed wheels. The only
// network use is pip downloading those wheels from PyPI, at build time and
// on the developer's machine. Every child process gets an argument array,
// no shell and a hidden window. Nothing is written outside the repo except
// the smoke test's temp folder: pip runs without a cache and PyInstaller
// keeps its cache under build/.
//
//   npm run build:converter
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
// Node 24 strips the types; the npm script hides the module-type notice.
import { removeTreeSync } from '../packages/fs-safe/src/main/safeRemove.ts'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const SOURCE = join(ROOT, 'scripts', 'converter')
const REQUIREMENTS = join(SOURCE, 'requirements.txt')
const REQUIREMENTS_BUILD = join(SOURCE, 'requirements-build.txt')
const BUILD = join(ROOT, 'build')
const VENV = join(BUILD, 'converter-venv')
const PYTHON = join(VENV, 'Scripts', 'python.exe')
const DIST = join(BUILD, 'converter-dist')
const WORK = join(BUILD, 'converter-work')
const BUNDLE = join(DIST, 'converter')
const EXE = join(BUNDLE, 'converter.exe')
const SIZE_WARNING_BYTES = 250 * 1024 * 1024
/** PyInstaller's cache (bincache), kept in the repo instead of %LOCALAPPDATA%. */
const PYINSTALLER_CONFIG = join(BUILD, 'pyinstaller-config')
/** pip runs without user or environment config and without a cache. */
const PIP = ['-I', '-m', 'pip', '--isolated', '--no-cache-dir', '--disable-pip-version-check']

/** The environment without the keys that would change how Python, pip or PyInstaller run. */
function cleanEnv() {
  const env = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !/^(PYTHON|PIP_|PYINSTALLER_)/i.test(key)) env[key] = value
  }
  env.PYINSTALLER_CONFIG_DIR = PYINSTALLER_CONFIG
  return env
}

/**
 * Runs `command` with `args` (no shell, hidden window). Resolves with the exit
 * code and, with `capture`, the stdout text; output is otherwise passed through.
 */
function run(command, args, { capture = false, timeoutMs = 30 * 60_000 } = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      cwd: ROOT,
      env: cleanEnv(),
      stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit']
    })
    let stdout = ''
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => (stdout += chunk))
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolvePromise({ code, stdout })
    })
  })
}

async function mustRun(step, command, args, options) {
  const result = await run(command, args, options)
  if (result.code !== 0) throw new Error(`${step} failed (exit ${result.code})`)
  return result
}

function step(text) {
  console.log(`\n[build:converter] ${text}`)
}

/** The protocol lines of a helper run's stdout; throws on any other line. */
function protocolLines(stdout) {
  return stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const value = JSON.parse(line)
      if (value === null || typeof value !== 'object' || typeof value.type !== 'string') {
        throw new Error(`not a protocol line: ${line}`)
      }
      return value
    })
}

function folderSize(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) total += folderSize(path)
    else if (entry.isFile()) total += statSync(path).size
  }
  return total
}

const normalize = (name) => name.toLowerCase().replace(/[-_.]+/g, '-')

/** The normalized names pinned in a requirements file. */
function pinnedNames(text) {
  return text
    .split('\n')
    .map((line) => line.split('#')[0].trim())
    .filter((line) => line !== '')
    .map((line) => normalize(line.split('==')[0]))
}

async function main() {
  step('1/8 Python 3.13')
  const found = await run('py', ['-3.13', '-I', '-c', 'import sys; print(sys.version)'], { capture: true })
  if (found.code !== 0) throw new Error('Python 3.13 is missing: install it so that `py -3.13` works')
  console.log(found.stdout.trim())

  step('2/8 venv')
  if (existsSync(PYTHON)) console.log(`using ${VENV}`)
  else await mustRun('creating the venv', 'py', ['-3.13', '-m', 'venv', VENV])

  step('3/8 pinned packages (hashes required, wheels only, no other dependencies)')
  await mustRun('pip install', PYTHON, [
    ...PIP,
    'install',
    '--require-hashes',
    '--only-binary=:all:',
    '--no-deps',
    '-r',
    REQUIREMENTS,
    '-r',
    REQUIREMENTS_BUILD
  ])
  // Nothing besides the pins (and pip) may be in the venv: PyInstaller would bundle it.
  const pinned = new Set([
    ...pinnedNames(readFileSync(REQUIREMENTS, 'utf8')),
    ...pinnedNames(readFileSync(REQUIREMENTS_BUILD, 'utf8')),
    'pip'
  ])
  const listed = await mustRun('pip list', PYTHON, [...PIP, 'list', '--format=json'], {
    capture: true
  })
  const extra = JSON.parse(listed.stdout)
    .map((pkg) => normalize(pkg.name))
    .filter((name) => !pinned.has(name))
  if (extra.length > 0) {
    throw new Error(`the venv holds unpinned packages (${extra.join(', ')}); delete build/converter-venv and run again`)
  }
  await mustRun('pip check', PYTHON, [...PIP, 'check'])

  step('4/8 PyInstaller one-folder build (console subsystem; the app starts it hidden)')
  await mustRun('PyInstaller', PYTHON, [
    '-I',
    '-m',
    'PyInstaller',
    '--noconfirm',
    '--clean',
    '--onedir',
    '--console',
    '--name',
    'converter',
    '--distpath',
    DIST,
    '--workpath',
    WORK,
    '--specpath',
    WORK,
    // pdf2docx's unused GUI pulls in Tcl/Tk.
    '--exclude-module',
    'tkinter',
    // --self-check reports pdf2docx's version from its metadata.
    '--copy-metadata',
    'pdf2docx',
    join(SOURCE, 'main.py')
  ])

  step("5/8 removing OpenCV's FFmpeg DLL (LGPL; pdf2docx reads no video)")
  const cv2 = join(BUNDLE, '_internal', 'cv2')
  const ffmpeg = existsSync(cv2) ? readdirSync(cv2).filter((name) => /^opencv_videoio_ffmpeg.*\.dll$/i.test(name)) : []
  for (const name of ffmpeg) {
    unlinkSync(join(cv2, name))
    console.log(`removed cv2/${name}`)
  }
  if (ffmpeg.length === 0) console.log('none found')

  step('6/8 licences')
  await mustRun('collect_licenses.py', PYTHON, [
    '-I',
    join(SOURCE, 'collect_licenses.py'),
    '--requirements',
    REQUIREMENTS,
    '--agpl-text',
    join(ROOT, 'LICENSE'),
    '--out',
    join(BUNDLE, 'licenses')
  ])

  step('7/8 smoke test: --self-check, then text-10.pdf through a Turkish path with spaces')
  const check = await run(EXE, ['--self-check'], { capture: true, timeoutMs: 120_000 })
  const [ok] = protocolLines(check.stdout)
  if (check.code !== 0 || ok?.type !== 'ok') throw new Error(`--self-check failed (exit ${check.code})`)
  console.log(`versions: ${JSON.stringify(ok.versions)}`)

  const smoke = mkdtempSync(join(tmpdir(), 'pdf-converter-smoke-'))
  try {
    const folder = join(smoke, 'Ayşe Yılmaz', 'iş klasörü')
    mkdirSync(folder, { recursive: true })
    const input = join(folder, 'girdi dosyası.pdf')
    const output = join(folder, 'çıktı belgesi.docx')
    copyFileSync(join(ROOT, 'tests', 'fixtures', 'text-10.pdf'), input)
    const started = Date.now()
    const conversion = await run(EXE, ['--in', input, '--out', output], { capture: true, timeoutMs: 300_000 })
    const lines = protocolLines(conversion.stdout)
    const done = lines.at(-1)
    if (conversion.code !== 0 || done?.type !== 'done') throw new Error(`the smoke conversion failed (exit ${conversion.code})`)
    if (!Array.isArray(done.skipped) || done.skipped.length > 0) throw new Error(`the smoke conversion skipped pages: ${JSON.stringify(done.skipped)}`)
    const progress = lines.filter((line) => line.type === 'progress')
    console.log(`converted in ${Date.now() - started} ms, ${progress.length} progress lines (last ${JSON.stringify(progress.at(-1))})`)
    const report = await mustRun('check-docx.py', 'py', ['-3', '-I', join(ROOT, 'scripts', 'check-docx.py'), output], {
      capture: true,
      timeoutMs: 60_000
    })
    if (!JSON.parse(report.stdout).paragraphs.includes('Bölüm 1')) throw new Error('the smoke .docx has no "Bölüm 1" paragraph')
    console.log('the .docx has "Bölüm 1"')
  } finally {
    // Never a recursive rm: this walker removes links without following them.
    removeTreeSync(smoke, { retries: 5, delayMs: 200 })
  }

  step('8/8 size')
  const size = folderSize(BUNDLE)
  console.log(`${BUNDLE}: ${(size / 1024 / 1024).toFixed(1)} MB`)
  if (size > SIZE_WARNING_BYTES) console.warn(`warning: the helper is over ${SIZE_WARNING_BYTES / 1024 / 1024} MB`)
}

main().catch((error) => {
  console.error(`[build:converter] ${error.message}`)
  process.exitCode = 1
})
