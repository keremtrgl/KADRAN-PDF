// The few texts the main process shows itself, in native dialogs, picked out
// of every locale file as the main process is built. The main process gets
// them through the virtual module `virtual:main-texts` (mainTexts, the Vite
// plugin below), so its bundle carries these texts and no whole locale file.
// (A named JSON import cannot do it: one of the groups is called `export`.)
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const MODULE_ID = 'virtual:main-texts'
const RESOLVED_ID = `\0${MODULE_ID}`

/** The texts picked, as [group, key] of a locale file. */
const PICKED = [
  ['unsaved', 'notAnswering'],
  ['export', 'splitOverwrite'],
  ['print', 'fileName'],
  ['pages', 'saveError'],
  ['uninstall', 'notStarted']
]

/** language → group → key → texts, from the locale files in `root`; and those files. */
export function collectMainTexts(root) {
  const dir = join(root, 'src/shared/i18n/locales')
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => join(dir, name))
  const texts = {}
  for (const file of files) {
    const locale = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
    const picked = {}
    const lang = basename(file, '.json')
    for (const [group, key] of PICKED) {
      const text = locale[group]?.[key]
      if (text === undefined || text === null) {
        throw new Error(`main-texts: the locale ${lang} (${file}) has no ${group}.${key}, which the main process shows`)
      }
      picked[group] ??= {}
      picked[group][key] = text
    }
    texts[lang] = picked
  }
  return { texts, files }
}

/** The Vite plugin that serves `virtual:main-texts` (collected from `root` at build time). */
export function mainTexts(root) {
  return {
    name: 'main-texts',
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : null
    },
    load(id) {
      if (id !== RESOLVED_ID) return null
      const { texts, files } = collectMainTexts(root)
      for (const file of files) this.addWatchFile(file)
      return `export default ${JSON.stringify(texts)}`
    }
  }
}
