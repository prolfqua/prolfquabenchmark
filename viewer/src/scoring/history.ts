import type { ScoreRow } from '../data.js'

// The score history: per prolfqua version, the scores of every dataset and method (at the config's switches) and the
// step timings, one row per metric, appended to a TSV file. A version already in the history is refused unless its
// rows are replaced.

export const HISTORY_COLUMNS = [
  'prolfqua_version', 'date', 'dataset', 'method', 'level', 'tool_version', 'contrast', 'score', 'metric', 'value'
] as const
const KEYS = ['prolfqua_version', 'dataset', 'method', 'contrast', 'score', 'metric'] as const
/** The metrics of a score row the history keeps. */
export const HISTORY_METRICS = [
  'AUC', 'pAUC_10', 'pAUC_20', 'AP', 'pAP_50', 'pAP_80', 'n_TP', 'n_TN', 'n_total', 'n_missing_contrasts',
  'TP_FDR_5', 'FP_FDR_5', 'TP_FDR_10', 'FP_FDR_10', 'TP_FDR_25', 'FP_FDR_25'
] as const

export type HistoryRow = Record<Exclude<typeof HISTORY_COLUMNS[number], 'value'>, string | null> & { value: number | null }

/** R's signif(x, 6). */
export function signif6 (value: number | null): number | null {
  return value === null || Number.isNaN(value) ? null : Number(value.toPrecision(6))
}

/**
 * The rows of one prolfqua version: every metric of the score rows, and the timing rows (history columns without
 * prolfqua_version, date and level); values to 6 significant digits.
 */
export function historyRows (
  scores: ScoreRow[],
  timings: Omit<HistoryRow, 'prolfqua_version' | 'date' | 'level'>[],
  version: string,
  date: string
): HistoryRow[] {
  const fromScores = scores.flatMap(row => HISTORY_METRICS.map(metric => ({
    dataset: row.dataset,
    method: row.model_name,
    level: row.level,
    tool_version: row.tool_version,
    contrast: row.contrast,
    score: row.score,
    metric,
    value: row[metric]
  })))
  return [...fromScores, ...timings.map(row => ({ ...row, level: null }))].map(row => ({
    prolfqua_version: version,
    date,
    dataset: row.dataset,
    method: row.method,
    level: row.level,
    tool_version: row.tool_version,
    contrast: row.contrast,
    score: row.score,
    metric: row.metric,
    value: signif6(row.value)
  }))
}

const compareKeys = (a: HistoryRow, b: HistoryRow): number => {
  for (const key of KEYS) {
    const x = a[key] ?? ''
    const y = b[key] ?? ''
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

/** The history with the rows of one version appended (sorted by the keys); a recorded version needs `replace`. */
export function appendHistory (history: HistoryRow[], rows: HistoryRow[], replace: boolean): HistoryRow[] {
  const versions = new Set(rows.map(row => row.prolfqua_version))
  const recorded = [...versions].filter(version => history.some(row => row.prolfqua_version === version))
  if (recorded.length > 0 && !replace) {
    throw new Error(`prolfqua ${recorded.join(', ')} is already in the history; rerun with replace (make score-history REPLACE=1) to replace its rows`)
  }
  const result = [...history.filter(row => !versions.has(row.prolfqua_version)), ...[...rows].sort(compareKeys)]
  const seen = new Set<string>()
  for (const row of result) {
    const key = KEYS.map(k => row[k]).join('\t')
    if (seen.has(key)) throw new Error(`rows with the same ${KEYS.join(', ')}: ${key}`)
    seen.add(key)
  }
  return result
}

/** A history TSV (R's write.table: tab-separated, unquoted, NA for missing). */
export function parseHistory (text: string): HistoryRow[] {
  const [header, ...lines] = text.trimEnd().split('\n')
  const columns = header.split('\t')
  return lines.map(line => {
    const cells = line.split('\t')
    const row = Object.fromEntries(columns.map((column, i) => [column, cells[i] === 'NA' ? null : cells[i]]))
    return { ...row, value: row.value === null ? null : Number(row.value) } as HistoryRow
  })
}

export function formatHistory (rows: HistoryRow[]): string {
  const cell = (value: string | number | null) => value === null ? 'NA' : String(value)
  return [HISTORY_COLUMNS.join('\t'), ...rows.map(row => HISTORY_COLUMNS.map(c => cell(row[c])).join('\t'))].join('\n') + '\n'
}
