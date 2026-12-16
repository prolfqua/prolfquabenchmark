// Point labels that overlap neither each other nor the points and stay inside the plot area. Plotly does not place
// labels itself: each label takes the first free one of eight positions around its point; a label with no free
// position is left out, its point still named by the legend and on hover. The caller fixes the axis ranges and gives
// the plot area's size in pixels, so data positions map to pixels.

export type LabelPosition =
  'top center' | 'top right' | 'top left' | 'middle right' | 'middle left' | 'bottom center' | 'bottom right' | 'bottom left'

export interface LabelPoint { x: number; y: number; text: string }

/** Axis ranges and the size in pixels of the plot area they span. */
export interface PlotArea { x: [number, number]; y: [number, number]; width: number; height: number }

const POSITIONS: LabelPosition[] = [
  'top center', 'top right', 'top left', 'middle right', 'middle left', 'bottom center', 'bottom right', 'bottom left'
]

/** Pixels per character and per line at font size 10, the space between point and label, and a marker's half size. */
const CHAR = 6
const LINE = 12
const GAP = 6
const MARKER = 5

interface Box { left: number; right: number; top: number; bottom: number }

function labelBox (px: number, py: number, width: number, position: LabelPosition): Box {
  const [vertical, horizontal] = position.split(' ')
  const side = vertical === 'middle' ? GAP : 0
  const left = horizontal === 'right' ? px + side : horizontal === 'left' ? px - width - side : px - width / 2
  const top = vertical === 'top' ? py - GAP - LINE : vertical === 'bottom' ? py + GAP : py - LINE / 2
  return { left, right: left + width, top, bottom: top + LINE }
}

const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * A position for each label, `null` where none is free; labels earlier in `labels` are placed first. `points` are all
 * the points drawn in the area, labelled or not; a label must not cover any of them but its own.
 */
export function placeLabels (
  labels: LabelPoint[], area: PlotArea, points: { x: number; y: number }[] = labels
): (LabelPosition | null)[] {
  const px = (x: number) => (x - area.x[0]) / (area.x[1] - area.x[0]) * area.width
  const py = (y: number) => (area.y[1] - y) / (area.y[1] - area.y[0]) * area.height
  const markers = points.map(point => ({
    x: point.x,
    y: point.y,
    box: { left: px(point.x) - MARKER, right: px(point.x) + MARKER, top: py(point.y) - MARKER, bottom: py(point.y) + MARKER }
  }))
  const placed: Box[] = []
  return labels.map(label => {
    const width = label.text.length * CHAR
    for (const position of POSITIONS) {
      const box = labelBox(px(label.x), py(label.y), width, position)
      const inside = box.left >= 0 && box.right <= area.width && box.top >= 0 && box.bottom <= area.height
      const free = inside && !placed.some(other => overlap(box, other)) &&
        !markers.some(marker => !(marker.x === label.x && marker.y === label.y) && overlap(box, marker.box))
      if (free) {
        placed.push(box)
        return position
      }
    }
    return null
  })
}

/** The range of `values` widened by `share` of their span on each side. */
export function paddedRange (values: number[], share = 0.08): [number, number] {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = (high - low || Math.abs(high) || 1) * share
  return [low - pad, high + pad]
}
