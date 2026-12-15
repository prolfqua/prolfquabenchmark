import { html } from 'lit'
import type { TemplateResult } from 'lit'
import type { CellComponent, ColumnDefinition } from '../tabulator.js'
import { round1 } from '../tables.js'

/** A row of tab buttons; `select` gets the key of the clicked one. */
export function tabs (items: readonly (readonly [string, string])[], active: string, select: (key: string) => void): TemplateResult {
  return html`<nav class="tabs">${items.map(([key, label]) => html`
    <button class=${key === active ? 'active' : ''} @click=${() => select(key)}>${label}</button>`)}</nav>`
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
