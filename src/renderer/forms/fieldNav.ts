// Moving between the form fields of different pages with Tab. Inside a page
// the order is the widgets' order as the engine gives them (the page's
// /Annots order); Tab on a page's last field (Shift+Tab on its first) goes
// on to the next (previous) page that has fields.

/**
 * The page with fields after (`dir` 1) or before (-1) `page`, or null when
 * there is none. `fieldPages` is ascending, as `EngineClient.fieldPages`
 * gives it; `page` need not be one of them.
 */
export function nextFieldPage(fieldPages: number[], page: number, dir: 1 | -1): number | null {
  if (dir === 1) return fieldPages.find((p) => p > page) ?? null
  for (let i = fieldPages.length - 1; i >= 0; i--) if (fieldPages[i] < page) return fieldPages[i]
  return null
}
