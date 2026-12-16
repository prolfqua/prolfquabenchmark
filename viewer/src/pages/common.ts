import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { CellComponent, ColumnDefinition } from '../shared/tabulator.js'
import { round1 } from '../tables.js'

/** A row of sub-tabs, as APB Studio's; `select` gets the key of the clicked one. */
export function tabs (items: readonly (readonly [string, string])[], active: string, select: (key: string) => void): TemplateResult {
  return html`<nav class="tabs subtabs" role="tablist">${items.map(([key, label]) => html`
    <button type="button" role="tab" aria-selected=${String(key === active)} @click=${() => select(key)}>${label}</button>`)}
  </nav>`
}

/** A dataset name that may break at its underscores. */
export function wrapName (name: string): string {
  return name.replaceAll('_', '_<wbr>')
}

export function decimalColumn (title: string, fieldName: string, extra: Partial<ColumnDefinition> = {}): ColumnDefinition {
  return {
    title,
    field: fieldName,
    hozAlign: 'right',
    sorter: 'number',
    formatter: (cell: CellComponent) => round1(cell.getValue() as number | null),
    ...extra
  }
}

export function integerColumn (title: string, fieldName: string, extra: Partial<ColumnDefinition> = {}): ColumnDefinition {
  return { title, field: fieldName, hozAlign: 'right', sorter: 'number', ...extra }
}

export function htmlColumn (title: string, fieldName: string, extra: Partial<ColumnDefinition> = {}): ColumnDefinition {
  return { title, field: fieldName, hozAlign: 'right', headerSort: false, formatter: 'html', ...extra }
}
