// The PDF engine's Web Worker entry. The worker itself lives in the shared
// pdf-engine package; this file stays because App.tsx and print.tsx start it
// with `new URL('./engine/pdf.worker.ts', import.meta.url)`, which Vite
// resolves as a path, not through the package aliases.
import '@kadran/pdf-engine/ui/worker'
