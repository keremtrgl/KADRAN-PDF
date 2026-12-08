// Deletes every *.tsbuildinfo in the project before a type check. The
// tsconfigs are `composite`, which makes tsc incremental: a stale build-info
// file could let it skip files and pass while errors remain.
import { readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Dependencies, git and build output (dist-ui: the setup window; target: the
// installer's Cargo builds): tsc --noEmit writes nothing there.
const SKIP = new Set(['node_modules', '.git', 'out', 'dist', 'dist-ui', 'target'])

function clean(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) clean(path)
    } else if (entry.name.endsWith('.tsbuildinfo')) {
      rmSync(path, { force: true })
    }
  }
}

clean(resolve(import.meta.dirname, '..'))
