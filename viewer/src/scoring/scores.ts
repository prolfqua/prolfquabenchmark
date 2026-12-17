import type { CurveRow, MethodRow, ScoreRow } from '../data.js'
import { area, confusion, fdp, fpr, grid, hitsAt, onGrid, precision, tpr } from './confusion.js'
import type { Confusion } from './confusion.js'
import { RANKINGS } from './dataset.js'
import type { MethodData, ScoreColumn } from './dataset.js'
import { isScored, missing } from './ground-truth.js'
import type { Switches } from './ground-truth.js'

// The scores of one method on one dataset: per contrast and all contrasts pooled ("all"), per ranking score, the
// areas under the ROC and precision-recall curves and the counts; the true and false positives at an FDR of 5%, 10% and
// 25% (adjusted p-value); the ROC and FDP curves of the pooled contrasts on fixed grids.

const FPR_GRID = grid(0, 0.2, 0.002)
const FDR_GRID = grid(0, 0.25, 0.0025)

/** Proteins of the scored rows without a t statistic in at least one contrast (rows absent count as missing). */
function missingContrasts (method: MethodData, keep: (row: number) => boolean): number {
  const contrasts = new Set<string>()
  const withValue = new Map<string, number>()
  method.protein.forEach((protein, row) => {
    if (!keep(row)) return
    contrasts.add(method.contrast[row])
    const n = withValue.get(protein) ?? 0
    withValue.set(protein, Number.isNaN(method.values.t_statistic[row]) ? n : n + 1)
  })
  let proteins = 0
  for (const n of withValue.values()) if (n < contrasts.size) proteins++
  return proteins
}

type Hits = Pick<ScoreRow, 'TP_FDR_5' | 'FP_FDR_5' | 'TP_FDR_10' | 'FP_FDR_10' | 'TP_FDR_25' | 'FP_FDR_25'>

function hits (c: Confusion): Hits {
  return {
    TP_FDR_5: hitsAt(c, c.tp, 0.05),
    FP_FDR_5: hitsAt(c, c.fp, 0.05),
    TP_FDR_10: hitsAt(c, c.tp, 0.1),
    FP_FDR_10: hitsAt(c, c.fp, 0.1),
    TP_FDR_25: hitsAt(c, c.tp, 0.25),
    FP_FDR_25: hitsAt(c, c.fp, 0.25)
  }
}

export interface MethodScores {
  scores: ScoreRow[]
  curves: CurveRow[]
}

/** 1 for the rows whose protein is scored under the switches. */
export function scoredRows (method: MethodData, switches: Switches): Uint8Array {
  return Uint8Array.from(method.label, label => isScored(label, switches) ? 1 : 0)
}

/**
 * Scores and curves of one method; `info` is its row of the methods table (description, level, tool version), `mask`
 * its scored rows (scoredRows()).
 */
export function methodScores (method: MethodData, info: MethodRow, mask: Uint8Array): MethodScores {
  const scored = (row: number) => mask[row] === 1
  const nMissing = missingContrasts(method, scored)
  const scores: ScoreRow[] = []
  const pooled = new Map<ScoreColumn, Confusion>()
  for (const [index, contrast] of ['all', ...method.contrasts].entries()) {
    const walk = (column: ScoreColumn) => {
      const c = confusion(method, column, scored, index === 0 ? method.order[column] : method.contrastOrder[column][index - 1])
      if (index === 0) pooled.set(column, c)
      return c
    }
    const fdr = walk('p_value_adjusted')
    for (const score of RANKINGS) {
      const c = walk(score)
      if (c.x.length === 0) continue
      if (fdr.x.length === 0) throw new Error(`${info.dataset} ${method.method} ${contrast}: no adjusted p-value`)
      const x = fpr(c)
      const y = tpr(c)
      const prec = precision(c)
      scores.push({
        model_name: method.method,
        model_description: info.description,
        dataset: info.dataset,
        contrast,
        score,
        AUC: area(x, y),
        pAUC_5: area(x, y, 0.05),
        pAUC_10: area(x, y, 0.1),
        pAUC_20: area(x, y, 0.2),
        AP: area(y, prec),
        pAP_50: area(y, prec, 0.5),
        pAP_80: area(y, prec, 0.8),
        n_TP: c.T,
        n_TN: c.F,
        n_total: c.x.length,
        n_missing_contrasts: nMissing,
        ...hits(fdr),
        level: info.level,
        tool_version: info.tool_version
      })
    }
  }
  const curves: CurveRow[] = []
  const row = (curve: string, score: string, x: number, y: number | null): CurveRow =>
    ({ dataset: info.dataset, method: method.method, curve, score, x, y })
  for (const score of RANKINGS) {
    const c = pooled.get(score)!
    if (c.x.length === 0) continue
    onGrid(fpr(c), tpr(c), FPR_GRID).forEach((y, i) => curves.push(row('ROC', score, FPR_GRID[i], y)))
  }
  const fdr = pooled.get('p_value_adjusted')!
  if (fdr.x.length > 0) {
    onGrid(fdr.x, fdp(fdr), FDR_GRID).forEach((y, i) => curves.push(row('FDP', 'p_value_adjusted', FDR_GRID[i], y)))
  }
  return { scores, curves }
}

/** Whether an adjusted p-value calls the pair at `fdr`. */
export function called (padj: number, fdr: number): boolean {
  return !missing(padj) && padj <= fdr
}
