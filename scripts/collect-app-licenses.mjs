// Collects the licences the About tab shows, as the renderer is built.
//
// Only texts already here are used, nothing is downloaded: the program's
// own licence (the repository's LICENSE, its SPDX id from package.json) and
// the licence file of each npm package the app ships (package.json's
// dependencies and electron, from node_modules). Every entry of
// src/shared/third-party.json, app and converter, is listed; the others
// have no text here yet (they are to be fetched later) and the About tab
// shows their SPDX id and address instead.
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

  const components = entries.map(({ part, name, version, license, url, source }) => {
    const component = { part, name, version, license, url, ...(source === undefined ? {} : { source }) }
    if (part !== 'app' || !npm.has(name)) return component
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
