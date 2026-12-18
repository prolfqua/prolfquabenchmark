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

// The dev server serves the pipeline's tables (rule viewer_tables, results/viewer/data) as data/; the built site reads
// them from the latest version of the Zenodo results record, so dist/ holds the app only.
export default defineConfig(({ command }) => ({
  base: './',
  publicDir: command === 'serve' ? resolve(import.meta.dirname, '../results/viewer') : false,
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  plugins: [sitePages()]
}))
