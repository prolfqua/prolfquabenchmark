import type { MethodData, ScoreColumn } from './dataset.js'

// The confusion counts along a ranking and the areas, curves and hits derived from them, as prolfquabenchmark's
// Benchmark class computed them: true and false positives among the top k rows, the false positive rate, true positive
// rate (recall), precision and false discovery proportion at each k.

export interface Confusion {
  /** positives and negatives among the rows ranked */
  T: number
  F: number
  /** true and false positives among the first k + 1 rows */
  tp: Int32Array
  fp: Int32Array
  /** the score of each ranked row */
  x: Float64Array
}

/**
 * The rows of `ranked` (rows sorted by `column`) that `keep` keeps (all of them labelled), in that order, with their
 * counts; by default all rows of the method.
 */
export function confusion (
  method: MethodData,
  column: ScoreColumn,
  keep: (row: number) => boolean,
  ranked: Int32Array = method.order[column]
): Confusion {
  const rows: number[] = []
  for (const row of ranked) if (keep(row)) rows.push(row)
  const tp = new Int32Array(rows.length)
  const fp = new Int32Array(rows.length)
  const x = new Float64Array(rows.length)
  let t = 0
  let f = 0
  rows.forEach((row, k) => {
    if (method.label[row]?.positive) t++
    else f++
    tp[k] = t
    fp[k] = f
    x[k] = method.values[column][row]
  })
  return { T: t, F: f, tp, fp, x }
}

export const fpr = (c: Confusion): Float64Array => Float64Array.from(c.fp, fp => fp / c.F)
export const tpr = (c: Confusion): Float64Array => Float64Array.from(c.tp, tp => tp / c.T)
export const precision = (c: Confusion): Float64Array => Float64Array.from(c.tp, (tp, k) => tp / (c.tp[k] + c.fp[k]))
export const fdp = (c: Confusion): Float64Array => Float64Array.from(c.fp, (fp, k) => fp / (k + 1))

/**
 * Area under y(x) up to x < threshold by the trapezoid rule, in percent of the threshold (`ms_bench_auc()`,
 * `ms_bench_ap()`); x does not decrease along a ranking, so the points below the threshold are its first ones.
 */
export function area (x: ArrayLike<number>, y: ArrayLike<number>, threshold = 1): number {
  let sum = 0
  for (let k = 0; k + 1 < x.length && x[k + 1] < threshold; k++) sum += (x[k + 1] - x[k]) * (y[k] + y[k + 1])
  return 1 / 2 * sum / threshold * 100
}

/** R's round(x, digits): the nearer of the two neighbours, the even one on a tie. */
export function roundR (x: number, digits: number): number {
  const scale = 10 ** digits
  const lower = Math.floor(x * scale)
  const upper = Math.ceil(x * scale)
  const down = lower / scale
  const up = upper / scale
  const toDown = x - down
  const toUp = up - x
  if (toDown < toUp) return down
  if (toUp < toDown) return up
  return lower % 2 === 0 ? down : up
}

/** `from` to `to` by `by`, as R's seq(). */
export function grid (from: number, to: number, by: number): number[] {
  const n = Math.floor((to - from) / by + 1e-10)
  return Array.from({ length: n + 1 }, (_, i) => from + i * by)
}

/** y at the last point with x <= each grid value, rounded to 4 digits; null before the first point. */
export function onGrid (x: ArrayLike<number>, y: ArrayLike<number>, at: number[]): (number | null)[] {
  let k = -1
  return at.map(g => {
    while (k + 1 < x.length && x[k + 1] <= g) k++
    return k < 0 ? null : roundR(y[k], 4)
  })
}

/** True or false positives at the last row whose adjusted p-value is at most `cutoff`; 0 without such a row. */
export function hitsAt (c: Confusion, hits: Int32Array, cutoff: number): number {
  let k = -1
  while (k + 1 < c.x.length && c.x[k + 1] <= cutoff) k++
  return k < 0 ? 0 : hits[k]
}
