import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readTable } from '../scripts/node-tables.js'
import type { AddedPairsRow, CurveRow, MethodRow, SamePairsRow, ScoreRow } from '../src/data.js'
import { area, grid, roundR } from '../src/scoring/confusion.js'
import { prepareDataset } from '../src/scoring/dataset.js'
import type { ContrastRow, ObservedRow } from '../src/scoring/dataset.js'
import type { DatasetTruth, ProteinRow } from '../src/scoring/ground-truth.js'
import { paretoOptimal } from '../src/scoring/pairs.js'
import { scoreDataset } from '../src/scoring/summary.js'

// The scores of Plasma_DIANN (positives expected to decrease, contaminants labelled HUMAN, ties in the ranking)
// against those prolfquabenchmark's R code computed from the same contrasts (fixtures/Plasma_DIANN/expected), under
// each combination of the switches.

const FIXTURE = new URL('fixtures/Plasma_DIANN/', import.meta.url).pathname
const NUMERIC_TOLERANCE = 1e-9

test('trapezoid areas, R rounding and grids as in R', () => {
  // the point at the threshold is left out, as in ms_bench_auc()
  assert.equal(area([0, 0.1, 0.2, 0.5, 1], [0, 0.4, 0.7, 0.9, 1]), 31.5)
  assert.equal(area([0, 0.02, 0.04, 0.06], [0, 0.5, 1, 1], 0.05), 0.5 * (0.02 * 0.5 + 0.02 * 1.5) / 0.05 * 100)
  assert.equal(roundR(0.12345, 4), 0.1235)
  assert.equal(roundR(2.5, 0), 2)
  assert.equal(grid(0, 0.25, 0.0025).length, 101)
  assert.deepEqual(paretoOptimal([1, 2, 3], [3, 2, 1]), [true, true, true])
  assert.deepEqual(paretoOptimal([1, 2], [1, 2]), [false, true])
})

function byKey<T> (rows: T[], key: (row: T) => string): Map<string, T> {
  const map = new Map<string, T>()
  for (const row of rows) {
    assert.ok(!map.has(key(row)), `duplicate key ${key(row)}`)
    map.set(key(row), row)
  }
  return map
}

function assertRows<T extends object> (actual: T[], expected: T[], key: (row: T) => string, what: string) {
  const got = byKey(actual, key)
  const want = byKey(expected, key)
  assert.deepEqual([...got.keys()].sort(), [...want.keys()].sort(), `${what}: rows`)
  for (const [k, row] of want) {
    for (const [column, value] of Object.entries(row)) {
      const other = (got.get(k) as Record<string, unknown>)[column]
      if (typeof value === 'number' && typeof other === 'number' && !Number.isInteger(value)) {
        assert.ok(Math.abs(value - other) <= NUMERIC_TOLERANCE, `${what} ${k} ${column}: ${other} != ${value}`)
      } else {
        assert.equal(other ?? null, value ?? null, `${what} ${k} ${column}`)
      }
    }
  }
}

const truth = (await readTable<DatasetTruth>(`${FIXTURE}datasets.parquet`)).find(row => row.dataset === 'Plasma_DIANN')!
const methods = await readTable<MethodRow>(`${FIXTURE}methods.parquet`)
const data = prepareDataset(
  truth,
  await readTable<ContrastRow>(`${FIXTURE}contrasts.parquet`),
  await readTable<ProteinRow>(`${FIXTURE}proteins.parquet`),
  await readTable<ObservedRow>(`${FIXTURE}observed.parquet`)
)

for (const peptides of [1, 2]) {
  for (const contaminants of [true, false]) {
    const name = `peptides${peptides}_contaminants_${contaminants ? 'in' : 'out'}`
    test(`Plasma_DIANN scored as in R: ${name}`, async () => {
      const expected = `${FIXTURE}expected/${name}/`
      const scored = scoreDataset(data, methods, { peptides, contaminants })
      assertRows(scored.scores, await readTable<ScoreRow>(`${expected}scores.parquet`),
        row => `${row.model_name} ${row.contrast} ${row.score}`, 'scores')
      assertRows(scored.curves, await readTable<CurveRow>(`${expected}curves.parquet`),
        row => `${row.method} ${row.curve} ${row.score} ${row.x}`, 'curves')
      assertRows(scored.samePairs, await readTable<SamePairsRow>(`${expected}same_pairs.parquet`),
        row => `${row.score} ${row.front_method} ${row.method}`, 'same pairs')
      // R's added pairs have no first step (from the empty set to the smallest front set)
      assertRows(scored.addedPairs.filter(row => row.from_method !== null),
        await readTable<AddedPairsRow>(`${expected}added_pairs.parquet`),
        row => `${row.from_method} ${row.to_method} ${row.method}`, 'added pairs')
      // the first step's pairs are those the smallest front set computes: its scored positives and negatives
      const first = scored.addedPairs.filter(row => row.from_method === null)
      const smallest = scored.scores.find(row => row.model_name === first[0].to_method && row.contrast === 'all' &&
        row.score === 'scaled.p_value')!
      assert.ok(first.some(row => row.method === smallest.model_name))
      for (const row of first) {
        assert.equal(row.dropped, 0)
        assert.equal(row.TP + row.FN, smallest.n_TP)
        assert.equal(row.FP + row.TN, smallest.n_TN)
      }
      const [observed] = await readTable<{ n_observed: number }>(`${expected}n_observed.parquet`)
      assert.equal(scored.nObserved, observed.n_observed)
    })
  }
}
