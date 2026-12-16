import { LitElement, html, nothing } from './shared/lit.js'
import type { TemplateResult } from './shared/lit.js'
import type { DatasetRow } from './data.js'

/**
 * The datasets to choose from in the sidebar, as APB Studio's facets: `mode` "single" a radio button per dataset,
 * "multi" a checkbox per dataset with All and None. Every change is sent as a `datasets-change` event with the selected
 * datasets in list order.
 */
export class DatasetList extends LitElement {
  static properties = {
    datasets: { attribute: false },
    selected: { attribute: false },
    mode: { type: String }
  }

  datasets: DatasetRow[] = []
  selected: string[] = []
  mode: 'single' | 'multi' = 'single'

  createRenderRoot (): this { return this }

  private change (selected: string[]): void {
    const order = this.datasets.map(row => row.dataset).filter(dataset => selected.includes(dataset))
    this.dispatchEvent(new CustomEvent('datasets-change', { detail: order, bubbles: true }))
  }

  private toggle (dataset: string): void {
    this.change(this.selected.includes(dataset)
      ? this.selected.filter(name => name !== dataset)
      : [...this.selected, dataset])
  }

  render (): TemplateResult {
    const multi = this.mode === 'multi'
    return html`
      <h2>Datasets</h2>
      <fieldset class="facet">
        <legend>${multi ? 'Summed over' : 'Shown'}</legend>
        ${this.datasets.map(row => html`
          <label class="facet-choice">
            <input type=${multi ? 'checkbox' : 'radio'} name="dataset" .checked=${this.selected.includes(row.dataset)}
              @change=${() => multi ? this.toggle(row.dataset) : this.change([row.dataset])}>
            <span class="facet-value">${row.dataset}
              <span class="facet-detail">${row.positive} changed, ${row.negative} unchanged</span></span>
          </label>`)}
      </fieldset>
      ${multi
        ? html`<div class="sidebar-actions">
            <span class="selection-count">${this.selected.length} of ${this.datasets.length} datasets</span>
            <span>
              <button type="button" @click=${() => this.change(this.datasets.map(row => row.dataset))}>All</button>
              <button type="button" @click=${() => this.change([])}>None</button>
            </span>
          </div>`
        : nothing}`
  }
}

customElements.define('dataset-list', DatasetList)
