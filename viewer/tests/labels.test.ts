import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paddedRange, placeLabels } from '../src/labels.js'

const area = { x: [0, 100] as [number, number], y: [0, 100] as [number, number], width: 500, height: 500 }

test('a lone label goes above its point', () => {
  assert.deepEqual(placeLabels([{ x: 50, y: 50, text: 'lm' }], area), ['top center'])
})

test('a label near the right edge turns left instead of leaving the plot', () => {
  const [position] = placeLabels([{ x: 99, y: 50, text: 'prolfqua_lm_impute' }], area)
  assert.ok(position?.endsWith('left'), `got ${position}`)
})

test('labels of points close together take different positions', () => {
  const positions = placeLabels([{ x: 50, y: 50, text: 'limma' }, { x: 50.5, y: 50, text: 'deqms' }], area)
  assert.notEqual(positions[0], positions[1])
  assert.ok(positions.every(position => position !== null))
})

test('a label with no free position is left out', () => {
  const crowd = Array.from({ length: 12 }, (_, i) => ({ x: 50 + i * 0.01, y: 50, text: `method_${i}` }))
  const positions = placeLabels(crowd, area)
  assert.ok(positions.includes(null))
  assert.equal(positions[0], 'top center')
})

test('a label does not cover another point', () => {
  // a point 3 px above: the label cannot go on top
  const positions = placeLabels([{ x: 50, y: 50, text: 'lm' }], area, [{ x: 50, y: 50 }, { x: 50, y: 53 }])
  assert.ok(!positions[0]?.startsWith('top'), `got ${positions[0]}`)
})

test('paddedRange widens the span on both sides', () => {
  assert.deepEqual(paddedRange([10, 20], 0.1), [9, 21])
  assert.deepEqual(paddedRange([5, 5], 0.1), [4.5, 5.5])
})
