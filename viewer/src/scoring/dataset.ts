import { labelProteins, missing } from './ground-truth.js'
import type { DatasetTruth, Label, ProteinRow } from './ground-truth.js'

// A dataset's contrasts prepared for scoring, once per dataset: per method its rows in the order of its fit, the
// values it ranks by and, per ranking score, its rows sorted by that score. Sorting all rows once and leaving out the
// rows a score does not count while walking that order gives the order a stable sort of those rows would: the order of
// R's arrange() on each contrast, on all contrasts pooled, and on any set of protein and contrast pairs.

/** A row of a fit's contrasts. */
export interface ContrastRow {
  protein_id: string
  contrast: string
  method: string
  log_fc: number | null
  t_statistic: number | null
  p_value: number | null
  p_value_adjusted: number | null
}

/** A protein and contrast pair observed in at least one sample of a compared group. */
export interface ObservedRow {
  protein_id: string
  contrast: string
}

/** The three scores the proteins are ranked by, highest first. */
export const RANKINGS = ['log_fc', 't_statistic', 'scaled.p_value'] as const
export type Ranking = typeof RANKINGS[number]
/** The ranking scores and the adjusted p-value, ranked lowest first, against which the FDP is measured. */
export type ScoreColumn = Ranking | 'p_value_adjusted'

export interface MethodData {
  method: string
  protein: string[]
  contrast: string[]
  /** the protein and contrast pair of each row: an index into the dataset's pairs */
  pair: Int32Array
  label: (Label | undefined)[]
  /** fold change and t statistic negated for the positives expected to decrease; NaN for NA */
  values: Record<ScoreColumn, Float64Array>
  /** the rows with a value, sorted: highest first by a ranking score, lowest first by the adjusted p-value */
  order: Record<ScoreColumn, Int32Array>
  /** the same per contrast (index into `contrasts`) */
  contrastOrder: Record<ScoreColumn, Int32Array[]>
  /**
   * the pairs the method tests with a ranking score, 1 per pair of the dataset: with a fold change, a t statistic, or
   * a fold change and p-value
   */
  pairs: Record<Ranking, Uint8Array>
  /** the contrasts in the order they first appear, and each row's index into them */
  contrasts: string[]
  contrastIndex: Int32Array
}

export interface DatasetData {
  truth: DatasetTruth
  labels: Map<string, Label>
  /** in the order of the contrasts table, the config order */
  methods: MethodData[]
  observed: ObservedRow[]
  /** protein and contrast pairs of any method */
  nPairs: number
}

function value (x: number | null | undefined): number {
  return missing(x) ? NaN : x
}

function sorted (values: Float64Array, descending: boolean): Int32Array {
  const rows: number[] = []
  for (let i = 0; i < values.length; i++) if (!Number.isNaN(values[i])) rows.push(i)
  // Array.prototype.sort is stable: ties keep the order of the fit
  rows.sort(descending ? (a, b) => values[b] - values[a] : (a, b) => values[a] - values[b])
  return Int32Array.from(rows)
}

function prepareMethod (
  method: string,
  rows: ContrastRow[],
  labels: Map<string, Label>,
  pairIds: Map<string, number>
): Omit<MethodData, 'pairs'> & { tested: Record<Ranking, Uint8Array> } {
  const n = rows.length
  const label = rows.map(row => labels.get(row.protein_id))
  const values: Record<ScoreColumn, Float64Array> = {
    log_fc: new Float64Array(n),
    t_statistic: new Float64Array(n),
    'scaled.p_value': new Float64Array(n),
    p_value_adjusted: new Float64Array(n)
  }
  const tested: Record<Ranking, Uint8Array> = {
    log_fc: new Uint8Array(n),
    t_statistic: new Uint8Array(n),
    'scaled.p_value': new Uint8Array(n)
  }
  const pair = Int32Array.from(rows, row => {
    const key = `${row.protein_id}\r${row.contrast}`
    let id = pairIds.get(key)
    if (id === undefined) pairIds.set(key, id = pairIds.size)
    return id
  })
  rows.forEach((row, i) => {
    const sign = label[i]?.down ? -1 : 1
    const logFc = sign * value(row.log_fc)
    const p = value(row.p_value)
    values.log_fc[i] = logFc
    values.t_statistic[i] = sign * value(row.t_statistic)
    values['scaled.p_value'][i] = Number.isNaN(logFc) || Number.isNaN(p) ? NaN : logFc > 0 ? 1 - p : p - 1
    values.p_value_adjusted[i] = value(row.p_value_adjusted)
    tested.log_fc[i] = missing(row.log_fc) ? 0 : 1
    tested.t_statistic[i] = missing(row.t_statistic) ? 0 : 1
    tested['scaled.p_value'][i] = missing(row.log_fc) || missing(row.p_value) ? 0 : 1
  })
  const contrasts = [...new Set(rows.map(row => row.contrast))]
  const contrastIndex = Int32Array.from(rows, row => contrasts.indexOf(row.contrast))
  const order: Record<ScoreColumn, Int32Array> = {
    log_fc: sorted(values.log_fc, true),
    t_statistic: sorted(values.t_statistic, true),
    'scaled.p_value': sorted(values['scaled.p_value'], true),
    p_value_adjusted: sorted(values.p_value_adjusted, false)
  }
  const byContrast = (rowsInOrder: Int32Array) =>
    contrasts.map((_, index) => rowsInOrder.filter(row => contrastIndex[row] === index))
  return {
    method,
    protein: rows.map(row => row.protein_id),
    contrast: rows.map(row => row.contrast),
    pair,
    label,
    values,
    order,
    contrastOrder: {
      log_fc: byContrast(order.log_fc),
      t_statistic: byContrast(order.t_statistic),
      'scaled.p_value': byContrast(order['scaled.p_value']),
      p_value_adjusted: byContrast(order.p_value_adjusted)
    },
    tested,
    contrasts,
    contrastIndex
  }
}

/** The contrasts of every method of a dataset, its proteins and observed pairs, prepared for scoring. */
export function prepareDataset (
  truth: DatasetTruth,
  contrasts: ContrastRow[],
  proteins: ProteinRow[],
  observed: ObservedRow[]
): DatasetData {
  const labels = labelProteins(proteins, truth)
  const byMethod = new Map<string, ContrastRow[]>()
  for (const row of contrasts) {
    let rows = byMethod.get(row.method)
    if (!rows) byMethod.set(row.method, rows = [])
    rows.push(row)
  }
  const pairIds = new Map<string, number>()
  const prepared = [...byMethod].map(([method, rows]) => prepareMethod(method, rows, labels, pairIds))
  const methods = prepared.map(({ tested, ...method }) => {
    const pairs = Object.fromEntries(RANKINGS.map(score => {
      const members = new Uint8Array(pairIds.size)
      tested[score].forEach((flag, row) => { if (flag) members[method.pair[row]] = 1 })
      return [score, members]
    })) as Record<Ranking, Uint8Array>
    return { ...method, pairs }
  })
  return { truth, labels, methods, observed, nPairs: pairIds.size }
}
