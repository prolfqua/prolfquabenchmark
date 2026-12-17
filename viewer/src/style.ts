import type { MethodStyle } from './data.js'
import type { Dash } from './shared/plotly.js'

// A method looks the same as in prolfqua's figures: colour, point shape and line type from
// workflow/scripts/method_styles.R (table method_styles; ggplot2 shapes and line types), translated to Plotly.

const SYMBOLS: Record<number, string> = {
  0: 'square-open',
  1: 'circle-open',
  2: 'triangle-up-open',
  3: 'cross-thin-open',
  4: 'x-thin-open',
  5: 'diamond-open',
  6: 'triangle-down-open',
  8: 'asterisk-open',
  10: 'circle-cross-open',
  15: 'square',
  16: 'circle',
  17: 'triangle-up',
  18: 'diamond'
}

const DASHES: Record<string, Dash> = {
  solid: 'solid',
  dashed: 'dash',
  dotted: 'dot',
  dotdash: 'dashdot',
  longdash: 'longdash',
  twodash: 'longdashdot'
}

/** A ggplot2 point shape number as a Plotly marker symbol. */
export function plotlySymbol (shape: number): string {
  const symbol = SYMBOLS[shape]
  if (!symbol) throw new Error(`No Plotly symbol for ggplot2 shape ${shape}`)
  return symbol
}

/**
 * A ggplot2 line type, a name or hex digits (on, off, ... in line widths), as a Plotly dash: a name or a list of
 * lengths, which Plotly accepts though its types list only the names.
 */
export function plotlyDash (linetype: string): Dash {
  const named = DASHES[linetype]
  if (named) return named
  if (/^[0-9A-F]{2,8}$/i.test(linetype)) {
    return [...linetype].map(digit => `${parseInt(digit, 16) * 2}px`).join(',') as Dash
  }
  throw new Error(`No Plotly dash for ggplot2 line type ${linetype}`)
}

export class Styles {
  /** The methods in the order of the prolfqua factory figure, external tools last. */
  readonly order: string[]
  private readonly byMethod: Map<string, MethodStyle>

  constructor (rows: MethodStyle[]) {
    this.order = rows.map(row => row.method)
    this.byMethod = new Map(rows.map(row => [row.method, row]))
  }

  of (method: string): MethodStyle {
    const style = this.byMethod.get(method)
    if (!style) throw new Error(`No style for method ${method}`)
    return style
  }

  marker (method: string, size = 9): { color: string; symbol: string; size: number } {
    const style = this.of(method)
    return { color: style.colour, symbol: plotlySymbol(style.shape), size }
  }

  line (method: string, width = 1.6): { color: string; dash: Dash; width: number } {
    const style = this.of(method)
    return { color: style.colour, dash: plotlyDash(style.linetype), width }
  }

  /** `methods` sorted by the style order. */
  sort (methods: Iterable<string>): string[] {
    const index = new Map(this.order.map((method, i) => [method, i]))
    return [...new Set(methods)].sort((a, b) => (index.get(a) ?? Infinity) - (index.get(b) ?? Infinity))
  }
}
