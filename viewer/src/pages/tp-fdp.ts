import { LitElement, html, nothing } from 'lit'
import type { PropertyValues, TemplateResult } from 'lit'
import type { Benchmark, ScoreRow } from '../data.js'
import type { Data, Layout } from '../plotly.js'
import type { Styles } from '../style.js'
import type { ColumnDefinition, Options } from '../tabulator.js'
import { fdp, pivot, pooled, totalsOver } from '../tables.js'

// True positives against FDP at FDR 5% of every method, summed over the datasets chosen in a table next to the
// figure: the viewer sums the counts of the selected datasets, as the top row of the all-methods table does for all.

const pad = (text: string, width: number, end = false) => end ? text.padEnd(width, ' ') : text.padStart(width, ' ')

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
  const traces: Data[] = totals.map(({ method, tp, fp, ran }) => ({
    type: 'scatter', mode: 'text+markers', x: [fdp(tp, fp) ?? 0], y: [tp],
    text: [method.replace(/^prolfqua_/, '') + fewer(ran, ', ')], textposition: 'top center', textfont: { size: 10 },
    name: method, marker: styles.marker(method, 11), cliponaxis: false,
    hovertemplate: `<b>${method}</b>: TP ${tp}, FP ${fp}, FDP ${(fdp(tp, fp) ?? 0).toFixed(1)}%${fewer(ran, ', ')}<br><br>` +
      `${header}<br>${perDataset(method)}<extra></extra>`
  }))
  const which = datasets.length === 1 ? datasets[0] : `${datasets.length} datasets`
  const layout: Partial<Layout> = {
    height: 600,
    hoverlabel: { font: { family: 'ui-monospace, Menlo, monospace', size: 11 }, align: 'left' },
    xaxis: { title: { text: `FDP at FDR 5%, ${which} (%)` } },
    yaxis: { title: { text: `TP at FDR 5%, ${which}` } },
    shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: 5, x1: 5, y0: 0, y1: 1, line: { dash: 'dash', color: '#888', width: 1 } }]
  }
  return { traces, layout }
}

const SELECTOR_OPTIONS: Options = { index: 'dataset', selectableRows: true, layout: 'fitDataTable' }
const SELECTOR_COLUMNS: ColumnDefinition[] = [
  { title: '', formatter: 'rowSelection', titleFormatter: 'rowSelection', hozAlign: 'center', headerSort: false, width: 36 },
  { title: 'dataset', field: 'dataset' },
  { title: 'changed', field: 'positive' },
  { title: 'unchanged', field: 'negative' }
]

/** The datasets table with a checkbox per dataset, and the figure for the checked ones. */
export class TpFdpSelection extends LitElement {
  static properties = {
    benchmark: { attribute: false },
    styles: { attribute: false },
    selected: { state: true }
  }

  benchmark?: Benchmark
  styles?: Styles
  selected: string[] = []
  private rows: ScoreRow[] = []
  private datasetRows: object[] = []

  createRenderRoot (): this { return this }

  willUpdate (changed: PropertyValues<this>): void {
    if (!changed.has('benchmark') || !this.benchmark) return
    this.rows = pooled(this.benchmark.scores)
    const scored = new Set(this.rows.map(row => row.dataset))
    // the table keeps the same rows while the selection changes, so it is not built again
    this.datasetRows = this.benchmark.datasets.filter(row => scored.has(row.dataset))
      .map(({ dataset, positive, negative }) => ({ dataset, positive, negative }))
    this.selected = this.datasetRows.map(row => (row as { dataset: string }).dataset)
  }

  render (): TemplateResult | typeof nothing {
    if (!this.styles) return nothing
    // the selection in the order of the table
    const order = this.datasetRows.map(row => (row as { dataset: string }).dataset)
    const datasets = order.filter(dataset => this.selected.includes(dataset))
    const figure = datasets.length ? tpFdpFigure(this.rows, this.styles, datasets) : null
    return html`
      <div class="selection-figure">
        <bench-table class="small selector" .columns=${SELECTOR_COLUMNS} .rows=${this.datasetRows}
          .options=${SELECTOR_OPTIONS} .selected=${this.selected}
          @selection-change=${(event: CustomEvent<string[]>) => { this.selected = event.detail }}></bench-table>
        ${figure
          ? html`<bench-plot .traces=${figure.traces} .layout=${figure.layout}></bench-plot>`
          : html`<p class="caption">Check at least one dataset.</p>`}
      </div>
      <p class="caption">
        True positives against the false discovery proportion at an FDR of 5%, all contrasts of a dataset pooled, over
        the datasets checked in the table: TP and FP of each method summed over the checked datasets it ran on, and the
        FDP of those sums, FP / (TP + FP). Each point is one method; hover it for its TP and FDP on each checked dataset,
        FDP above 5% in bold. A method that ran on fewer of the checked datasets is summed over fewer and says so in its
        label. Right of the dashed line the method reports more false discoveries than its FDR of 5% allows.
      </p>`
  }
}

customElements.define('tp-fdp-selection', TpFdpSelection)
