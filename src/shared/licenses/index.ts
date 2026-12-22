// The licences of the program and of what it ships, for an About page.
// scripts/collect-app-licenses.mjs gathers them as the renderer is built
// (only texts already in the repository and node_modules) and serves them
// as `virtual:app-licenses`. They are loaded only when asked for: import()
// makes them a chunk of their own, never part of the start-up bundle.

/** A third-party component, as listed in third-party.json. */
export interface LicensedComponent {
  /** The program it ships with: the app itself, or the PDF to Word helper. */
  part: 'app' | 'converter'
  name: string
  version: string
  /** An SPDX expression. */
  license: string
  url: string
  /** Where the source code is offered (the AGPL components). */
  source?: string
  /** Credits its licence asks to be shown with the program, word for word. */
  notices?: string[]
  /** The licence text, where one is at hand; none yet for the others. */
  text?: string
}

export interface AppLicenses {
  /** The program's own licence: its SPDX id and its full text. */
  program: { license: string; text: string }
  /** Every entry of third-party.json, in its order. */
  components: LicensedComponent[]
}

export async function loadLicenses(): Promise<AppLicenses> {
  return (await import('virtual:app-licenses')).default
}
