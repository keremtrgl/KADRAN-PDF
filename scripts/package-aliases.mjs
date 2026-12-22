// The shared packages' import specifiers for Vite and Vitest:
// @kadran/<package>/<dir>/<module> → <root>/packages/<package>/src/<dir>/<module>.
// TypeScript resolves the same specifiers with tsconfig.paths.json.
import { resolve } from 'node:path'

/** The resolve.alias entries for a config whose repository root is `root`. */
export function packageAliases(root) {
  const packages = resolve(root, 'packages').replace(/\\/g, '/')
  return [{ find: /^@kadran\/([^/]+)\/(.*)$/, replacement: `${packages}/$1/src/$2` }]
}
