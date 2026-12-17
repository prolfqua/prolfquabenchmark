import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { Benchmark } from '../data.js'

export function overviewPage (benchmark: Benchmark): TemplateResult {
  const { datasets, methods, run } = benchmark
  const versions = [...new Set(methods.map(row => row.tool_version))].sort()
  const methodCount = new Set(methods.map(row => row.method)).size
  return html`
    <p class="lead">
      The benchmark pipeline (<code>make benchmark</code>; <code>workflow/Snakefile</code>,
      <code>config/config.yaml</code>) prepares each dataset once from its APB2 result and fits every method to the
      input it needs. This viewer scores, from the methods' contrasts, how well each method ranks proteins with a known
      change above unchanged ones: E. coli spiked
      into a human background in IonStar, UPS1 spiked into yeast in CPTAC, yeast into human in the ProteoBench
      single-cell data, yeast and E. coli into human in the ProteoBench three-species data (DIA on Orbitrap Astral and
      timsTOF, DDA on Q Exactive) and plasma data. Where yeast or E. coli decrease, the scores rank them by their negated
      fold change and statistic, like those that increase. The switches in the header bar choose the proteins scored:
      at least 1 or 2 peptides (the config scores proteins with at least 2), contaminants scored or left out.
    </p>
    <p>
      <b>Summary</b> compares the methods across datasets, <b>Benchresults</b> has the true positives and false
      discovery proportions of all methods, then one view per dataset, <b>Methods</b> lists the methods and defines the
      scores, <b>Score history</b> follows the prolfqua models across releases, and <b>Simulations</b> scores lm_impute and
      limpa under simulated missingness and checks the calibration of the prolfqua models on simulated data.
    </p>
    <bench-table
      caption=${`The ${datasets.length} datasets: the input, the species of the changed and unchanged proteins, and the protein and contrast pairs with an observed value in at least one compared group among the proteins scored under the switches.`}
      .columns=${[
        { title: 'dataset', field: 'dataset', frozen: true },
        { title: 'description', field: 'description', width: 340, formatter: 'textarea' },
        { title: 'input', field: 'input_file', width: 380, formatter: 'textarea' },
        { title: 'changed', field: 'positive' },
        { title: 'unchanged', field: 'negative' },
        { title: 'observed pairs', field: 'n_observed', hozAlign: 'right' }
      ]}
      .rows=${datasets}></bench-table>
    <h3>Provenance</h3>
    <table class="key-value">
      <tr><th>prolfquabenchmark</th><td>${run.prolfquabenchmark}</td></tr>
      <tr><th>Tables written</th><td>${run.written}</td></tr>
      <tr><th>Benchmarked</th><td>${versions.join(', ')}</td></tr>
      <tr><th>Datasets</th><td>${datasets.length}</td></tr>
      <tr><th>Methods</th><td>${methodCount}</td></tr>
    </table>`
}
