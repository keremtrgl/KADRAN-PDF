// The hidden print window's entry (print.html loads it); the window itself is
// in the shared print package. The engine worker is started here because Vite
// resolves `new URL('./engine/pdf.worker.ts', import.meta.url)` as a path, not
// through the package aliases.
import { runPrintWindow } from '@kadran/print/ui/printWindow'
import { createEngineClient } from './engine/client'

runPrintWindow(window.printHost, (options) =>
  createEngineClient(new Worker(new URL('./engine/pdf.worker.ts', import.meta.url), { type: 'module' }), options)
)
