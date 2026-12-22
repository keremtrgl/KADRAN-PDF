import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { appLicenses } from './scripts/collect-app-licenses.mjs'
import { mainTexts } from './scripts/main-texts.mjs'
import { packageAliases } from './scripts/package-aliases.mjs'

// @kadran/<package>/... → packages/<package>/src/..., in all three builds.
const alias = packageAliases(__dirname)

export default defineConfig({
  main: {
    build: { lib: { entry: resolve(__dirname, 'src/main/index.ts') } },
    resolve: { alias },
    // The texts of the native dialogs, picked out of the locale files.
    plugins: [mainTexts(__dirname)]
  },
  preload: {
    build: { lib: { entry: resolve(__dirname, 'src/preload/index.ts') } },
    resolve: { alias }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    resolve: { alias },
    build: {
      // Two pages: the app's window and the hidden window that prepares print jobs.
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          print: resolve(__dirname, 'src/renderer/print.html')
        }
      }
    },
    // MuPDF.js loads its WASM with a top-level await, which needs an ES module worker.
    worker: { format: 'es' },
    // The About tab's licence texts, collected as it is built (loaded only when it is shown).
    plugins: [react(), appLicenses(__dirname)]
  }
})
