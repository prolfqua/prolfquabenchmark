import type { ScoreRow } from './data.js'

// Reshaping for display: the viewer filters, pivots and formats the tables; it computes no scores.

export const RANKING_SCORES = ['log_fc', 'scaled.p_value', 't_statistic'] as const

/** All contrasts of a dataset pooled, ranking by `score` (default: p-value signed by the fold change). */
export function pooled (scores: ScoreRow[], score = 'scaled.p_value'): ScoreRow[] {
  return scores.filter(row => row.contrast === 'all' && row.score === score)
}

/** FDP in percent, FP / (TP + FP); null without calls. */
export function fdp (tp: number, fp: number): number | null {
  return tp + fp > 0 ? 100 * fp / (tp + fp) : null
}

export function median (values: number[]): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function round1 (value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '' : value.toFixed(1)
}

/** One row per `row(item)`, one column per `column(item)` holding `value(item)`; rows in first-seen order. */
export function pivot<T, V> (
  items: T[],
  row: (item: T) => string,
  column: (item: T) => string,
  value: (item: T) => V
): Map<string, Map<string, V>> {
  const table = new Map<string, Map<string, V>>()
  for (const item of items) {
    const key = row(item)
    let cells = table.get(key)
    if (!cells) table.set(key, cells = new Map())
    cells.set(column(item), value(item))
  }
  return table
}

/** Field names that are safe for Tabulator (no dots, which it reads as nesting). */
export function field (...parts: string[]): string {
  return parts.join('__').replace(/[^A-Za-z0-9_]/g, '_')
}

/** The datasets in the order of the datasets table that have scores. */
export function scoredDatasets (datasets: { dataset: string }[], scores: ScoreRow[]): string[] {
  const scored = new Set(scores.map(row => row.dataset))
  return datasets.map(row => row.dataset).filter(dataset => scored.has(dataset))
}
