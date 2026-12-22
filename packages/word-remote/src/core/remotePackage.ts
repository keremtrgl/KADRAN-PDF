import type { XmlLinks } from './remoteXml'

/**
 * The rule over all the parts of a Word package (a .docx, an .odt) that one
 * part alone cannot tell: whether a hyperlink relationship is only a
 * hyperlink. Pure TypeScript, like remoteXml.ts.
 */

/** What scanXml found in one part, and whether the part is certainly read as it is written. */
export interface PartLinks extends XmlLinks {
  certain: boolean
}

/** The part a relationships part is of (`a/_rels/b.rels` is that of `a/b`); null when it is none by its name. */
export function ownerOf(name: string): string | null {
  const slash = name.lastIndexOf('/')
  const folder = name.slice(0, slash + 1)
  const file = name.slice(slash + 1)
  if (!/(?:^|\/)_rels\/$/.test(folder.slice(-7)) || !file.endsWith('.rels')) return null
  return folder.slice(0, -'_rels/'.length) + file.slice(0, -'.rels'.length)
}

/**
 * True when a hyperlink relationship of `parts` (by the package's part
 * names, in small letters) may be loaded without a click, or that cannot be
 * told.
 *
 * A hyperlink is followed on a click only, when nothing else uses its
 * relationship. One that nothing uses is not followed at all: Pandoc, and
 * what takes a link out of a document, leave such. Only what is certainly
 * read as it is written tells which ids are used.
 */
export function hyperlinksLoad(parts: ReadonlyMap<string, PartLinks>): boolean {
  for (const [name, { hyperlinks, certain }] of parts) {
    if (hyperlinks.length === 0) continue
    const owner = ownerOf(name)
    const of = owner === null ? undefined : parts.get(owner)
    if (!certain || !of?.certain || hyperlinks.some((id) => of.used.has(id))) return true
  }
  return false
}

/**
 * The limits of Kadran PDF's packageRefersOutside (MAX_PART_BYTES,
 * MAX_TOTAL_BYTES and DEADLINE_MS in src/main/convert/remoteContent.ts,
 * private there; tests/unit/zipEntriesParity.test.ts reads them from its
 * source): the most one XML part may inflate to, and all of them, by the
 * sizes the package gives before anything is inflated; and how long the scan
 * may take before the file counts as referring outside.
 */
export const REMOTE_LIMITS: Readonly<{ maxPartBytes: number; maxTotalBytes: number; deadlineMs: number }> = Object.freeze({
  maxPartBytes: 64 * 1024 ** 2,
  maxTotalBytes: 256 * 1024 ** 2,
  deadlineMs: 10_000
})

/**
 * When a scan's time is up: `deadlineMs` after this is called, by `now`
 * (Date.now unless a test gives its own clock). The function it gives is true
 * from then on, as Kadran PDF's Pacer is.
 */
export function remoteDeadline(deadlineMs: number = REMOTE_LIMITS.deadlineMs, now: () => number = Date.now): () => boolean {
  const end = now() + deadlineMs
  return () => now() >= end
}

/**
 * Runs `scan` (scanXml, say) to its end without giving way, as a worker may:
 * its answer, or true once the time is up. The clock is looked at after each
 * step (scanXml yields every 64 Ki characters or so) and at the end: a scan
 * that ends after its time says true, never false. That is stricter than
 * Kadran PDF's Pacer, on purpose: Pacer.run takes the answer of a scan that
 * ends, whenever it ends. What is not read in time counts as referring
 * outside.
 */
export function scanInTime(scan: Generator<void, boolean>, timeIsUp: () => boolean): boolean {
  for (;;) {
    const step = scan.next()
    if (step.done) return step.value || timeIsUp()
    if (timeIsUp()) return true
  }
}
