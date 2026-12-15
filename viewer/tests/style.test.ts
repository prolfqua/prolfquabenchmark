import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Styles, plotlyDash, plotlySymbol } from '../src/style.js'

test('ggplot2 shapes map to Plotly symbols: filled for prolfqua, open for external tools', () => {
  assert.equal(plotlySymbol(16), 'circle')
  assert.equal(plotlySymbol(2), 'triangle-up-open')
  assert.throws(() => plotlySymbol(99), /No Plotly symbol/)
})

test('ggplot2 line types map to Plotly dashes, hex strings to dash lengths', () => {
  assert.equal(plotlyDash('dashed'), 'dash')
  assert.equal(plotlyDash('twodash'), 'longdashdot')
  assert.equal(plotlyDash('F282'), '30px,4px,16px,4px')
  assert.throws(() => plotlyDash('wavy'), /No Plotly dash/)
})

test('methods sort in the style order; a method without a style is an error', () => {
  const styles = new Styles([
    { method: 'prolfqua_lm', family: 'linear models', colour: '#4a78b0', shape: 16, linetype: 'solid' },
    { method: 'proDA', family: 'external', colour: '#4d4d4d', shape: 2, linetype: 'longdash' }
  ])
  assert.deepEqual(styles.sort(['proDA', 'prolfqua_lm', 'proDA']), ['prolfqua_lm', 'proDA'])
  assert.deepEqual(styles.marker('proDA'), { color: '#4d4d4d', symbol: 'triangle-up-open', size: 9 })
  assert.throws(() => styles.of('msqrob2'), /No style for method msqrob2/)
})
