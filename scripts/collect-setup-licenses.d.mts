// Types of collect-setup-licenses.mjs (for installer/vite.config.ts and the tests).
import type { Plugin } from 'vite'

export interface NoticeEntry {
  name: string
  version: string
  license: string
  texts: string[]
  /** Crates only: from Cargo.toml. */
  authors?: string[]
  repository?: string
}

export const LICENCE_TEXTS: string

export function bundledNpmPackages(moduleIds: Iterable<string>): { name: string; folder: string }[]

export function linkedCrates(manifest: string, pkgName: string): NoticeEntry[]

export function completeTexts(crates: NoticeEntry[], textsDir?: string): NoticeEntry[]

export function withoutTexts(entries: NoticeEntry[]): string[]

export function noticesText(npm: NoticeEntry[], crates: NoticeEntry[]): string

export function setupLicenses(manifest: string, pkgName?: string): Plugin
