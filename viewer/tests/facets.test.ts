import assert from 'node:assert/strict'
import { test } from 'node:test'
import { axisTitles, facetGrid } from '../src/facets.js'

test('a grid names the axes of each panel and puts its title above it', () => {
  const grid = facetGrid(['a', 'b', 'c'], 2, 100, { x: 0, y: 0 })
  assert.deepEqual(grid.facets.map(facet => [facet.x, facet.y, facet.row, facet.column]),
    [['x', 'y', 0, 0], ['x2', 'y2', 0, 1], ['x3', 'y3', 1, 0]])
  const layout = grid.layout as Record<string, { domain?: number[]; anchor?: string }>
  assert.deepEqual(layout.xaxis2.domain, [0.5, 1])
  assert.equal(layout.yaxis3.anchor, 'x3')
  assert.deepEqual(layout.yaxis.domain, [0.5, 1])
  assert.equal(grid.layout.height, 2 * 100 + 40 + 60)
  assert.deepEqual(grid.layout.annotations?.map(note => note.text), ['a', 'b', 'c'])
})

test('x titles go on the lowest panel of each column, y titles on the first column', () => {
  const grid = facetGrid(['a', 'b', 'c'], 2, 100)
  axisTitles(grid, 'X', 'Y')
  const layout = grid.layout as Record<string, { title?: { text: string } }>
  assert.equal(layout.xaxis.title, undefined)
  assert.equal(layout.xaxis2.title?.text, 'X')
  assert.equal(layout.xaxis3.title?.text, 'X')
  assert.equal(layout.yaxis.title?.text, 'Y')
  assert.equal(layout.yaxis2.title, undefined)
})

test('rows may have their own heights; a wrong number of heights is an error', () => {
  const grid = facetGrid(['a', 'b'], 1, [300, 100], { x: 0, y: 0 })
  const layout = grid.layout as Record<string, { domain?: number[] }>
  assert.deepEqual(layout.yaxis.domain, [0.25, 1])
  assert.deepEqual(layout.yaxis2.domain, [0, 0.25])
  assert.throws(() => facetGrid(['a', 'b'], 1, [100]), /1 row heights for 2 rows/)
})
