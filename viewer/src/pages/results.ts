import { html, nothing } from 'lit'
import type { TemplateResult } from 'lit'
import type { Benchmark, DatasetRow } from '../data.js'
import { axisTitles, facetGrid } from '../facets.js'
import type { Data, Layout } from '../plotly.js'
import type { Styles } from '../style.js'
import type { ColumnDefinition } from '../tabulator.js'
import { RANKING_SCORES, fdp, field, pivot, pooled } from '../tables.js'
import { decimalColumn, htmlColumn, integerColumn, tabs } from './common.js'

const FRONT = '#e34948'
const ALL = 'all'

/** True positives (FDP) at FDR 5% of every method on every dataset; the top row sums over the datasets. */
function allMethodsView (benchmark: Benchmark, styles: Styles): TemplateResult {
  const rows = pooled(benchmark.scores)
  const methods = styles.sort(rows.map(row => row.model_name))
  const datasets = benchmark.datasets.map(row => row.dataset).filter(dataset => rows.some(row => row.dataset === dataset))
  const cell = (tp: number, fp: number) => `${tp} (${(fdp(tp, fp) ?? 0).toFixed(1)}%)`
  const cells = pivot(rows, row => row.dataset, row => row.model_name, row => cell(row.TP_FDR_5, row.FP_FDR_5))
  const totals = methods.map(method => {
    const ran = rows.filter(row => row.model_name === method)
    const tp = ran.reduce((sum, row) => sum + row.TP_FDR_5, 0)
    const fp = ran.reduce((sum, row) => sum + row.FP_FDR_5, 0)
    return { method, tp, fp, ran: ran.length }
  })
  const fewer = (ran: number, separator: string) =>
    ran < datasets.length ? `${separator}${ran} of ${datasets.length} datasets` : ''
  const total = totals.map(({ method, tp, fp, ran }) => [field(method), `<b>${cell(tp, fp)}</b>${fewer(ran, '<br>')}`])
  // hover: the method's TP and FDP on every dataset, a column each; non-breaking spaces keep the columns aligned
  const byMethod = pivot(rows, row => row.model_name, row => row.dataset, row => row)
  const pad = (text: string, width: number, end = false) =>
    end ? text.padEnd(width, ' ') : text.padStart(width, ' ')
  const nameWidth = Math.max(...datasets.map(dataset => dataset.length))
  const perDataset = (method: string) => datasets.map(dataset => {
    const row = byMethod.get(method)?.get(dataset)
    const share = row ? fdp(row.TP_FDR_5, row.FP_FDR_5) : null
    const fdpText = share === null ? pad('–', 6) : pad(`${share.toFixed(1)}%`, 6)
    return `${pad(dataset, nameWidth, true)} ${pad(row ? String(row.TP_FDR_5) : '–', 5)} ` +
      (share !== null && share > 5 ? `<b>${fdpText}</b>` : fdpText)
  }).join('<br>')
  const header = `${pad('dataset', nameWidth, true)} ${pad('TP', 5)} ${pad('FDP', 6)}`
  const traces: Data[] = totals.map(({ method, tp, fp, ran }) => ({
    type: 'scatter', mode: 'text+markers', x: [fdp(tp, fp) ?? 0], y: [tp],
    text: [method.replace(/^prolfqua_/, '') + fewer(ran, ', ')], textposition: 'top center', textfont: { size: 10 },
    name: method, marker: styles.marker(method, 11), cliponaxis: false,
    hovertemplate: `<b>${method}</b>: TP ${tp}, FP ${fp}, FDP ${(fdp(tp, fp) ?? 0).toFixed(1)}%${fewer(ran, ', ')}<br><br>` +
      `${header}<br>${perDataset(method)}<extra></extra>`
  }))
  const layout: Partial<Layout> = {
    height: 560,
    hoverlabel: { font: { family: 'ui-monospace, Menlo, monospace', size: 11 }, align: 'left' },
    xaxis: { title: { text: 'FDP at FDR 5%, all datasets (%)' } },
    yaxis: { title: { text: 'TP at FDR 5%, all datasets' } },
    shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: 5, x1: 5, y0: 0, y1: 1, line: { dash: 'dash', color: '#888', width: 1 } }]
  }
  const tableRows = [
    { dataset: '<b>all datasets</b>', ...Object.fromEntries(total) },
    ...datasets.map(dataset => ({
      dataset,
      ...Object.fromEntries(methods.map(method => [field(method), cells.get(dataset)?.get(method) ?? '']))
    }))
  ]
  const columns: ColumnDefinition[] = [
    { title: 'dataset', field: 'dataset', frozen: true, formatter: 'html' },
    ...methods.map(method => htmlColumn(method.replace(/^prolfqua_/, ''), field(method)))
  ]
  return html`<bench-plot .traces=${traces} .layout=${layout}
    caption=${`True positives against the false discovery proportion at an FDR of 5%, all datasets: the true and false positives of each method summed over the datasets it ran on (top row of the table below). Each point is one method; hover it for its TP and FDP on every dataset, FDP above 5% in bold; methods that ran on fewer than ${datasets.length} datasets are summed over fewer and say so in their label. Up is more discoveries, left fewer false ones; right of the dashed line the method reports more false discoveries than its FDR of 5% allows.`}></bench-plot>
    <bench-table class="small" .columns=${columns} .rows=${tableRows}
    caption=${`True positives at an FDR of 5% and, in parentheses, the false discovery proportion FDP = FP / (TP + FP) of every method on every dataset, all contrasts of a dataset pooled; empty where the dataset does not provide the method's input; prolfqua methods without their prolfqua_ prefix. Top row, all datasets: the true and false positives summed over the datasets the method ran on, with their number where it ran on fewer than ${datasets.length}, and the FDP of those sums. FDR as reported by each method; an FDP above 5% means more false discoveries than the FDR allows.`}></bench-table>`
}

function dataView (benchmark: Benchmark, dataset: DatasetRow): TemplateResult {
  const steps = benchmark.preprocessing.filter(row => row.dataset === dataset.dataset)
  const methods = benchmark.methods.filter(row => row.dataset === dataset.dataset)
  return html`
    <p>${dataset.description}; input: ${dataset.input_file}.</p>
    <ul>${steps.map(row => html`<li>${row.step}</li>`)}</ul>
    <bench-table caption=${`The ${methods.length} methods fitted to ${dataset.dataset}, with the wall time and peak memory of the fit.`}
      .columns=${[
        { title: 'method', field: 'method', frozen: true },
        { title: 'tool version', field: 'tool_version' },
        { title: 'level', field: 'level' },
        { title: 'input', field: 'input' },
        decimalColumn('fit (s)', 'fit_seconds'),
        integerColumn('peak memory (MB)', 'fit_max_rss_mb')
      ]}
      .rows=${methods}></bench-table>`
}

function scoresView (benchmark: Benchmark, dataset: DatasetRow, pooledText: string): TemplateResult {
  const rows = benchmark.scores.filter(row => row.dataset === dataset.dataset && row.contrast === 'all')
  const byModel = pivot(rows, row => row.model_name, row => row.score, row => row)
  const tableRows = [...byModel].map(([model, scores]) => ({
    model,
    level: scores.get('scaled.p_value')?.level ?? '',
    contrasts: scores.get('scaled.p_value')?.n_total ?? null,
    ...Object.fromEntries(RANKING_SCORES.flatMap(score => [
      [field('AUC', score), scores.get(score)?.AUC ?? null],
      [field('pAUC_10', score), scores.get(score)?.pAUC_10 ?? null]
    ]))
  })).sort((a, b) => ((b as Record<string, unknown>)[field('pAUC_10', 'scaled.p_value')] as number) -
    ((a as Record<string, unknown>)[field('pAUC_10', 'scaled.p_value')] as number))
  const columns: ColumnDefinition[] = [
    { title: 'model', field: 'model', frozen: true },
    { title: 'level', field: 'level' },
    integerColumn('contrasts computed', 'contrasts'),
    ...(['AUC', 'pAUC_10'] as const).map(metric => ({
      title: metric,
      columns: RANKING_SCORES.map(score => decimalColumn(score, field(metric, score)))
    }))
  ]
  return html`<bench-table .columns=${columns} .rows=${tableRows}
    caption=${`Ranking scores on ${dataset.dataset}, ${pooledText}, sorted by pAUC_10 of scaled.p_value. AUC is the area under the ROC curve and pAUC_10 the partial area up to a false positive rate of 0.1, both on a 0 to 100 scale, for ranking by fold change, scaled p-value and t statistic. Contrasts computed: protein and contrast pairs with a p-value.`}></bench-table>`
}

/** pAUC_5 against contrasts computed with the Pareto front, then the methods on the same contrasts. */
function paretoView (benchmark: Benchmark, styles: Styles, dataset: DatasetRow, pooledText: string): TemplateResult {
  const points = benchmark.pareto.filter(row => row.dataset === dataset.dataset)
  const grid = facetGrid([...RANKING_SCORES], 1, 280)
  axisTitles(grid, 'pAUC_5 (all contrasts pooled)', 'contrasts computed')
  const traces: Data[] = []
  grid.facets.forEach((facet, i) => {
    const panel = points.filter(row => row.score === RANKING_SCORES[i])
    const front = panel.filter(row => row.on_front).sort((a, b) => a.pAUC_5 - b.pAUC_5)
    traces.push({
      type: 'scatter', mode: 'lines', x: front.map(row => row.pAUC_5), y: front.map(row => row.contrasts),
      xaxis: facet.x, yaxis: facet.y, line: { shape: 'vh', color: FRONT, width: 2 },
      name: 'Pareto front', legendgroup: 'front', showlegend: i === 0, hoverinfo: 'skip'
    })
    for (const method of styles.sort(panel.map(row => row.method))) {
      const row = panel.find(r => r.method === method)
      if (!row) continue
      traces.push({
        type: 'scatter', mode: row.on_front ? 'text+markers' : 'markers', x: [row.pAUC_5], y: [row.contrasts],
        text: [method], textposition: 'top right', textfont: { size: 10 }, xaxis: facet.x, yaxis: facet.y,
        name: method, legendgroup: method, showlegend: i === 0, marker: styles.marker(method, 10),
        hovertemplate: `${method}<br>pAUC_5 %{x:.1f}<br>%{y} contrasts<extra>${row.score}</extra>`
      })
    }
  })
  return html`
    <bench-plot .traces=${traces} .layout=${grid.layout}
      caption=${`Ranking accuracy against the number of contrasts computed on ${dataset.dataset}. Each point is one method. x: pAUC_5, the partial area under the ROC curve up to a false positive rate of 0.05 (0 to 100), ${pooledText}; the ROC curve separates ${dataset.positive} proteins (changed) from ${dataset.negative} proteins (unchanged). y: contrasts computed, the protein and contrast pairs with a result. Panels rank proteins by fold change (log_fc), by p-value signed by the fold change (scaled.p_value) and by t statistic. The red staircase is the Pareto front: no other method has both a higher pAUC_5 and more contrasts computed; its methods are labelled.`}></bench-plot>
    ${samePairsPlot(benchmark, styles, dataset, pooledText)}`
}

function samePairsPlot (benchmark: Benchmark, styles: Styles, dataset: DatasetRow, pooledText: string): TemplateResult | typeof nothing {
  const rows = benchmark.samePairs.filter(row => row.dataset === dataset.dataset && row.score === 'scaled.p_value')
  if (rows.length === 0) return nothing
  const panels = [...new Map(rows.map(row => [`${row.front_method}: ${row.contrasts} contrasts`, row]))]
    .sort(([, a], [, b]) => b.contrasts - a.contrasts)
  const grid = facetGrid(panels.map(([title]) => title), 1, 90, { x: 0.04, y: 50 })
  const layout = grid.layout as Record<string, Record<string, unknown>>
  const traces: Data[] = []
  grid.facets.forEach((facet, i) => {
    const front = panels[i][1]
    const panel = rows.filter(row => row.front_method === front.front_method && row.contrasts === front.contrasts)
      .sort((a, b) => a.pAUC_5 - b.pAUC_5)
    layout[facet.yaxis] = { ...layout[facet.yaxis], range: [-1.2, 1.2], showticklabels: false, showgrid: false, zeroline: false }
    traces.push({
      type: 'scatter', mode: 'lines', x: [panel[0].pAUC_5, panel[panel.length - 1].pAUC_5], y: [0, 0],
      xaxis: facet.x, yaxis: facet.y, line: { dash: 'dash', color: '#666', width: 1 }, showlegend: false, hoverinfo: 'skip'
    })
    panel.forEach((row, rank) => {
      traces.push({
        type: 'scatter', mode: 'text+markers', x: [row.pAUC_5], y: [0], text: [row.method],
        textposition: rank % 2 ? 'bottom center' : 'top center', textfont: { size: 10 },
        xaxis: facet.x, yaxis: facet.y, name: row.method, legendgroup: row.method, showlegend: false,
        marker: styles.marker(row.method, 10),
        hovertemplate: `${row.method}<br>pAUC_5 %{x:.1f}<extra>${front.front_method}</extra>`
      })
    })
    const own = panel.find(row => row.method === front.front_method)
    if (own) {
      traces.push({
        type: 'scatter', mode: 'markers', x: [own.pAUC_5], y: [0], xaxis: facet.x, yaxis: facet.y, showlegend: false,
        marker: { symbol: 'circle-open', size: 20, color: FRONT, line: { width: 2, color: FRONT } }, hoverinfo: 'skip'
      })
    }
  })
  return html`<bench-plot .traces=${traces} .layout=${{ ...grid.layout, showlegend: false }}
    caption=${`Ranking accuracy on the same contrasts on ${dataset.dataset}, ranking by scaled p-value. Each panel is one set of contrasts: those computed by a method on the Pareto front (red circle), with their number in the panel title. On the dashed line are the methods that compute all these contrasts, the same or more, scored on these contrasts only (pAUC_5, ${pooledText}); each panel has its own x axis. A method to the right of the red circle ranks these contrasts better: the front method's position then comes from computing fewer, easier contrasts rather than from ranking them better.`}></bench-plot>`
}

type AddedRow = Benchmark['addedPairs'][number]

/** The pairs each larger front set adds, then the calls at FDR 5% of every method on them. */
function addedView (benchmark: Benchmark, dataset: DatasetRow): TemplateResult {
  const rows = benchmark.addedPairs.filter(row => row.dataset === dataset.dataset)
  const keyOf = (row: AddedRow) => `${row.from_method} → ${row.to_method}`
  // one row per step, in the order of the larger set; its counts of added pairs are the same for every method
  const steps = [...new Map(rows.map(row => [keyOf(row), row])).values()].sort((a, b) => a.to_contrasts - b.to_contrasts)
  const stepName = (step: AddedRow) =>
    `${step.from_method} (${step.from_contrasts}) → ${step.to_method} (${step.to_contrasts})`
  const positives = (step: AddedRow) => step.TP + step.FN
  const negatives = (step: AddedRow) => step.FP + step.TN
  const notScored = (step: AddedRow) => step.added - positives(step) - negatives(step)
  const unscoredRule = `proteins with fewer than ${dataset.min_peptides} peptides, or whose species is neither ` +
    `${dataset.positive} nor ${dataset.negative} (another species, several or none)`

  // first bar: the scored pairs of the smallest front set, its contrasts computed; then one bar per step
  const start = steps.length
    ? benchmark.scores.find(row => row.dataset === dataset.dataset && row.model_name === steps[0].from_method &&
      row.contrast === 'all' && row.score === 'scaled.p_value')
    : undefined
  const bars = [
    ...(start
      ? [{ label: `${start.model_name} (${start.n_total})`, changed: start.n_TP, unchanged: start.n_TN, unscored: 0, dropped: 0 }]
      : []),
    ...steps.map(step => ({
      label: `→ ${step.to_method} (${step.to_contrasts})`,
      changed: positives(step),
      unchanged: negatives(step),
      unscored: notScored(step),
      dropped: step.dropped
    }))
  ]
  type Bar = typeof bars[number]
  const parts: [string, string, (bar: Bar) => number, string][] = [
    [`${dataset.positive} (changed)`, '#1b9e77', bar => bar.changed, 'scored'],
    [`${dataset.negative} (unchanged)`, FRONT, bar => bar.unchanged, 'scored'],
    [`not scored: fewer than ${dataset.min_peptides} peptides, or species neither ${dataset.positive} nor ${dataset.negative}`,
      '#bbbbbb', bar => bar.unscored, unscoredRule],
    ['dropped', '#555555', bar => -bar.dropped, 'pairs of the smaller set that the larger one does not compute']
  ]
  const summary: Data[] = parts.map(([label, color, value, meaning]) => ({
    type: 'bar', orientation: 'h', y: bars.map(bar => bar.label), x: bars.map(value), name: label, marker: { color },
    customdata: bars.map(bar => Math.abs(value(bar))),
    hovertemplate: `%{y}<br>${label.split(':')[0]}: %{customdata} pairs<br>${meaning}<extra></extra>`
  }))
  const summaryLayout: Partial<Layout> = {
    height: 130 + 36 * bars.length,
    barmode: 'relative',
    margin: { t: 60, b: 60, l: 70, r: 20 },
    yaxis: { autorange: 'reversed', automargin: true },
    xaxis: { title: { text: 'protein and contrast pairs: the smallest front set, then what each step adds (dropped to the left)' } },
    legend: { orientation: 'h', y: 1.02, yanchor: 'bottom', x: 0 }
  }

  const titles = steps.map(step => `${stepName(step)}: +${step.added} pairs, of them ${positives(step) + negatives(step)} ` +
    `scored (${positives(step)} ${dataset.positive}, ${negatives(step)} ${dataset.negative}) and ${notScored(step)} not scored` +
    (step.dropped > 0 ? `; ${step.dropped} dropped` : ''))
  const heights = steps.map(step => 18 * rows.filter(row => keyOf(row) === keyOf(step)).length + 20)
  const grid = facetGrid(titles, 1, heights, { x: 0.04, y: 60 })
  axisTitles(grid, `pairs added: ${dataset.negative} to the left, ${dataset.positive} to the right`, '')
  const traces: Data[] = []
  // called next to zero, not called outside: TP and FN to the right, FP and TN to the left
  const calls = [
    ['TP', `${dataset.positive} called (TP)`, '#1b9e77', 1],
    ['FN', `${dataset.positive} not called (FN)`, '#b8e0d2', 1],
    ['FP', `${dataset.negative} called (FP)`, FRONT, -1],
    ['TN', `${dataset.negative} not called (TN)`, '#f5c6c5', -1]
  ] as const
  grid.facets.forEach((facet, i) => {
    const step = rows.filter(row => keyOf(row) === keyOf(steps[i])).sort((a, b) => a.TP - b.TP)
    for (const [call, label, color, sign] of calls) {
      traces.push({
        type: 'bar', orientation: 'h', y: step.map(row => row.method), x: step.map(row => sign * row[call]),
        xaxis: facet.x, yaxis: facet.y, name: label, legendgroup: call, showlegend: i === 0, marker: { color },
        customdata: step.map(row => row[call]), hovertemplate: `%{y}<br>${call} %{customdata}<extra></extra>`
      })
    }
  })
  const layout: Partial<Layout> = { ...grid.layout, barmode: 'relative', legend: { orientation: 'h', y: 1.02, yanchor: 'bottom' } }
  return html`
    <bench-plot .traces=${summary} .layout=${summaryLayout}
      caption=${`The protein and contrast pairs of the Pareto-front methods on ${dataset.dataset} (view Pareto front), ordered by contrasts computed. First bar: the contrasts computed by the smallest front set, its scored ${dataset.positive} (changed) and ${dataset.negative} (unchanged) pairs. Then one bar per step to the next larger front set: right of zero the pairs it adds, left of zero the pairs of the smaller set it does not compute (dropped). Not scored (grey): pairs of ${unscoredRule}. The methods fit these proteins, but their pairs count neither in contrasts computed nor in any score; so a step adds more pairs than the difference in contrasts computed, which is its scored pairs minus the scored pairs it drops.`}></bench-plot>
    <bench-plot .traces=${traces} .layout=${layout}
      caption=${`What the methods do with the scored pairs each step adds, on ${dataset.dataset}; the not-scored pairs (${unscoredRule}) are left out. One panel per step, rows: the methods that compute every pair of the larger set, ordered by true positives. Right of zero the added ${dataset.positive} pairs, called at an FDR of 5% (TP) or not (FN); left of zero the added ${dataset.negative} pairs, called (FP) or not (TN). FDR as each method reports it.`}></bench-plot>`
}

function rocView (benchmark: Benchmark, styles: Styles, dataset: DatasetRow, pooledText: string): TemplateResult {
  const curves = benchmark.curves.filter(row => row.dataset === dataset.dataset && row.curve === 'ROC')
  const grid = facetGrid([...RANKING_SCORES], 3, 460)
  axisTitles(grid, 'false positive rate', 'true positive rate')
  const layout = grid.layout as Record<string, Record<string, unknown>>
  const traces: Data[] = []
  grid.facets.forEach((facet, i) => {
    layout[facet.xaxis] = { ...layout[facet.xaxis], range: [0, 0.2] }
    layout[facet.yaxis] = { ...layout[facet.yaxis], range: [0, 1] }
    const panel = curves.filter(row => row.score === RANKING_SCORES[i])
    for (const method of styles.sort(panel.map(row => row.method))) {
      const line = panel.filter(row => row.method === method)
      traces.push({
        type: 'scattergl', mode: 'lines', x: line.map(row => row.x), y: line.map(row => row.y),
        xaxis: facet.x, yaxis: facet.y, name: method, legendgroup: method, showlegend: i === 0,
        line: { ...styles.line(method), shape: 'hv' }, hovertemplate: `${method}<br>FPR %{x:.3f}, TPR %{y:.3f}<extra></extra>`
      })
    }
  })
  return html`<bench-plot .traces=${traces} .layout=${grid.layout}
    caption=${`ROC curves on ${dataset.dataset}, ${pooledText}. y: fraction of ${dataset.positive} proteins (changed) ranked above a threshold, the true positive rate; x: fraction of ${dataset.negative} proteins (unchanged) above it, the false positive rate, shown up to 0.2. One curve per method; panels rank by fold change, scaled p-value and t statistic.`}></bench-plot>`
}

function calibrationView (benchmark: Benchmark, styles: Styles, dataset: DatasetRow, pooledText: string): TemplateResult {
  const curves = benchmark.curves.filter(row => row.dataset === dataset.dataset && row.curve === 'FDP')
  const traces: Data[] = styles.sort(curves.map(row => row.method)).map(method => {
    const line = curves.filter(row => row.method === method)
    return {
      type: 'scattergl', mode: 'lines', x: line.map(row => row.x), y: line.map(row => row.y), name: method,
      line: { ...styles.line(method), shape: 'hv' }, hovertemplate: `${method}<br>FDR %{x:.3f}, FDP %{y:.3f}<extra></extra>`
    }
  })
  // the diagonal and both axes up to the largest nominal FDR of the curves
  const end = Math.max(...curves.map(row => row.x))
  const layout: Partial<Layout> = {
    height: 620,
    xaxis: { title: { text: 'nominal FDR' }, range: [0, end] },
    yaxis: { title: { text: 'false discovery proportion' }, rangemode: 'tozero' },
    shapes: [{ type: 'line', x0: 0, y0: 0, x1: end, y1: end, line: { color: '#999', width: 1 } }]
  }
  return html`<bench-plot .traces=${traces} .layout=${layout}
    caption=${`Calibration of the FDR each method reports on ${dataset.dataset}, ${pooledText}. x: nominal FDR threshold; y: fraction of ${dataset.negative} proteins (unchanged) among the proteins called significant at that threshold, the false discovery proportion. A calibrated FDR lies on the grey diagonal; curves above it are anti-conservative, with more false discoveries than the FDR promises.`}></bench-plot>`
}

export function resultsPage (
  benchmark: Benchmark, styles: Styles, parts: string[], go: (parts: string[]) => void
): TemplateResult {
  const dataset = benchmark.datasets.find(row => row.dataset === parts[0])
  const datasetTabs = [[ALL, 'All methods at FDR 5%'], ...benchmark.datasets.map(row => [row.dataset, row.dataset] as const)] as const
  const picker = tabs(datasetTabs, dataset?.dataset ?? ALL, key => go(key === ALL ? [] : [key, parts[1] ?? 'data']))
  if (!dataset) return html`${picker}${allMethodsView(benchmark, styles)}`
  const contrasts = new Set(benchmark.scores.filter(row => row.dataset === dataset.dataset && row.contrast !== 'all')
    .map(row => row.contrast)).size
  const pooledText = contrasts === 1 ? 'one contrast' : `all ${contrasts} contrasts pooled`
  const hasAdded = benchmark.addedPairs.some(row => row.dataset === dataset.dataset)
  const views = [
    ['data', 'Data'],
    ['scores', 'Scores'],
    ['pareto', 'Pareto front'],
    ...(hasAdded ? [['added', 'Added pairs'] as const] : []),
    ['roc', 'ROC'],
    ['calibration', 'Calibration']
  ] as const
  const view = views.find(([key]) => key === parts[1])?.[0] ?? 'data'
  const body = {
    data: () => dataView(benchmark, dataset),
    scores: () => scoresView(benchmark, dataset, pooledText),
    pareto: () => paretoView(benchmark, styles, dataset, pooledText),
    added: () => addedView(benchmark, dataset),
    roc: () => rocView(benchmark, styles, dataset, pooledText),
    calibration: () => calibrationView(benchmark, styles, dataset, pooledText)
  }[view]()
  return html`${picker}<h2>${dataset.dataset}</h2>${tabs(views, view, key => go([dataset.dataset, key]))}${body}`
}
