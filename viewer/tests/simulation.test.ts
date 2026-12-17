import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readTable } from '../scripts/node-tables.js'
import { rankByPValue, simulationScores } from '../src/scoring/simulation.js'
import type { SimulatedPValue, SimulationJob, SimulationScore } from '../src/scoring/simulation.js'

// The missingness simulation scored from its p-values against the scores the R script computed from the same seeded
// simulation (fixtures/missingness: one scenario, every seed and method).

const FIXTURE = new URL('fixtures/missingness/', import.meta.url).pathname

test('proteins without a p-value rank last; the curve starts at (0, 0)', () => {
  // 2 changed proteins (p 0.01 and 0.05) and 20 unchanged, the first without a p-value: ranked last, the curve passes
  // (0, 0.5), (0.05, 0.5), (0.05, 1); ranked first, it would start along the FPR axis and pAUC_10 would be 0
  const rows = [
    { positive: false, p_value: null },
    { positive: true, p_value: 0.01 },
    { positive: true, p_value: 0.05 },
    { positive: false, p_value: 0.02 },
    ...Array.from({ length: 18 }, (_, i) => ({ positive: false, p_value: 0.06 + i / 100 }))
  ].map(row => ({ scenario: 's', seed: 1, method: 'm', ...row })) as SimulatedPValue[]
  assert.deepEqual(rankByPValue(rows), { pAUC_5: 0, pAUC_10: 25 })
})

test('missingness scores as in R', async () => {
  const scores = simulationScores(
    await readTable<SimulatedPValue>(`${FIXTURE}p_values.parquet`),
    await readTable<SimulationJob>(`${FIXTURE}jobs.parquet`)
  )
  const expected = await readTable<SimulationScore>(`${FIXTURE}expected.parquet`)
  assert.equal(scores.length, expected.length)
  for (const want of expected) {
    const got = scores.find(row => row.seed === want.seed && row.method === want.method)!
    for (const column of ['pAUC_5', 'pAUC_10', 'missing', 'with_p_value'] as const) {
      assert.ok(Math.abs(got[column] - want[column]) <= 1e-9 * Math.max(1, Math.abs(want[column])),
        `${want.seed} ${want.method} ${column}: ${got[column]} != ${want[column]}`)
    }
  }
})
