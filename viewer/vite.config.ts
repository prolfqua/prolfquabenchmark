import { defineConfig, type Plugin } from 'vite'
import { resolve } from 'node:path'

// Pages of the former R package site that prolfqua's README and vignettes link to, each sent to its view.
const REDIRECTS: Record<string, string> = {
  'vignettes/Benchmark_results.html': '../#results',
  'vignettes/Score_history.html': '../#history',
  'vignettes/Missingness_simulation.html': '../#simulations/missingness'
}

const redirectPage = (target: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>prolfquabenchmark</title>
<meta http-equiv="refresh" content="0; url=${target}">
</head>
<body><p>Moved to <a href="${target}">the prolfquabenchmark viewer</a>.</p></body>
</html>
`

// The redirect pages, and .nojekyll so that GitHub Pages serves dist/ as it is.
function sitePages (): Plugin {
  return {
    name: 'site-pages',
    apply: 'build',
    generateBundle () {
      for (const [fileName, target] of Object.entries(REDIRECTS)) {
        this.emitFile({ type: 'asset', fileName, source: redirectPage(target) })
      }
      this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' })
    }
  }
}

// The tables come from the pipeline (rule viewer_tables) in results/viewer/data: served as data/ while developing and
// copied into dist/data by the build, so dist/ is the whole site.
export default defineConfig({
  base: './',
  publicDir: resolve(import.meta.dirname, '../results/viewer'),
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  plugins: [sitePages()]
})
