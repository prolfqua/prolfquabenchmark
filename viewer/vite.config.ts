import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// The tables come from the pipeline (rule viewer_tables) in results/viewer/data: served as data/ while developing and
// copied into dist/data by the build, so dist/ is the whole site.
export default defineConfig({
  base: './',
  publicDir: resolve(import.meta.dirname, '../results/viewer'),
  build: { outDir: 'dist', assetsInlineLimit: 0 }
})
