import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { Benchmark, HistoryHit } from '../data.js'
import { axisTitles, facetGrid } from '../facets.js'
import type { Data } from '../shared/plotly.js'
import type { Styles } from '../style.js'
import { decimalColumn, tabs } from './common.js'

const CUTOFFS = [['5', 'FDR 5%'], ['10', 'FDR 10%'], ['25', 'FDR 25%']] as const

/** One panel per dataset, `value` of every method at each prolfqua release. */
function releasePlot (
  hits: HistoryHit[], styles: Styles, releases: string[], value: (hit: HistoryHit) => number, label: string
): { traces: Data[]; layout: object } {
  const datasets = [...new Set(hits.map(hit => hit.dataset))].sort()
  const grid = facetGrid(datasets, 4, 200)
  axisTitles(grid, 'prolfqua release', label)
  const layout = grid.layout as Record<string, Record<string, unknown>>
  const traces: Data[] = []
  const shown = new Set<string>()
  grid.facets.forEach((facet, i) => {
    layout[facet.xaxis] = { ...layout[facet.xaxis], type: 'category', categoryorder: 'array', categoryarray: releases }
    const panel = hits.filter(hit => hit.dataset === datasets[i])
    for (const method of styles.sort(panel.map(hit => hit.method))) {
      const line = panel.filter(hit => hit.method === method).sort((a, b) => a.release - b.release)
      traces.push({
        type: 'scatter', mode: 'lines+markers', x: line.map(hit => hit.prolfqua_version), y: line.map(value),
        xaxis: facet.x, yaxis: facet.y, name: method, legendgroup: method, showlegend: !shown.has(method),
        marker: styles.marker(method, 8), line: styles.line(method, 1.2),
        hovertemplate: `${method}<br>prolfqua %{x}<br>${label} %{y:.1f}<extra>${datasets[i]}</extra>`
      })
      shown.add(method)
    }
  })
  return { traces, layout: grid.layout }
}

export function historyPage (
  benchmark: Benchmark, styles: Styles, parts: string[], go: (parts: string[]) => void
): TemplateResult {
  const cutoff = CUTOFFS.find(([key]) => key === parts[0])?.[0] ?? '5'
  const hits = benchmark.historyHits.filter(hit => hit.cutoff === Number(cutoff))
  const releases = [...new Map(benchmark.historyHits.map(hit => [hit.prolfqua_version, hit.release]))]
    .sort(([, a], [, b]) => a - b).map(([version]) => version)
  const tp = releasePlot(hits, styles, releases, hit => hit.TP, `TP at FDR ${cutoff}%`)
  const share = releasePlot(hits, styles, releases, hit => hit.FDP, `FDP at FDR ${cutoff}% (%)`)
  return html`
    <p class="lead">
      True positives and false discovery proportions of the prolfqua models at each recorded prolfqua release (from
      ${releases[0]} on, the first release run on the APB2 inputs), all contrasts of a dataset pooled; proDA and
      msqrob2 only at the latest release. A release gets a row when a prolfqua change can move a benchmark result.
    </p>
    ${tabs(CUTOFFS, cutoff, key => go([key]))}
    <bench-plot .traces=${tp.traces} .layout=${tp.layout}
      caption=${`True positives at an FDR of ${cutoff}% per prolfqua release, one panel per dataset.`}></bench-plot>
    <bench-plot .traces=${share.traces} .layout=${share.layout}
      caption=${`False discovery proportion at an FDR of ${cutoff}% per prolfqua release; above ${cutoff}% the method reports more false discoveries than its FDR allows.`}></bench-plot>
    <h3>Changes by version</h3>
    ${benchmark.changes.length === 0
      ? html`<p>No prolfqua change that can move a benchmark result is recorded since ${releases[0]}.</p>`
      : html`<bench-table .columns=${[
          { title: 'version', field: 'version' },
          { title: 'change', field: 'change', width: 520, formatter: 'textarea' },
          { title: 'methods', field: 'methods' }
        ]} .rows=${benchmark.changes}></bench-table>`}
    <h3>Timings</h3>
    <bench-table caption="Seconds of each timed prolfqua step per release."
      .columns=${[
        { title: 'prolfqua', field: 'prolfqua_version' },
        { title: 'date', field: 'date' },
        { title: 'dataset', field: 'dataset' },
        { title: 'step', field: 'step' },
        decimalColumn('seconds', 'seconds'),
        { title: 'platform', field: 'platform' }
      ]}
      .rows=${benchmark.historyTimings}></bench-table>`
}
