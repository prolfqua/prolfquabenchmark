import type { CoverageRow, CurveRow, MethodRow, ParetoRow, RankRow, SamePairsRow, AddedPairsStep, ScoreRow } from '../data.js'
import { RANKINGS } from './dataset.js'
import type { DatasetData, ObservedRow } from './dataset.js'
import { isScored } from './ground-truth.js'
import type { Label, Switches } from './ground-truth.js'
import { addedPairs, paretoOptimal, samePairs } from './pairs.js'
import { methodScores, scoredRows } from './scores.js'

// Everything the viewer shows of a dataset, scored under the switches, and the summaries across datasets.

/**
 * A method computes every protein and contrast pair if, on every dataset it ran on, it computes at least this share of
 * the pairs with an observed value in at least one of the two compared groups.
 */
export const ALL_CONTRASTS_COVERAGE = 0.995
export const GROUPS = ['All contrasts (impute)', 'Any contrasts'] as const

export interface DatasetScores {
  dataset: string
  scores: ScoreRow[]
  curves: CurveRow[]
  samePairs: SamePairsRow[]
  addedPairs: AddedPairsStep[]
  pareto: ParetoRow[]
  /** observed protein and contrast pairs of the scored proteins */
  nObserved: number
}

/** pAUC_5 and contrasts computed of every method, per ranking score; on_front: no other method has both higher. */
export function paretoRows (dataset: string, scores: ScoreRow[]): ParetoRow[] {
  return RANKINGS.flatMap(score => {
    const points = scores.filter(row => row.contrast === 'all' && row.score === score)
    const optimal = paretoOptimal(points.map(row => row.pAUC_5), points.map(row => row.n_total))
    return points.map((row, i) => ({
      dataset, score, method: row.model_name, pAUC_5: row.pAUC_5, contrasts: row.n_total, on_front: optimal[i]
    }))
  })
}

/** The observed protein and contrast pairs whose protein is scored. */
export function observedPairs (labels: Map<string, Label>, observed: ObservedRow[], switches: Switches): number {
  return observed.filter(pair => isScored(labels.get(pair.protein_id), switches)).length
}

/** All scores of a dataset; `methods`: the methods table (rows of other datasets are ignored). */
export function scoreDataset (data: DatasetData, methods: MethodRow[], switches: Switches): DatasetScores {
  const dataset = data.truth.dataset
  const scores: ScoreRow[] = []
  const curves: CurveRow[] = []
  const masks = new Map(data.methods.map(method => [method, scoredRows(method, switches)]))
  for (const method of data.methods) {
    const info = methods.find(row => row.dataset === dataset && row.method === method.method)
    if (!info) throw new Error(`${dataset} ${method.method}: not in the methods table`)
    const result = methodScores(method, info, masks.get(method)!)
    scores.push(...result.scores)
    curves.push(...result.curves)
  }
  return {
    dataset,
    scores,
    curves,
    samePairs: samePairs(data, scores, masks),
    addedPairs: addedPairs(data, scores, masks),
    pareto: paretoRows(dataset, scores),
    nObserved: observedPairs(data.labels, data.observed, switches)
  }
}

const pooled = (scores: ScoreRow[]) => scores.filter(row => row.contrast === 'all' && row.score === 'scaled.p_value')

/** Whether each method computes every protein and contrast pair with an observed value, on every dataset. */
export function coverage (datasets: DatasetScores[]): CoverageRow[] {
  const all = new Map<string, boolean>()
  for (const scored of datasets) {
    for (const row of pooled(scored.scores)) {
      all.set(row.model_name, (all.get(row.model_name) ?? true) && row.n_total / scored.nObserved >= ALL_CONTRASTS_COVERAGE)
    }
  }
  return [...all].map(([model_name, all_contrasts]) => ({ model_name, all_contrasts }))
    .sort((a, b) => a.model_name < b.model_name ? -1 : a.model_name > b.model_name ? 1 : 0)
}

/** pAUC_10 mean over the datasets each method ran on, and its rank (ties share the lowest) within each group. */
export function summaryRank (datasets: DatasetScores[], groups: CoverageRow[]): RankRow[] {
  const values = new Map<string, number[]>()
  for (const row of datasets.flatMap(scored => pooled(scored.scores))) {
    values.set(row.model_name, [...(values.get(row.model_name) ?? []), row.pAUC_10])
  }
  const means = [...values].map(([method, v]) => ({ method, mean: v.reduce((sum, x) => sum + x, 0) / v.length }))
  const members: Record<typeof GROUPS[number], Set<string>> = {
    [GROUPS[0]]: new Set(groups.filter(row => row.all_contrasts).map(row => row.model_name)),
    [GROUPS[1]]: new Set(groups.map(row => row.model_name))
  }
  return GROUPS.flatMap(group => {
    const ranked = means.filter(row => members[group].has(row.method))
    return ranked
      .map(row => ({ group, rank: 1 + ranked.filter(other => other.mean > row.mean).length, method: row.method, mean_pAUC_10: row.mean }))
      .sort((a, b) => a.rank - b.rank || (a.method < b.method ? -1 : a.method > b.method ? 1 : 0))
  })
}
