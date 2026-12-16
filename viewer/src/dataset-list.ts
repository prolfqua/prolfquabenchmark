import { LitElement, html } from 'lit'
import type { TemplateResult } from 'lit'
import type { DatasetRow } from './data.js'

/**
 * The datasets as a table to choose from, beside a view: `mode` "single" selects the clicked dataset, "multi" toggles
 * a checkbox per dataset (the header checkbox all or none). Every change is sent as a `datasets-change` event with the
 * selected datasets in table order.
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
    const all = this.datasets.length > 0 && this.selected.length === this.datasets.length
    const some = this.selected.length > 0 && !all
    return html`
      <table class="dataset-list ${this.mode}">
        <thead><tr>
          ${multi
            ? html`<th><input type="checkbox" title="all or none" .checked=${all} .indeterminate=${some}
                @change=${() => this.change(all ? [] : this.datasets.map(row => row.dataset))}></th>`
            : html``}
          <th>dataset</th><th>changed</th><th>unchanged</th>
        </tr></thead>
        <tbody>${this.datasets.map(row => {
          const chosen = this.selected.includes(row.dataset)
          return html`<tr class=${chosen ? 'selected' : ''}
              @click=${() => multi ? this.toggle(row.dataset) : this.change([row.dataset])}>
            ${multi ? html`<td><input type="checkbox" .checked=${chosen} @click=${(event: Event) => event.stopPropagation()}
              @change=${() => this.toggle(row.dataset)}></td>` : html``}
            <td>${row.dataset}</td><td>${row.positive}</td><td>${row.negative}</td>
          </tr>`
        })}</tbody>
      </table>`
  }
}

customElements.define('dataset-list', DatasetList)
