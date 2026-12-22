// Collects the licences the About tab shows, as the renderer is built.
//
// Only texts already here are used, nothing is downloaded: the program's
// own licence (the repository's LICENSE, its SPDX id from package.json),
// the licence file of each npm package the app ships (package.json's
// dependencies and electron, from node_modules) and, for every other entry
// of src/shared/third-party.json, the files its `texts` names (paths in
// the repository: licenses/, or node_modules). Several files are shown one
// after the other. An entry with neither has no text, and the About tab
// shows its SPDX id and address instead; tests/unit/thirdParty.test.ts keeps
// the list of those. An entry's `notices` (credits its licence asks to
// be shown) are passed on as they are.
//
// The renderer gets the result through the virtual module
// `virtual:app-licenses` (appLicenses, the Vite plugin below), which only
// the About tab imports, with import(): the texts are a chunk of their own
// that is loaded when the tab is shown, never as the app starts.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const LICENCE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i
const MODULE_ID = 'virtual:app-licenses'
const RESOLVED_ID = `\0${MODULE_ID}`

/** A text file with plain line ends, whatever the checkout made of them. */
const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n')

/** The licence file at the top of an npm package's folder, or null. */
function licenceFile(folder) {
  if (!existsSync(folder)) return null
  const name = readdirSync(folder)
    .filter((n) => LICENCE_FILE.test(n))
    .sort()[0]
  return name === undefined ? null : join(folder, name)
}

/**
 * The licences under `root` (the repository) and the files they were read
 * from. Throws when an npm package the app ships has no licence file.
 */
export function collectAppLicenses(root) {
  const pkgPath = join(root, 'package.json')
  const programPath = join(root, 'LICENSE')
  const listPath = join(root, 'src', 'shared', 'third-party.json')
  const pkg = JSON.parse(readText(pkgPath))
  const entries = JSON.parse(readText(listPath))
  const npm = new Set([...Object.keys(pkg.dependencies ?? {}), 'electron'])
  const files = [pkgPath, programPath, listPath]

  const components = entries.map(({ part, name, version, license, url, source, texts, notices }) => {
    const component = {
      part,
      name,
      version,
      license,
      url,
      ...(source === undefined ? {} : { source }),
      ...(notices === undefined ? {} : { notices })
    }
    if (part !== 'app' || !npm.has(name)) {
      if (texts === undefined || texts.length === 0) return component
      const paths = texts.map((path) => join(root, path))
      for (const path of paths) {
        if (!existsSync(path)) throw new Error(`collect-app-licenses: ${name} names ${path}, which is missing`)
      }
      files.push(...paths)
      const read = paths.map(readText)
      return { ...component, text: read.length === 1 ? read[0] : read.map((t) => t.replace(/\s+$/, '')).join('\n\n\n') + '\n' }
    }
    const file = licenceFile(join(root, 'node_modules', name))
    if (file === null) throw new Error(`collect-app-licenses: ${name} has no licence file in node_modules`)
    files.push(file)
    return { ...component, text: readText(file) }
  })

  return {
    licenses: { program: { license: pkg.license, text: readText(programPath) }, components },
    files
  }
}

/** The Vite plugin that serves `virtual:app-licenses` (collected from `root` at build time). */
export function appLicenses(root) {
  return {
    name: 'app-licenses',
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : null
    },
    load(id) {
      if (id !== RESOLVED_ID) return null
      const { licenses, files } = collectAppLicenses(root)
      for (const file of files) this.addWatchFile(file)
      return `export default ${JSON.stringify(licenses)}`
    }
  }
}
