import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { Benchmark, ScoreRow } from '../data.js'
import { axisTitles, facetGrid } from '../facets.js'
import type { Data, Shape } from '../shared/plotly.js'
import type { Styles } from '../style.js'
import type { CellComponent, ColumnDefinition } from '../shared/tabulator.js'
import { fdp, field, median, pivot, pooled, round1, scoredDatasets } from '../tables.js'
import { decimalColumn, htmlColumn, integerColumn, tabs, wrapName } from './common.js'

const GROUPS = [
  ['All contrasts (impute)', 'the methods that compute every protein and contrast pair (All contrasts (impute))'],
  ['Any contrasts', 'all methods, also those that compute only some protein and contrast pairs (Any contrasts)']
] as const

const VIEWS = [
  ['rank', 'Rank'],
  ['fdr5', 'FDR 5%'],
  ['fdr10', 'FDR 10%'],
  ['pAUC_10', 'pAUC_10 and contrasts computed'],
  ['pAUC_5', 'pAUC_5 and contrasts computed']
] as const

type Cutoff = 5 | 10

function calls (row: ScoreRow, cutoff: Cutoff): { tp: number; fp: number } {
  return cutoff === 5 ? { tp: row.TP_FDR_5, fp: row.FP_FDR_5 } : { tp: row.TP_FDR_10, fp: row.FP_FDR_10 }
}

/** pAUC_10 on every dataset, its mean and rank within the group (table summary_rank); the best of each column bold. */
function rankView (benchmark: Benchmark, group: string, groupText: string, datasets: string[]): TemplateResult {
  const values = pivot(pooled(benchmark.scores), row => row.model_name, row => row.dataset, row => row.pAUC_10)
  const rows = benchmark.summaryRank.filter(row => row.group === group).map(row => ({
    rank: row.rank,
    method: row.method,
    ...Object.fromEntries(datasets.map(dataset => [field(dataset), values.get(row.method)?.get(dataset) ?? null])),
    mean: row.mean_pAUC_10
  }))
  const bold = (name: string) => {
    const best = Math.max(...rows.map(row => (row as Record<string, unknown>)[name] as number | null ?? -Infinity))
    return (cell: CellComponent) => {
      const value = cell.getValue() as number | null
      return value === best ? `<b>${round1(value)}</b>` : round1(value)
    }
  }
  const columns: ColumnDefinition[] = [
    integerColumn('rank', 'rank', { frozen: true }),
    { title: 'method', field: 'method', frozen: true },
    ...datasets.map(dataset => decimalColumn(wrapName(dataset), field(dataset), { formatter: bold(field(dataset)) })),
    decimalColumn('mean', 'mean', { formatter: bold('mean') })
  ]
  return html`<bench-table .columns=${columns} .rows=${rows}
    caption=${`pAUC_10 of ${groupText} on every dataset, ranking by p-value signed by the fold change (scaled.p_value), all contrasts of a dataset pooled; empty where the dataset does not provide the method's input. mean: over the datasets the method ran on; rank: by that mean, within this group; the best value of each column in bold. A method that ran on fewer datasets is averaged over fewer and different ones.`}></bench-table>`
}

/** True positives over the FDP at the FDR cutoff: one panel per dataset, one point per method. */
function fdrView (
  benchmark: Benchmark, styles: Styles, methods: string[], groupText: string, datasets: string[], cutoff: Cutoff
): TemplateResult {
  const rows = pooled(benchmark.scores).filter(row => methods.includes(row.model_name))
  const grid = facetGrid(datasets, 4, 200)
  axisTitles(grid, `FDP at FDR ${cutoff}% (%)`, `TP at FDR ${cutoff}%`)
  const traces: Data[] = []
  const shown = new Set<string>()
  const shapes: Partial<Shape>[] = []
  grid.facets.forEach((facet, i) => {
    const dataset = datasets[i]
    shapes.push({
      type: 'line', xref: facet.x as 'x', yref: `${facet.y} domain` as 'y', x0: cutoff, x1: cutoff, y0: 0, y1: 1,
      line: { dash: 'dash', color: '#888', width: 1 }
    })
    for (const method of styles.sort(methods)) {
      const row = rows.find(r => r.model_name === method && r.dataset === dataset)
      if (!row) continue
      const { tp, fp } = calls(row, cutoff)
      const share = fdp(tp, fp)
      if (share === null) continue
      traces.push({
        type: 'scatter', mode: 'markers', x: [share], y: [tp], xaxis: facet.x, yaxis: facet.y,
        name: method, legendgroup: method, showlegend: !shown.has(method), marker: styles.marker(method),
        hovertemplate: `${method}<br>TP %{y}, FP ${fp}<br>FDP %{x:.1f}%<extra>${dataset}</extra>`
      })
      shown.add(method)
    }
  })
  const table = pivot(rows, row => row.model_name, row => row.dataset, row => {
    const { tp, fp } = calls(row, cutoff)
    const share = fdp(tp, fp)
    return `${tp} / ${fp}<br>${share === null ? '' : `${share.toFixed(1)}%`}`
  })
  const tableRows = methods.map(method => ({
    method,
    ...Object.fromEntries(datasets.map(dataset => [field(dataset), table.get(method)?.get(dataset) ?? '']))
  }))
  return html`
    <bench-plot .traces=${traces} .layout=${{ ...grid.layout, shapes }}
      caption=${`True positives against the false discovery proportion at an FDR of ${cutoff}% for ${groupText}, one panel per dataset, all contrasts of a dataset pooled. Each point is one method. Up is more discoveries, left fewer false ones; right of the dashed line the method reports more false discoveries than its FDR of ${cutoff}% allows. Axes differ between panels; click the legend to hide methods.`}></bench-plot>
    <bench-table .columns=${[
      { title: 'method', field: 'method', frozen: true },
      ...datasets.map(dataset => htmlColumn(wrapName(dataset), field(dataset)))
    ]} .rows=${tableRows}
      caption=${`Discoveries at an FDR of ${cutoff}%: true positives / false positives, the protein and contrast pairs with FDR <= ${cutoff / 100} among the changed and the unchanged proteins, all contrasts of a dataset pooled; below them the FDP = FP / (TP + FP), which should not exceed ${cutoff}%. FDR as reported by each method. Rows in the order of the Rank view.`}></bench-table>`
}

/** One score of every method on every dataset, next to the contrasts computed it is scored on; sorted by the median. */
function metricView (
  benchmark: Benchmark, methods: string[], groupText: string, datasets: string[], metric: 'pAUC_10' | 'pAUC_5'
): TemplateResult {
  const rows = pooled(benchmark.scores).filter(row => methods.includes(row.model_name))
  const cells = pivot(rows, row => row.model_name, row => row.dataset, row => row)
  const tableRows = methods.map(method => {
    const byDataset = cells.get(method)
    const values = datasets.map(dataset => byDataset?.get(dataset)?.[metric] ?? null)
    return {
      method,
      ...Object.fromEntries(datasets.flatMap(dataset => [
        [field(dataset, metric), byDataset?.get(dataset)?.[metric] ?? null],
        [field(dataset, 'contrasts'), byDataset?.get(dataset)?.n_total ?? null]
      ])),
      median: median(values.filter((value): value is number => value !== null))
    }
  }).sort((a, b) => (b.median ?? -Infinity) - (a.median ?? -Infinity))
  const columns: ColumnDefinition[] = [
    { title: 'method', field: 'method', frozen: true },
    ...datasets.map(dataset => ({
      title: wrapName(dataset),
      columns: [
        decimalColumn(metric, field(dataset, metric)),
        integerColumn('contrasts computed', field(dataset, 'contrasts'))
      ]
    })),
    decimalColumn('median', 'median')
  ]
  const cutoff = metric === 'pAUC_10' ? '0.1' : '0.05'
  return html`<bench-table .columns=${columns} .rows=${tableRows}
    caption=${`${metric} of ${groupText} on every dataset, ranking by p-value signed by the fold change (scaled.p_value), all contrasts of a dataset pooled; empty where the dataset does not provide the method's input. Sorted by the median over the datasets the method ran on. ${metric}: partial area under the ROC curve up to a false positive rate of ${cutoff}. Next to each score, contrasts computed: the protein and contrast pairs with a p-value, which the method is scored on; the Pareto front view of each dataset compares the methods on the same pairs.`}></bench-table>`
}

export function summaryPage (
  benchmark: Benchmark, styles: Styles, parts: string[], go: (parts: string[]) => void
): TemplateResult {
  const groupIndex = parts[0] === '1' ? 1 : 0
  const view = VIEWS.find(([key]) => key === parts[1])?.[0] ?? 'rank'
  const [group, groupText] = GROUPS[groupIndex]
  const datasets = scoredDatasets(benchmark.datasets, benchmark.scores)
  const methods = benchmark.summaryRank.filter(row => row.group === group).map(row => row.method)
  const body = view === 'rank'
    ? rankView(benchmark, group, groupText, datasets)
    : view === 'fdr5' || view === 'fdr10'
      ? fdrView(benchmark, styles, methods, groupText, datasets, view === 'fdr5' ? 5 : 10)
      : metricView(benchmark, methods, groupText, datasets, view)
  return html`
    <p class="lead">
      Methods that compute every protein and contrast pair, also where a group has no observations, are compared under
      <b>All contrasts (impute)</b>; <b>Any contrasts</b> compares all methods, also those that compute only some pairs.
      A method computes every pair if, on every dataset it ran on, it computes at least 99.5% of the pairs with an
      observed value in at least one of the two compared groups.
    </p>
    ${tabs(GROUPS.map(([name], i) => [String(i), name] as const), String(groupIndex), key => go([key, view]))}
    ${tabs(VIEWS, view, key => go([String(groupIndex), key]))}
    ${body}`
}
