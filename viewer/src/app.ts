import './app.css'
import './components.js'
import { LitElement, html } from 'lit'
import type { TemplateResult } from 'lit'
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
      <header class="masthead">
        <h1>prolfqua benchmark</h1>
        <nav class="pages">${PAGES.map(([key, label]) => html`
          <a href=${formatRoute({ page: key, parts: [] })} class=${key === this.route.page ? 'active' : ''}>${label}</a>`)}
        </nav>
        <span class="status">${benchmark ? `prolfquabenchmark ${benchmark.run.prolfquabenchmark} · tables ${benchmark.run.written}` : ''}</span>
      </header>
      <main>
        ${this.error
          ? html`<p class="error">Could not read the benchmark tables: ${this.error}</p>`
          : benchmark && styles ? this.page(benchmark, styles) : html`<p>Reading the benchmark tables…</p>`}
      </main>`
  }
}

customElements.define('bench-app', BenchApp)
