// Writes third-party-notices.txt into the setup window's build
// (installer/dist-ui), which the setup exe embeds: the licence of every
// npm package bundled into the window (as Rollup saw them) and of every
// Rust crate linked into kadran-setup on 64-bit Windows (from the lockfile,
// through `cargo metadata --offline --locked`). Only texts already on this
// machine are read, nothing is downloaded: the licence files in each
// package's folder (node_modules, cargo's registry). A crate that ships none
// takes the files of a linked crate from the same repository, else the
// standard text of its licence from scripts/licence-texts (checked in) with
// its authors and source. The WebView2 loader that webview2-com-sys links in
// gets Microsoft's notice. A package left without a text fails the build.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The checked-in standard licence texts: `<SPDX id>.txt`, and the extra notices. */
export const LICENCE_TEXTS = join(dirname(fileURLToPath(import.meta.url)), 'licence-texts')

/** Notices for what a crate links in besides its own code: crate name → files in LICENCE_TEXTS. */
const EXTRA_NOTICES = { 'webview2-com-sys': ['WebView2Loader.txt'] }

const LICENCE_FILE = /^(licen[cs]e|copying|notice)([-._].*)?$/i
const TARGET = 'x86_64-pc-windows-msvc'
const RULE = '='.repeat(78)

/** A text file with plain line ends, whatever the checkout made of them. */
const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n').trimEnd()

/** The licence files at the top of a package's folder, sorted. */
function licenceFiles(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENCE_FILE.test(e.name))
    .map((e) => join(folder, e.name))
    .sort()
}

/** The npm packages whose modules are in the bundle: `{ name, folder }` (folders with `/`). */
export function bundledNpmPackages(moduleIds) {
  const found = new Map()
  for (const id of moduleIds) {
    // Rollup's ids: Vite's (with /) or plugins' (NUL-prefixed, with a ?query).
    const path = id.replace(/^\0/, '').split('?')[0].replace(/\\/g, '/')
    const at = path.lastIndexOf('/node_modules/')
    if (at < 0) continue
    const parts = path.slice(at + '/node_modules/'.length).split('/')
    const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]
    found.set(name, `${path.slice(0, at)}/node_modules/${name}`)
  }
  return [...found].map(([name, folder]) => ({ name, folder })).sort((a, b) => a.name.localeCompare(b.name))
}

function npmEntry({ name, folder }) {
  const pkg = JSON.parse(readText(join(folder, 'package.json')))
  const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'see the package')
  return { name, version: pkg.version, license, texts: licenceFiles(folder).map(readText) }
}

/** The crates linked into `pkgName` (normal dependencies, Windows x64), without the workspace's own. */
export function linkedCrates(manifest, pkgName) {
  const meta = JSON.parse(
    execFileSync(
      'cargo',
      ['metadata', '--offline', '--locked', '--format-version', '1', '--filter-platform', TARGET, '--manifest-path', manifest],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] }
    )
  )
  const packages = new Map(meta.packages.map((p) => [p.id, p]))
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]))
  const members = new Set(meta.workspace_members)
  const root = meta.packages.find((p) => p.name === pkgName && members.has(p.id))
  if (root === undefined) throw new Error(`collect-setup-licenses: ${pkgName} is not in ${manifest}`)
  const seen = new Set([root.id])
  const queue = [root.id]
  while (queue.length > 0) {
    const node = nodes.get(queue.shift())
    for (const dep of node?.deps ?? []) {
      const normal = dep.dep_kinds.some((k) => k.kind === null)
      if (normal && !seen.has(dep.pkg)) {
        seen.add(dep.pkg)
        queue.push(dep.pkg)
      }
    }
  }
  return [...seen]
    .filter((id) => !members.has(id))
    .map((id) => packages.get(id))
    .map((p) => ({
      name: p.name,
      version: p.version,
      license: p.license ?? (p.license_file ? 'see its licence file' : 'not stated'),
      texts: licenceFiles(dirname(p.manifest_path)).map(readText),
      authors: p.authors ?? [],
      repository: p.repository ?? undefined
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
}

/** The SPDX ids an expression needs texts for: all of an AND, the first of an OR that has one. */
function neededIds(license, has) {
  const ids = license.split(/\s+(?:AND|OR)\s+|\//).map((id) => id.replace(/[()]/g, '').trim())
  if (/\sAND\s/.test(license)) return ids
  const id = ids.find(has)
  return id === undefined ? [] : [id]
}

/**
 * The crates with a text for each: their own files; else those of a crate
 * from the same repository under the same licence; else the standard text
 * of their licence (from `textsDir`) under who holds it and where its
 * source is. Then the extra notices. Entries are copied, not changed.
 */
export function completeTexts(crates, textsDir = LICENCE_TEXTS) {
  const textFile = (id) => join(textsDir, `${id}.txt`)
  const has = (id) => /^[A-Za-z0-9.+-]+$/.test(id) && existsSync(textFile(id))
  return crates.map((crate) => {
    let texts = crate.texts
    if (texts.length === 0 && crate.repository !== undefined) {
      const sibling = crates.find(
        (c) => c.repository === crate.repository && c.license === crate.license && c.texts.length > 0
      )
      if (sibling !== undefined) {
        const note = `${crate.name} ships no licence file; these are ${sibling.name}'s, from the same repository.`
        texts = [note, ...sibling.texts]
      }
    }
    if (texts.length === 0) {
      const ids = neededIds(crate.license, has)
      if (ids.length > 0 && ids.every(has)) {
        const authors = crate.authors ?? []
        const holder = authors.length > 0 ? authors.join(', ') : `the ${crate.name} authors`
        const source = `https://crates.io/crates/${crate.name}/${crate.version}`
        texts = [
          [
            `${crate.name} ships no licence file; its licence is ${crate.license}, whose standard text follows.`,
            `Copyright (c) ${holder}.`,
            `Source code: ${source}${crate.repository ? ` (repository: ${crate.repository})` : ''}`
          ].join('\n'),
          ...ids.map((id) => readText(textFile(id)))
        ]
      }
    }
    const extra = (EXTRA_NOTICES[crate.name] ?? []).map((file) => readText(join(textsDir, file)))
    return { ...crate, texts: texts.length > 0 ? [...texts, ...extra] : texts }
  })
}

/** The packages without any licence text, as `name version`. */
export function withoutTexts(entries) {
  return entries.filter((e) => e.texts.length === 0).map((e) => `${e.name} ${e.version}`)
}

/** The notices file's text. */
export function noticesText(npm, crates) {
  const section = (title, entries) =>
    [
      RULE,
      title,
      RULE,
      ...entries.flatMap((e) => [
        '',
        `${e.name} ${e.version} (${e.license})`,
        '-'.repeat(78),
        e.texts.join('\n\n')
      ]),
      ''
    ].join('\n')
  return [
    'Kadran Setup: third-party notices',
    '',
    'Kadran Setup includes the software listed below, under the licences shown.',
    '',
    section('JavaScript packages in the setup window', npm),
    section('Rust crates in the setup program', crates)
  ].join('\n')
}

/** The Vite plugin: emits third-party-notices.txt for the setup at `manifest` (installer/Cargo.toml). */
export function setupLicenses(manifest, pkgName = 'kadran-setup') {
  return {
    name: 'setup-licenses',
    apply: 'build',
    generateBundle() {
      const npm = bundledNpmPackages(this.getModuleIds()).map(npmEntry)
      const crates = completeTexts(linkedCrates(manifest, pkgName))
      const missing = withoutTexts([...npm, ...crates])
      if (missing.length > 0) {
        this.error(`collect-setup-licenses: no licence text for ${missing.join(', ')}`)
      }
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: noticesText(npm, crates) })
    }
  }
}
