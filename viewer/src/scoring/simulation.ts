import { area } from './confusion.js'
import { missing } from './ground-truth.js'

// Scores of the missingness simulation (workflow/scripts/simulate_missingness.R): per scenario, seed and method, every
// simulated protein ranked by its p-value; unlike the benchmark, a protein without a p-value is not left out but ranks
// last, so a method is charged for the proteins it does not test.

/** The p-value of a simulated protein (null without one) and whether it differs. */
export interface SimulatedPValue {
  scenario: string
  seed: number
  method: string
  positive: boolean
  p_value: number | null
}

/** A simulation job: its scenario, the share of missing values and of proteins with a p-value. */
export interface SimulationJob {
  scenario: string
  description: string
  seed: number
  method: string
  missing: number
  with_p_value: number
}

export interface SimulationScore extends SimulationJob {
  pAUC_5: number
  pAUC_10: number
}

/**
 * Partial areas under the ROC curve of one job: proteins ranked by -log10(p), highest first, those without a p-value
 * last, ties in simulation order; the curve starts at (0, 0).
 */
export function rankByPValue (rows: SimulatedPValue[]): { pAUC_5: number; pAUC_10: number } {
  const score = rows.map(row => missing(row.p_value) ? -Infinity : -Math.log10(row.p_value))
  // a comparison of two infinite scores is NaN, which sort() takes as a tie
  const order = rows.map((_, i) => i).sort((a, b) => score[b] - score[a])
  const positives = rows.filter(row => row.positive).length
  const negatives = rows.length - positives
  const tpr = [0]
  const fpr = [0]
  let tp = 0
  let fp = 0
  for (const i of order) {
    if (rows[i].positive) tp++
    else fp++
    tpr.push(tp / positives)
    fpr.push(fp / negatives)
  }
  return { pAUC_5: area(fpr, tpr, 0.05), pAUC_10: area(fpr, tpr, 0.1) }
}

/** The scores of every job; the p-values of a job are its rows with its scenario, seed and method. */
export function simulationScores (pValues: SimulatedPValue[], jobs: SimulationJob[]): SimulationScore[] {
  const key = (row: { scenario: string; seed: number; method: string }) => `${row.scenario}\t${row.seed}\t${row.method}`
  const byJob = new Map<string, SimulatedPValue[]>()
  for (const row of pValues) {
    let rows = byJob.get(key(row))
    if (!rows) byJob.set(key(row), rows = [])
    rows.push(row)
  }
  return jobs.map(job => {
    const rows = byJob.get(key(job))
    if (!rows) throw new Error(`no p-values for ${key(job)}`)
    return { ...job, ...rankByPValue(rows) }
  })
}
