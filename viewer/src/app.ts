import './app.css'
import './components.js'
import './shared/attribution.js'
import { LitElement, html, nothing } from './shared/lit.js'
import type { TemplateResult } from './shared/lit.js'
import { loadBenchmark } from './data.js'
import type { Benchmark } from './data.js'
import { historyPage } from './pages/history.js'
import { methodsPage } from './pages/methods.js'
import { overviewPage } from './pages/overview.js'
import { resultsPage } from './pages/results.js'
import { summaryPage } from './pages/summary.js'
import { PAGES, formatRoute, parseRoute } from './routes.js'
import type { Page, Route } from './routes.js'
import { Styles } from './style.js'

// The benchmark viewer: reads the tables of one pipeline run (data/, rule viewer_tables) and shows them; the page and
// its view are in the URL hash.
export class BenchApp extends LitElement {
  static properties = {
    benchmark: { attribute: false },
    route: { attribute: false },
    error: { type: String }
  }

  benchmark?: Benchmark
  styles?: Styles
  route: Route = parseRoute(location.hash)
  error = ''

  private readonly onHash = (): void => { this.route = parseRoute(location.hash) }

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
      const benchmark = await loadBenchmark(new URL('data/', document.baseURI))
      this.styles = new Styles(benchmark.methodStyles)
      this.benchmark = benchmark
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
    }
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
    }
  }

  render (): TemplateResult {
    const { benchmark, styles } = this
    return html`
      <header class="bar">
        <h1 class="brand">prolfqua benchmark</h1>
        <span class="status" role="status">${benchmark
          ? `prolfquabenchmark ${benchmark.run.prolfquabenchmark} · tables ${benchmark.run.written}`
          : this.error ? '' : 'Reading the benchmark tables…'}</span>
      </header>
      <nav class="tabs main-tabs" role="tablist" aria-label="Pages">${PAGES.map(([key, label]) => html`
        <button type="button" role="tab" aria-selected=${String(key === this.route.page)}
          @click=${() => this.go(key)}>${label}</button>`)}
      </nav>
      ${this.error
        ? html`<p class="lead error">Could not read the benchmark tables: ${this.error}</p>`
        : benchmark && styles
          ? this.route.page === 'results'
            ? this.page(benchmark, styles)
            : html`<section class="view page">${this.page(benchmark, styles)}</section>`
          : nothing}`
  }
}

customElements.define('bench-app', BenchApp)
