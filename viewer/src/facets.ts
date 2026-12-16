import type { Annotations, Layout } from './shared/plotly.js'

// Small multiples in one Plotly figure: a grid of panels, each with its own x and y axis and a title above it.

export interface Facet {
  /** Trace axis references, e.g. "x2" and "y2". */
  x: string
  y: string
  /** Layout keys of the axes, e.g. "xaxis2" and "yaxis2". */
  xaxis: string
  yaxis: string
  row: number
  column: number
}

export interface FacetGrid { facets: Facet[]; layout: Partial<Layout> }

const MARGIN = { t: 40, b: 60, l: 70, r: 20 }

/**
 * Panels for `titles` in `columns` columns; `panelHeight` the height in pixels of every row, or of each row; `gap` the
 * space between panels, x as a share of the width, y in pixels (above each panel it holds the title). The layout has
 * the axes, the titles and the figure height; the y axes widen the left margin to fit their labels.
 */
export function facetGrid (
  titles: string[], columns: number, panelHeight: number | number[], gap = { x: 0.04, y: 60 }
): FacetGrid {
  const rows = Math.ceil(titles.length / columns)
  const heights = Array.isArray(panelHeight) ? panelHeight : Array.from({ length: rows }, () => panelHeight)
  if (heights.length !== rows) throw new Error(`facetGrid: ${heights.length} row heights for ${rows} rows`)
  const plotHeight = heights.reduce((sum, h) => sum + h, 0) + (rows - 1) * gap.y
  const height = plotHeight + MARGIN.t + MARGIN.b
  const width = (1 - gap.x * (columns - 1)) / columns
  // top of each row as a share of the plot height, from the top
  const tops = heights.map((_, row) => 1 - (heights.slice(0, row).reduce((sum, h) => sum + h, 0) + row * gap.y) / plotHeight)
  const layout: Record<string, unknown> = { height, margin: MARGIN }
  const annotations: Partial<Annotations>[] = []
  const facets = titles.map((title, i) => {
    const row = Math.floor(i / columns)
    const column = i % columns
    const suffix = i === 0 ? '' : String(i + 1)
    const x0 = column * (width + gap.x)
    const y1 = tops[row]
    layout[`xaxis${suffix}`] = { domain: [x0, x0 + width], anchor: `y${suffix}` }
    layout[`yaxis${suffix}`] = { domain: [Math.max(0, y1 - heights[row] / plotHeight), y1], anchor: `x${suffix}`, automargin: true }
    annotations.push({
      text: title,
      x: x0 + width / 2,
      y: y1,
      xref: 'paper',
      yref: 'paper',
      xanchor: 'center',
      yanchor: 'bottom',
      showarrow: false,
      font: { size: 12 }
    })
    return { x: `x${suffix}`, y: `y${suffix}`, xaxis: `xaxis${suffix}`, yaxis: `yaxis${suffix}`, row, column }
  })
  layout.annotations = annotations
  return { facets, layout: layout as Partial<Layout> }
}

/** Sets the axis titles: x on the panels of the bottom row, y on the panels of the first column. */
export function axisTitles (grid: FacetGrid, x: string, y: string): void {
  const rows = Math.max(...grid.facets.map(facet => facet.row)) + 1
  const layout = grid.layout as Record<string, Record<string, unknown>>
  for (const facet of grid.facets) {
    const last = facet.row === rows - 1 || !grid.facets.some(other => other.row === facet.row + 1 && other.column === facet.column)
    if (last) layout[facet.xaxis].title = { text: x }
    if (facet.column === 0) layout[facet.yaxis].title = { text: y }
  }
}
