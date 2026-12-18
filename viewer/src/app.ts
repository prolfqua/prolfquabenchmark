import './app.css'
import './components.js'
import './shared/attribution.js'
import { LitElement, html, nothing } from './shared/lit.js'
import type { TemplateResult } from './shared/lit.js'
import { loadTables, localSource, zenodoSource } from './data.js'
import type { Benchmark, Source } from './data.js'
import { historyPage } from './pages/history.js'
import { methodsPage } from './pages/methods.js'
import { overviewPage } from './pages/overview.js'
import { resultsDatasets, resultsPage } from './pages/results.js'
import { simulationsPage } from './pages/simulations.js'
import { summaryPage } from './pages/summary.js'
import { PAGES, formatRoute, parseRoute } from './routes.js'
import type { Page, Route } from './routes.js'
import type { Switches } from './scoring/ground-truth.js'
import { BenchmarkStore } from './store.js'
import type { Simulations } from './store.js'
import { Styles } from './style.js'
import zenodo from '../zenodo.json'

// The benchmark viewer: reads the tables of one pipeline run (rule viewer_tables), scores the datasets a page shows
// under the switches in the header bar, and shows them; the page and its view are in the URL hash. The site reads the
// latest version of the Zenodo results record (viewer/zenodo.json), the dev server results/viewer/data.
export class BenchApp extends LitElement {
  static properties = {
    benchmark: { attribute: false },
    simulations: { attribute: false },
    route: { attribute: false },
    switches: { attribute: false },
    status: { type: String },
    error: { type: String }
  }

  store?: BenchmarkStore
  source?: Source
  styles?: Styles
  /** the benchmark of the current route and switches; undefined while it is read and scored */
  benchmark?: Benchmark
  /** the simulation tables, read when the Simulations page is first shown */
  simulations?: Simulations
  switches?: Switches
  route: Route = parseRoute(location.hash)
  status = 'Reading the benchmark tables…'
  error = ''
  private generation = 0

  private readonly onHash = (): void => {
    this.route = parseRoute(location.hash)
    void this.refresh()
  }

  createRenderRoot (): this { return this }

  connectedCallback (): void {
    super.connectedCallback()
    window.addEventListener('hashchange', this.onHash)
    void this.load()
  }

  disconnectedCallback (): void {
    window.removeEventListener('hashchange', this.onHash)
    super.disconnectedCallback()
  }

  private async load (): Promise<void> {
    try {
      const source = import.meta.env.DEV
        ? localSource(new URL('data/', document.baseURI))
        : await zenodoSource(zenodo.concept)
      const tables = await loadTables(source)
      const minimum = [...new Set(tables.datasets.map(row => row.min_peptides))]
      if (minimum.length !== 1) throw new Error(`the datasets need different numbers of peptides: ${minimum.join(', ')}`)
      this.store = new BenchmarkStore(source, tables)
      this.source = source
      this.styles = new Styles(tables.methodStyles)
      this.switches = { peptides: minimum[0], contaminants: true }
      await this.refresh()
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
    }
  }

  /** The datasets the current page scores. */
  private needed (store: BenchmarkStore): string[] {
    const datasets = store.tables.datasets.map(row => row.dataset)
    switch (this.route.page) {
      case 'summary': return datasets
      case 'results': return resultsDatasets(this.route.parts, datasets)
      default: return []
    }
  }

  private async refresh (): Promise<void> {
    const { store, switches } = this
    if (!store || !switches) return
    if (this.route.page === 'simulations' && !this.simulations) {
      this.status = 'Reading and scoring the simulations…'
      try {
        this.simulations = await store.simulations()
      } catch (error) {
        this.error = error instanceof Error ? error.message : String(error)
        return
      }
    }
    const needed = this.needed(store)
    const ready = store.benchmark(needed, switches)
    if (ready) {
      this.benchmark = ready
      this.status = ''
      return
    }
    this.benchmark = undefined
    const generation = ++this.generation
    this.status = needed.length > 0 ? `Reading and scoring ${needed.length} datasets…` : 'Reading the protein tables…'
    try {
      await store.load(needed, switches, done => {
        if (generation === this.generation) this.status = `Scored ${done} of ${needed.length} datasets…`
      })
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      return
    }
    if (generation !== this.generation) return
    this.benchmark = store.benchmark(needed, switches)
    this.status = ''
  }

  private setSwitches (switches: Switches): void {
    this.switches = switches
    void this.refresh()
  }

  private go (page: Page, parts: string[] = []): void {
    location.hash = formatRoute({ page, parts })
  }

  private page (benchmark: Benchmark, styles: Styles): TemplateResult {
    const { page, parts } = this.route
    const go = (next: string[]) => this.go(page, next)
    switch (page) {
      case 'overview': return overviewPage(benchmark)
      case 'summary': return summaryPage(benchmark, styles, parts, go)
      case 'results': return resultsPage(benchmark, styles, parts, go)
      case 'methods': return methodsPage(benchmark, styles)
      case 'history': return historyPage(benchmark, styles, parts, go)
      case 'simulations': return this.simulations ? simulationsPage(this.simulations, styles, parts, go) : html``
    }
  }

  /** Peptides a protein needs and whether contaminants are scored; on the pages that show scores. */
  private switchControls (switches: Switches): TemplateResult | typeof nothing {
    if (!['overview', 'summary', 'results'].includes(this.route.page)) return nothing
    return html`<div class="switches" role="group" aria-label="Which proteins are scored">
      <label>Peptides per protein
        <select @change=${(event: Event) =>
          this.setSwitches({ ...switches, peptides: Number((event.target as HTMLSelectElement).value) })}>
          ${[1, 2].map(n => html`<option value=${n} ?selected=${n === switches.peptides}>≥ ${n}</option>`)}
        </select>
      </label>
      <label><input type="checkbox" .checked=${switches.contaminants} @change=${(event: Event) =>
        this.setSwitches({ ...switches, contaminants: (event.target as HTMLInputElement).checked })}>
        Contaminants scored</label>
    </div>`
  }

  render (): TemplateResult {
    const { benchmark, styles, store, switches, source } = this
    const record = source?.record
    const provenance = store
      ? html`prolfquabenchmark ${store.tables.run.prolfquabenchmark} · tables ${store.tables.run.written}${record
        ? html` · <a href=${record.link}>Zenodo ${record.doi}</a>`
        : ' · local tables'}`
      : ''
    return html`
      <header class="bar">
        <h1 class="brand">prolfqua benchmark</h1>
        ${switches ? this.switchControls(switches) : nothing}
        <span class="status" role="status">${this.error ? '' : this.status || provenance}</span>
      </header>
      <nav class="tabs main-tabs" role="tablist" aria-label="Pages">${PAGES.map(([key, label]) => html`
        <button type="button" role="tab" aria-selected=${String(key === this.route.page)}
          @click=${() => this.go(key)}>${label}</button>`)}
      </nav>
      ${this.error
        ? html`<p class="lead error">Could not read or score the benchmark tables: ${this.error}</p>`
        : benchmark && styles
          ? this.route.page === 'results'
            ? this.page(benchmark, styles)
            : html`<section class="view page">${this.page(benchmark, styles)}</section>`
          : html`<section class="view page"><p class="lead">${this.status}</p></section>`}`
  }
}

customElements.define('bench-app', BenchApp)
