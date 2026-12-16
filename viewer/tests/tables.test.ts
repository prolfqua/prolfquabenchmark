import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainNumbers } from '../src/data.js'
import type { ScoreRow } from '../src/data.js'
import { fdp, field, median, pivot, round1, totalsOver } from '../src/tables.js'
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

test('totals over the chosen datasets: TP and FP summed where the method ran; methods that ran on none left out', () => {
  const row = (model_name: string, dataset: string, TP_FDR_5: number, FP_FDR_5: number) =>
    ({ model_name, dataset, TP_FDR_5, FP_FDR_5 }) as unknown as ScoreRow
  const rows = [row('lm', 'A', 10, 1), row('lm', 'B', 20, 3), row('proDA', 'B', 5, 0), row('limma', 'C', 7, 7)]
  assert.deepEqual(totalsOver(rows, ['lm', 'proDA', 'limma'], ['A', 'B']), [
    { method: 'lm', tp: 30, fp: 4, ran: 2 },
    { method: 'proDA', tp: 5, fp: 0, ran: 1 }
  ])
})
