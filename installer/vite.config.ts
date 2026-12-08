// Builds the setup window (installer/ui) into installer/dist-ui, which the
// Tauri stub (installer/src-tauri) embeds. Paths are relative ('./'), as the
// page is served from Tauri's own protocol. The build also writes
// third-party-notices.txt (the bundled npm packages' and the linked Rust
// crates' licences) beside the page.
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { setupLicenses } from '../scripts/collect-setup-licenses.mjs'

export default defineConfig({
  root: resolve(__dirname, 'ui'),
  base: './',
  plugins: [react(), setupLicenses(resolve(__dirname, 'Cargo.toml'))],
  build: {
    outDir: resolve(__dirname, 'dist-ui'),
    emptyOutDir: true
  },
  // The page imports src/shared and the repository's LICENSE.
  server: { fs: { allow: [resolve(__dirname, '..')] } }
})
