// Moved to the shared print package; this path stays so PDF imports (and test
// mocks keyed on it) keep working. The package has no default for print.ps1:
// it is resources/print in the source tree, reached from this file in the
// tests and from out/main once bundled (__dirname). print.ts sets
// `<resources>/print` instead when the app is packaged.
import { join } from 'node:path'
import { setPrintScript } from '@kadran/print/main/printers'

export * from '@kadran/print/main/printers'

setPrintScript(join(__dirname, '..', '..', 'resources', 'print', 'print.ps1'))
