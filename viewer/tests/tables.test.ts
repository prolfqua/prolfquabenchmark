import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainNumbers } from '../src/data.js'
import { fdp, field, median, pivot, round1 } from '../src/tables.js'
import { formatRoute, parseRoute } from '../src/routes.js'

test('FDP is FP over all calls, null without calls', () => {
  assert.equal(fdp(90, 10), 10)
  assert.equal(fdp(0, 0), null)
})

test('median, rounding and field names', () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([1, 2, 3, 4]), 2.5)
  assert.equal(median([]), null)
  assert.equal(round1(null), '')
  assert.equal(round1(70.47767), '70.5')
  assert.equal(field('pAUC_10', 'scaled.p_value'), 'pAUC_10__scaled_p_value')
})

test('pivot keeps the first-seen row order', () => {
  const table = pivot([{ r: 'b', c: 'x', v: 1 }, { r: 'a', c: 'x', v: 2 }, { r: 'b', c: 'y', v: 3 }],
    item => item.r, item => item.c, item => item.v)
  assert.deepEqual([...table.keys()], ['b', 'a'])
  assert.equal(table.get('b')?.get('y'), 3)
})

test('Parquet INT64 values become numbers', () => {
  assert.deepEqual(plainNumbers({ n: 5n, name: 'x', share: 0.5 }), { n: 5, name: 'x', share: 0.5 })
})

test('routes round-trip through the hash; an unknown page is the overview', () => {
  assert.deepEqual(parseRoute('#results/Astral_DIANN/pareto'), { page: 'results', parts: ['Astral_DIANN', 'pareto'] })
  assert.equal(formatRoute({ page: 'summary', parts: ['1', 'fdr5'] }), '#summary/1/fdr5')
  assert.deepEqual(parseRoute('#nonsense'), { page: 'overview', parts: [] })
  assert.deepEqual(parseRoute(''), { page: 'overview', parts: [] })
})
