import { LitElement, html, nothing } from './shared/lit.js'
import type { PropertyValues, TemplateResult } from './shared/lit.js'
import { Plotly } from './shared/plotly.js'
import type { Config, Data, Layout } from './shared/plotly.js'
import { TabulatorFull } from './shared/tabulator.js'
import type { ColumnDefinition, Options, Tabulator } from './shared/tabulator.js'

// APB Studio's chart defaults: no mode bar, transparent background, the page's font.
const PLOT_CONFIG: Partial<Config> = { displayModeBar: false, responsive: true }
const PLOT_LAYOUT: Partial<Layout> = {
  font: { family: 'system-ui, -apple-system, "Segoe UI", sans-serif', size: 11 },
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  hovermode: 'closest',
  legend: { font: { size: 11 } }
}

/** A Plotly figure; `traces` and `layout` are drawn again whenever either changes. */
export class BenchPlot extends LitElement {
  static properties = {
    traces: { attribute: false },
    layout: { attribute: false },
    caption: { type: String }
  }

  traces: Data[] = []
  layout: Partial<Layout> = {}
  caption = ''
  private observer?: ResizeObserver

  createRenderRoot (): this { return this }

  private get figure (): HTMLElement | null { return this.querySelector<HTMLElement>('.figure') }

  connectedCallback (): void {
    super.connectedCallback()
    this.observer = new ResizeObserver(() => {
      const figure = this.figure
      if (figure?.querySelector('.plot-container')) void Plotly.Plots.resize(figure)
    })
    this.observer.observe(this)
  }

  disconnectedCallback (): void {
    this.observer?.disconnect()
    const figure = this.figure
    if (figure) Plotly.purge(figure)
    super.disconnectedCallback()
  }

  render (): TemplateResult {
    return html`<div class="figure"></div>${this.caption ? html`<p class="caption">${this.caption}</p>` : nothing}`
  }

  updated (changed: PropertyValues<this>): void {
    if (!changed.has('traces') && !changed.has('layout')) return
    const figure = this.figure
    if (!figure) throw new Error('bench-plot has not rendered')
    void Plotly.react(figure, this.traces, { ...PLOT_LAYOUT, ...this.layout }, PLOT_CONFIG)
  }
}

/** A Tabulator table; built again whenever `columns`, `rows` or `options` change. */
export class BenchTable extends LitElement {
  static properties = {
    columns: { attribute: false },
    rows: { attribute: false },
    options: { attribute: false },
    caption: { type: String }
  }

  columns: ColumnDefinition[] = []
  rows: object[] = []
  options: Options = {}
  caption = ''
  private table?: Tabulator

  createRenderRoot (): this { return this }

  disconnectedCallback (): void {
    this.table?.destroy()
    this.table = undefined
    super.disconnectedCallback()
  }

  render (): TemplateResult {
    return html`${this.caption ? html`<p class="caption">${this.caption}</p>` : nothing}<div class="table"></div>`
  }

  updated (changed: PropertyValues<this>): void {
    if (!changed.has('columns') && !changed.has('rows') && !changed.has('options')) return
    const element = this.querySelector<HTMLElement>('.table')
    if (!element) throw new Error('bench-table has not rendered')
    this.table?.destroy()
    this.table = new TabulatorFull(element, {
      layout: 'fitDataTable',
      placeholder: 'No rows',
      columnDefaults: { headerHozAlign: 'left', resizable: true, headerWordWrap: true },
      ...this.options,
      columns: this.columns,
      data: this.rows
    })
  }
}

customElements.define('bench-plot', BenchPlot)
customElements.define('bench-table', BenchTable)
