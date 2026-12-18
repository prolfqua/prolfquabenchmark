import type { AddedPairsStep, SamePairsRow, ScoreRow } from '../data.js'
import { area, confusion, fpr, roundR, tpr } from './confusion.js'
import { RANKINGS } from './dataset.js'
import type { DatasetData, MethodData, Ranking } from './dataset.js'
import { called } from './scores.js'

// Methods compared on the same protein and contrast pairs. A method on the Pareto front of pAUC_5 against contrasts
// computed may be there because it tests fewer proteins, an easier set: the methods that test every pair of a front
// method are scored on exactly these pairs (same pairs), and the calls on the pairs each larger front set adds are
// counted (added pairs).

/** A point is Pareto optimal when no other point is at least as high in both x and y and higher in one of them. */
export function paretoOptimal (x: number[], y: number[]): boolean[] {
  return x.map((xi, i) => !x.some((xj, j) => xj >= xi && y[j] >= y[i] && (xj > xi || y[j] > y[i])))
}

interface Point { method: MethodData; pAUC_5: number; contrasts: number }

/** pAUC_5 and contrasts computed (n_total) of all contrasts pooled, per method in dataset order. */
function points (data: DatasetData, scores: ScoreRow[], score: Ranking): Point[] {
  return data.methods.map(method => {
    const row = scores.find(s => s.model_name === method.method && s.contrast === 'all' && s.score === score)
    if (!row) throw new Error(`${data.truth.dataset} ${method.method}: no pooled ${score} score`)
    return { method, pAUC_5: row.pAUC_5, contrasts: row.n_total }
  })
}

function front (pointsOf: Point[]): Point[] {
  const optimal = paretoOptimal(pointsOf.map(p => p.pAUC_5), pointsOf.map(p => p.contrasts))
  return pointsOf.filter((_, i) => optimal[i])
}

// whether a method tests every pair of another, per dataset and ranking score: the same under every switch
const covering = new WeakMap<DatasetData, Map<string, boolean>>()

function covers (data: DatasetData, score: Ranking, method: MethodData, other: MethodData): boolean {
  let cache = covering.get(data)
  if (!cache) covering.set(data, cache = new Map())
  const key = `${score}\t${method.method}\t${other.method}`
  let result = cache.get(key)
  if (result === undefined) {
    const pairs = other.pairs[score]
    const superset = method.pairs[score]
    result = pairs.every((flag, pair) => !flag || superset[pair] === 1)
    cache.set(key, result)
  }
  return result
}

/** Per ranking score and front method with a superset: the front method and its supersets scored on its pairs. */
export function samePairs (data: DatasetData, scores: ScoreRow[], masks: Map<MethodData, Uint8Array>): SamePairsRow[] {
  const rows: SamePairsRow[] = []
  for (const score of RANKINGS) {
    for (const point of front(points(data, scores, score))) {
      const pairs = point.method.pairs[score]
      const supersets = data.methods.filter(m => m !== point.method && covers(data, score, m, point.method))
      if (supersets.length === 0) continue
      for (const method of [point.method, ...supersets]) {
        const mask = masks.get(method)!
        const c = confusion(method, score, row => mask[row] === 1 && pairs[method.pair[row]] === 1)
        const x = fpr(c)
        const y = tpr(c)
        rows.push({
          dataset: data.truth.dataset,
          score,
          front_method: point.method.method,
          contrasts: point.contrasts,
          method: method.method,
          pAUC_5: roundR(area(x, y, 0.05), 4),
          pAUC_10: roundR(area(x, y, 0.1), 4)
        })
      }
    }
  }
  return rows
}

/**
 * Ranking by scaled p-value, the front methods ordered by the contrasts they compute give a chain of pair sets, starting
 * from the empty set, so the first step adds the pairs of the smallest front set (`from_method` null). Per step: the
 * pairs it adds by their protein (changed, unchanged, not scored) and those it drops, and the calls at an FDR of `fdr`,
 * as each method reports it, of every method that computes all pairs of the larger set on the scored pairs added.
 */
export function addedPairs (
  data: DatasetData,
  scores: ScoreRow[],
  masks: Map<MethodData, Uint8Array>,
  fdr = 0.05
): AddedPairsStep[] {
  const chain = front(points(data, scores, 'scaled.p_value')).sort((a, b) => a.contrasts - b.contrasts)
  return chain.map((step, i) => {
    const previous = i > 0 ? chain[i - 1] : null
    const to = step.method.pairs['scaled.p_value']
    const from = previous ? previous.method.pairs['scaled.p_value'] : new Uint8Array(to.length)
    const added = to.map((flag, pair) => flag && !from[pair] ? 1 : 0)
    // each added pair is a row of the larger set's method; whether a pair is scored depends on its protein only
    const truth = { positive: 0, negative: 0, not_scored: 0 }
    const mask = masks.get(step.method)!
    step.method.pair.forEach((pair, row) => {
      if (!added[pair]) return
      if (!mask[row]) truth.not_scored++
      else if (step.method.label[row]!.positive) truth.positive++
      else truth.negative++
    })
    const calls = data.methods.filter(m => covers(data, 'scaled.p_value', m, step.method)).map(method => {
      const counts = { TP: 0, FN: 0, FP: 0, TN: 0 }
      const scored = masks.get(method)!
      method.pair.forEach((pair, row) => {
        if (!added[pair] || !scored[row]) return
        const call = called(method.values.p_value_adjusted[row], fdr)
        if (method.label[row]!.positive) counts[call ? 'TP' : 'FN']++
        else counts[call ? 'FP' : 'TN']++
      })
      return { method: method.method, ...counts }
    })
    return {
      dataset: data.truth.dataset,
      from_method: previous ? previous.method.method : null,
      from_contrasts: previous ? previous.contrasts : 0,
      to_method: step.method.method,
      to_contrasts: step.contrasts,
      ...truth,
      dropped: from.reduce((sum, flag, pair) => sum + (flag && !to[pair] ? 1 : 0), 0),
      calls
    }
  })
}
