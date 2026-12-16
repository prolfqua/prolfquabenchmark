import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { Benchmark } from '../data.js'
import type { Styles } from '../style.js'
import { decimalColumn, integerColumn } from './common.js'

export function methodsPage (benchmark: Benchmark, styles: Styles): TemplateResult {
  const datasetCount = new Set(benchmark.methods.map(row => row.dataset)).size
  const methods = styles.sort(benchmark.methods.map(row => row.method)).map(method => {
    const runs = benchmark.methods.filter(row => row.method === method)
    const { tool_version, level, input, description } = runs[0]
    return { method, family: styles.of(method).family, tool_version, level, input, datasets: runs.length, description }
  })
  return html`
    <bench-table caption=${`The ${methods.length} methods, with model family, tool version, model level, the input the method fits, the number of datasets it ran on (every dataset that provides its input, of ${datasetCount}) and a short description.`}
      .columns=${[
        { title: 'method', field: 'method', frozen: true },
        { title: 'family', field: 'family' },
        { title: 'tool version', field: 'tool_version' },
        { title: 'level', field: 'level' },
        { title: 'input', field: 'input' },
        integerColumn('datasets', 'datasets'),
        { title: 'description', field: 'description', width: 480, formatter: 'textarea' }
      ]}
      .rows=${methods}></bench-table>
    <h3>Scores and figures</h3>
    <ul>
      <li>Ranking scores: fold change (<code>log_fc</code>), p-value signed by the fold change (<code>scaled.p_value</code>), t statistic (<code>t_statistic</code>)</li>
      <li>AUC, pAUC_5, pAUC_10: area under the ROC curve, and partial area up to a false positive rate of 0.05 or 0.1, on a 0 to 100 scale, with all contrasts of a dataset pooled</li>
      <li>Contrasts computed: protein and contrast pairs with a result for the ranking score, all contrasts together; each method is scored on the pairs it computes, so pAUC_5 is plotted against this count</li>
      <li>Pareto front (red): the methods no other method beats on both pAUC_5 and contrasts computed</li>
      <li>Same pairs: the methods that test all the protein and contrast pairs of a front method (the same or more) are scored again on exactly these pairs</li>
      <li>Level: <code>protein</code> (model fitted to protein abundances), <code>peptide</code> (model fitted to peptides, one result per protein), <code>protein + peptide</code> (hurdle: intensity on proteins, detection on peptides)</li>
      <li>FDP vs FDR: the false discovery proportion at each nominal FDR; a calibrated FDR lies on the diagonal</li>
      <li>Encoding: colour is the model family of the prolfqua factory figure; point shape and line type tell the models of a family apart; external tools are dark grey with open shapes</li>
    </ul>
    <h3>Fits</h3>
    <bench-table caption="Every fit: dataset, method, wall time and peak memory."
      .columns=${[
        { title: 'dataset', field: 'dataset', headerFilter: 'input' },
        { title: 'method', field: 'method', headerFilter: 'input' },
        { title: 'tool version', field: 'tool_version' },
        decimalColumn('fit (s)', 'fit_seconds'),
        integerColumn('peak memory (MB)', 'fit_max_rss_mb')
      ]}
      .options=${{ pagination: true, paginationSize: 25 }}
      .rows=${benchmark.methods}></bench-table>`
}
