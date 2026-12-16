import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { ScoreRow } from '../data.js'
import { paddedRange, placeLabels } from '../labels.js'
import type { Data, Layout } from '../shared/plotly.js'
import type { Styles } from '../style.js'
import { fdp, pivot, totalsOver } from '../tables.js'

// True positives against FDP at FDR 5% of every method, summed over the datasets checked on the left: the viewer sums
// the counts of the checked datasets, as the top row of the all-methods table does for all.

const pad = (text: string, width: number, end = false) => end ? text.padEnd(width, ' ') : text.padStart(width, ' ')

const HEIGHT = 600
const MARGIN = { t: 30, l: 100, r: 20, b: 60 }
/** The plot area's width assumed for placing the labels; the figure is usually wider. */
const LABEL_WIDTH = 560

/** The figure for `datasets`: one point per method; hovering it lists its TP and FDP on each of these datasets. */
export function tpFdpFigure (
  rows: ScoreRow[], styles: Styles, datasets: string[]
): { traces: Data[]; layout: Partial<Layout> } {
  const methods = styles.sort(rows.map(row => row.model_name))
  const totals = totalsOver(rows, methods, datasets)
  const fewer = (ran: number, separator: string) =>
    ran < datasets.length ? `${separator}${ran} of ${datasets.length} datasets` : ''
  const byMethod = pivot(rows, row => row.model_name, row => row.dataset, row => row)
  const nameWidth = Math.max(7, ...datasets.map(dataset => dataset.length))
  const perDataset = (method: string) => datasets.map(dataset => {
    const row = byMethod.get(method)?.get(dataset)
    const share = row ? fdp(row.TP_FDR_5, row.FP_FDR_5) : null
    const fdpText = share === null ? pad('–', 6) : pad(`${share.toFixed(1)}%`, 6)
    return `${pad(dataset, nameWidth, true)} ${pad(row ? String(row.TP_FDR_5) : '–', 5)} ` +
      (share !== null && share > 5 ? `<b>${fdpText}</b>` : fdpText)
  }).join('<br>')
  const header = `${pad('dataset', nameWidth, true)} ${pad('TP', 5)} ${pad('FDP', 6)}`
  const points = totals.map(({ method, tp, fp, ran }) => ({
    method, tp, fp, ran, x: fdp(tp, fp) ?? 0, y: tp, text: method.replace(/^prolfqua_/, '') + fewer(ran, ', ')
  }))
  const xRange = paddedRange([...points.map(point => point.x), 5])
  const yRange = paddedRange(points.map(point => point.y))
  const positions = placeLabels(points, {
    x: xRange, y: yRange, width: LABEL_WIDTH, height: HEIGHT - MARGIN.t - MARGIN.b
  })
  const traces: Data[] = points.map(({ method, tp, fp, ran, x, y, text }, i) => ({
    type: 'scatter', mode: positions[i] ? 'text+markers' : 'markers', x: [x], y: [y],
    text: [text], textposition: positions[i] ?? undefined, textfont: { size: 10 },
    name: method, marker: styles.marker(method, 11),
    hovertemplate: `<b>${method}</b>: TP ${tp}, FP ${fp}, FDP ${x.toFixed(1)}%${fewer(ran, ', ')}<br><br>` +
      `${header}<br>${perDataset(method)}<extra></extra>`
  }))
  const which = datasets.length === 1 ? datasets[0] : `${datasets.length} datasets`
  const layout: Partial<Layout> = {
    height: HEIGHT,
    margin: MARGIN,
    hoverlabel: { font: { family: 'ui-monospace, Menlo, monospace', size: 11 }, align: 'left' },
    xaxis: { title: { text: `FDP at FDR 5%, ${which} (%)` }, range: xRange },
    yaxis: { title: { text: `TP at FDR 5%, ${which}` }, range: yRange },
    shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: 5, x1: 5, y0: 0, y1: 1, line: { dash: 'dash', color: '#888', width: 1 } }]
  }
  return { traces, layout }
}

/** The figure for the datasets checked on the left, with its caption. */
export function tpFdpView (rows: ScoreRow[], styles: Styles, datasets: string[]): TemplateResult {
  if (datasets.length === 0) return html`<p class="caption">Check at least one dataset on the left.</p>`
  const figure = tpFdpFigure(rows, styles, datasets)
  return html`<bench-plot .traces=${figure.traces} .layout=${figure.layout}
    caption=${'True positives against the false discovery proportion at an FDR of 5%, all contrasts of a dataset pooled, over the datasets checked on the left: TP and FP of each method summed over the checked datasets it ran on, and the FDP of those sums, FP / (TP + FP). Each point is one method; hover it for its TP and FDP on each checked dataset, FDP above 5% in bold. A method that ran on fewer of the checked datasets is summed over fewer and says so in its label. A label that would cover another label or point is left out; the legend and the hover name every point. Right of the dashed line the method reports more false discoveries than its FDR of 5% allows.'}></bench-plot>`
}
