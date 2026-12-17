import { html } from '../shared/lit.js'
import type { TemplateResult } from '../shared/lit.js'
import type { Data, Shape } from '../shared/plotly.js'
import type { CalibrationRow } from '../data.js'
import { axisTitles, facetGrid } from '../facets.js'
import type { SimulationScore } from '../scoring/simulation.js'
import type { Simulations } from '../store.js'
import type { Styles } from '../style.js'
import { decimalColumn, integerColumn, tabs } from './common.js'

// The simulations: lm_impute and limpa under simulated missingness (scored by the viewer from their p-values), and the
// calibration of the prolfqua models on simulated data with known fold changes. Route: [missingness|calibration,
// scenario].

const VIEWS = [['missingness', 'Missingness'], ['calibration', 'Calibration']] as const
const SAMPLES = Array.from({ length: 8 }, (_, i) => `S${i + 1}`)
const VERSION_COLOURS = ['#7570b3', '#d95f02']

const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length
const sd = (values: number[]) => {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, x) => sum + (x - m) ** 2, 0) / (values.length - 1))
}
const unique = <T>(values: T[]) => [...new Set(values)]

interface MethodSummary { scenario: string; method: string; missing: number; pAUC_10: number; sd_10: number; pAUC_5: number; min: number; max: number }

function summarise (scores: SimulationScore[]): MethodSummary[] {
  const groups = new Map<string, SimulationScore[]>()
  for (const row of scores) {
    const key = `${row.scenario}\t${row.method}`
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups.values()].map(rows => ({
    scenario: rows[0].scenario,
    method: rows[0].method,
    missing: mean(rows.map(row => row.missing)),
    pAUC_10: mean(rows.map(row => row.pAUC_10)),
    sd_10: sd(rows.map(row => row.pAUC_10)),
    pAUC_5: mean(rows.map(row => row.pAUC_5)),
    min: Math.min(...rows.map(row => row.pAUC_10)),
    max: Math.max(...rows.map(row => row.pAUC_10))
  }))
}

function missingnessView (simulations: Simulations, styles: Styles, scenario: string | undefined, go: (parts: string[]) => void): TemplateResult {
  const { scores, cells } = simulations
  const scenarios = unique(scores.map(row => row.scenario))
  const descriptions = new Map(scores.map(row => [row.scenario, row.description]))
  const methods = styles.sort(unique(scores.map(row => row.method)))
  const seeds = unique(scores.map(row => row.seed)).length
  const summary = summarise(scores)
  const width = 0.7 / methods.length
  const traces: Data[] = methods.map((method, j) => {
    const rows = scenarios.map(s => summary.find(row => row.scenario === s && row.method === method)!)
    return {
      type: 'scatter', mode: 'markers', name: method, marker: styles.marker(method),
      x: scenarios.map((_, i) => i + (j - (methods.length - 1) / 2) * width),
      y: rows.map(row => row.pAUC_10),
      error_y: { type: 'data', symmetric: false, array: rows.map(row => row.max - row.pAUC_10), arrayminus: rows.map(row => row.pAUC_10 - row.min), thickness: 1, width: 0 },
      customdata: rows.map(row => [row.scenario, row.min, row.max]),
      hovertemplate: `${method}<br>%{customdata[0]}<br>pAUC_10 %{y:.1f} (%{customdata[1]:.1f} to %{customdata[2]:.1f})<extra></extra>`
    }
  })
  const wide = scenarios.map(s => ({
    scenario: s,
    ...Object.fromEntries(methods.map(method => [method, summary.find(row => row.scenario === s && row.method === method)?.pAUC_10 ?? null]))
  }))
  const active = scenarios.includes(scenario ?? '') ? scenario! : scenarios[0]
  const activeRows = summary.filter(row => row.scenario === active)
  const missing = new Map<number, Set<string>>()
  for (const cell of cells.filter(row => row.scenario === active)) {
    let samples = missing.get(cell.rank)
    if (!samples) missing.set(cell.rank, samples = new Set())
    samples.add(cell.sample)
  }
  const proteins = Math.max(...cells.map(cell => cell.rank))
  const heatmap: Data[] = [{
    type: 'heatmap', x: SAMPLES, y: Array.from({ length: proteins }, (_, i) => i + 1),
    z: Array.from({ length: proteins }, (_, i) => SAMPLES.map(sample => missing.get(i + 1)?.has(sample) ? 1 : null)),
    colorscale: [[0, '#000'], [1, '#000']], showscale: false, hoverinfo: 'skip'
  }]
  const divider: Partial<Shape> = { type: 'line', xref: 'x', yref: 'paper', x0: 3.5, x1: 3.5, y0: 0, y1: 1, line: { color: '#888', width: 1 } }
  return html`
    <p class="lead">
      How well do <code>lm_impute</code>, its three detection modes, its posterior mode and limpa rank differentially
      abundant proteins when values go missing at low intensity (MNAR), at random (MCAR), or when some samples lose more
      than the others? Proteins are simulated, values removed under ${scenarios.length} scenarios, ${seeds} simulations
      each, and every method ranks the proteins by its p-value.
    </p>
    <bench-plot .traces=${traces} .layout=${{
      height: 420, margin: { b: 120 },
      xaxis: { tickvals: scenarios.map((_, i) => i), ticktext: scenarios, tickangle: -30, zeroline: false },
      yaxis: { title: { text: 'pAUC_10' } }
    }} caption="Partial area under the ROC curve up to 10% false positive rate (pAUC_10), mean and range over the simulations."></bench-plot>
    <bench-table .columns=${[
      { title: 'scenario', field: 'scenario', frozen: true },
      ...methods.map(method => decimalColumn(method.replace(/^prolfqua_/, ''), method))
    ]} .rows=${wide} caption="pAUC_10, mean over the simulations; prolfqua methods without their prolfqua_ prefix."></bench-table>
    <h3>Simulation</h3>
    <ul>
      <li>3000 proteins; log2 mean abundance ~ N(22, 2), standard deviation 0.25 × lognormal(0, 0.3)</li>
      <li>Two groups of four samples: Ctrl (S1-S4) and T (S5-S8)</li>
      <li>20% of the proteins differ, log2 fold change +1 or -1 in T</li>
      <li>Intensity-dependent loss (MNAR): a value y of sample s is lost with probability <code>plogis((t_s - y) / 0.5)</code>; the threshold t_s is set so that sample s loses a given number of proteins on average</li>
      <li>Random loss (MCAR): each value is lost with a fixed probability, independent of its intensity</li>
      <li>Samples that lose more: S1, then S1 and S5, then S1, S5 and S2, alternating between the groups</li>
      <li>Scoring: proteins ranked by -log10(p-value); proteins without a p-value rank last; pAUC_10 and pAUC_5 are the partial areas up to 10% and 5% false positive rate, in percent</li>
    </ul>
    <h3>Methods</h3>
    <p>
      All methods fit <code>~ group_</code> to the protein abundances. The limit of detection (LOD) of
      <code>lm_impute</code> is the 10% quantile of the observed values in the groups observed least often. The table
      <a href="https://fgcz.github.io/prolfqua/articles/LMImputeModels.html#where-the-modes-differ">Where the modes
      differ</a> of the prolfqua vignette compares the modes step by step, and
      <a href="https://fgcz.github.io/prolfqua/articles/LMImputeModels.html">lm_impute: the models for missing
      values</a> gives the formulas.
    </p>
    <ul>
      <li><b>prolfqua_lm_impute</b>: a linear model on the observed values; only a protein whose fit fails, usually because a group has no observations, is refitted with its missing values at the LOD</li>
      <li><b>prolfqua_lm_impute_detection</b>: every protein with missing values is refitted, each missing value at (LOD + N m) / (N + 1), with N and m the number and mean of the observed values of its group, with weight P; the observed values have weight 1</li>
      <li><b>prolfqua_lm_impute_detection_p0_sample</b>: as <code>prolfqua_lm_impute_detection</code>, with p0 per sample</li>
      <li><b>prolfqua_lm_impute_tobit</b>: a detection curve and p0 per sample; each missing value enters at the mean of the protein's normal below its sample's detection threshold instead of the LOD</li>
      <li><b>prolfqua_lm_impute_posterior</b>: a probit detection curve with a random-loss floor per sample; each missing value enters at its mean given that it is missing, counts as one observation in the estimate and by its information in the standard errors, and adds nothing to the residual variance</li>
      <li><b>prolfqua_limpa</b>: limpa's <code>imputeByExpTilt()</code> fills the missing values from a detection probability curve, then <code>voomaLmFitWithImputation()</code> fits the model</li>
    </ul>
    <p>
      The weight P of a missing value: a logistic regression <code>missing ~ x</code> over all cells (protein × sample;
      x the protein's fitted value of the cell's group; <code>missing ~ x + sample</code> in <code>tobit</code>) gives
      the missing rate at x; P keeps its excess over p0, the loss that does not depend on intensity,
      <code>P = max(0, (P_curve - p0) / (1 - p0))</code>, with p0 the observed missing rate of the cells whose x is in
      the top quarter (per sample in <code>detection_p0_sample</code> and <code>tobit</code>). A cell in a group without
      observations gets x = LOD and P = 1. Under pure random loss P is about 0, so
      <code>prolfqua_lm_impute_detection</code> fits only the observed values; under pure intensity-dependent loss P is
      the curve.
    </p>
    <h3>Scenarios</h3>
    ${tabs(scenarios.map(s => [s, s] as const), active, key => go(['missingness', key]))}
    <p>${descriptions.get(active)} Missing values: ${(100 * activeRows[0].missing).toFixed(1)}%.</p>
    <div class="simulation-scenario">
      <bench-plot .traces=${heatmap} .layout=${{
        height: 460, width: 300, margin: { l: 60, r: 10, t: 10, b: 50 }, shapes: [divider],
        xaxis: { title: { text: 'Ctrl (S1-S4) | T (S5-S8)' } },
        yaxis: { title: { text: 'protein, by mean abundance' }, range: [0, proteins] }
      }} caption="The first simulation: one row per protein, sorted by mean abundance (lowest at the bottom), one column per sample, missing values in black."></bench-plot>
      <bench-table .columns=${[
        { title: 'method', field: 'method' },
        decimalColumn('pAUC_10', 'pAUC_10'),
        decimalColumn('sd pAUC_10', 'sd_10'),
        decimalColumn('pAUC_5', 'pAUC_5')
      ]} .rows=${styles.sort(activeRows.map(row => row.method)).map(method => activeRows.find(row => row.method === method))}
        caption=${`${active}: mean over the simulations.`}></bench-table>
    </div>`
}

interface CalibrationSummary {
  scenario: string
  method: string
  version: string
  stratum?: string
  nulls: number
  p05: number
  p01: number
  coverage: number
  calls: number
  FDP: number
}

/** Rates in percent of the rows grouped by `by`. */
function calibrate (rows: CalibrationRow[], by: (row: CalibrationRow) => Record<string, string>): CalibrationSummary[] {
  const groups = new Map<string, CalibrationRow[]>()
  for (const row of rows) {
    const key = JSON.stringify(by(row))
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  const sum = (group: CalibrationRow[], column: keyof CalibrationRow) => group.reduce((total, row) => total + (row[column] as number), 0)
  return [...groups].map(([key, group]) => ({
    ...JSON.parse(key) as Pick<CalibrationSummary, 'scenario' | 'method' | 'version' | 'stratum'>,
    nulls: sum(group, 'n_null'),
    p05: 100 * sum(group, 'null_p05') / sum(group, 'n_null'),
    p01: 100 * sum(group, 'null_p01') / sum(group, 'n_null'),
    coverage: 100 * sum(group, 'ci_covered') / sum(group, 'n_ci'),
    calls: sum(group, 'calls'),
    FDP: 100 * sum(group, 'false_calls') / Math.max(sum(group, 'calls'), 1)
  }))
}

const RATE_COLUMNS = [
  integerColumn('nulls', 'nulls'),
  decimalColumn('p < 0.05 (%)', 'p05'),
  decimalColumn('p < 0.01 (%)', 'p01'),
  decimalColumn('coverage (%)', 'coverage'),
  integerColumn('calls', 'calls'),
  decimalColumn('FDP (%)', 'FDP')
]

function calibrationView (simulations: Simulations, scenario: string | undefined, go: (parts: string[]) => void): TemplateResult {
  const rows = simulations.calibration
  const versions = unique(rows.map(row => `prolfqua ${row.prolfqua}`))
  const scenarios = unique(rows.map(row => row.scenario))
  const descriptions = new Map(rows.map(row => [row.scenario, row.description]))
  const seeds = unique(rows.map(row => row.seed)).length
  const order = (a: CalibrationSummary, b: CalibrationSummary) =>
    scenarios.indexOf(a.scenario) - scenarios.indexOf(b.scenario) || (a.stratum ?? '').localeCompare(b.stratum ?? '') ||
    a.method.localeCompare(b.method) || versions.indexOf(a.version) - versions.indexOf(b.version)
  const summary = calibrate(rows, row => ({ scenario: row.scenario, method: row.method, version: `prolfqua ${row.prolfqua}` }))
    .sort(order)
  // room between the panels for the method names on each panel's y axis
  const grid = facetGrid(scenarios, 3, 160, { x: 0.2, y: 60 })
  axisTitles(grid, 'true nulls with p < 0.05 (%)', '')
  const layout = grid.layout as Record<string, Record<string, unknown>>
  const traces: Data[] = []
  const shapes: Partial<Shape>[] = []
  grid.facets.forEach((facet, i) => {
    layout[facet.yaxis].type = 'category'
    shapes.push({
      type: 'line', xref: facet.x as 'x', yref: `${facet.y} domain` as 'y', x0: 5, x1: 5, y0: 0, y1: 1,
      line: { dash: 'dash', color: '#888', width: 1 }
    })
    versions.forEach((version, v) => {
      const points = summary.filter(row => row.scenario === scenarios[i] && row.version === version)
      traces.push({
        type: 'scatter', mode: 'markers', x: points.map(row => row.p05), y: points.map(row => row.method),
        xaxis: facet.x, yaxis: facet.y, name: version, legendgroup: version, showlegend: i === 0,
        marker: { color: VERSION_COLOURS[v % VERSION_COLOURS.length], size: 8 },
        hovertemplate: `%{y}<br>p < 0.05: %{x:.1f}%<extra>${version}</extra>`
      })
    })
  })
  const active = scenarios.includes(scenario ?? '') ? scenario! : scenarios[0]
  const byStratum = calibrate(rows.filter(row => row.scenario === active),
    row => ({ scenario: row.scenario, stratum: row.stratum, method: row.method, version: `prolfqua ${row.prolfqua}` }))
    .sort(order)
  return html`
    <p class="lead">
      Each of the ${scenarios.length} scenarios simulates one problem that the review of prolfqua 1.17.1 found and runs
      the methods it concerns on simulated data with known fold changes, ${seeds} simulations per scenario. A method is
      calibrated when, among the true nulls, about 5% reach p < 0.05 and 1% p < 0.01, its 95% intervals cover the true
      fold change about 95% of the time, and at most about 5% of its calls at FDR < 0.05 are false. Versions:
      ${versions.join(', ')}; ${versions[0]} is the version before the fixes.
    </p>
    <bench-plot .traces=${traces} .layout=${{ ...grid.layout, shapes, legend: { orientation: 'h', y: -0.08 } }}
      caption="True nulls with p < 0.05, in percent over all simulations, contrasts and strata; calibrated at the dashed line (5%)."></bench-plot>
    <bench-table .columns=${[
      { title: 'scenario', field: 'scenario', frozen: true },
      { title: 'method', field: 'method' },
      { title: 'version', field: 'version' },
      ...RATE_COLUMNS
    ]} .rows=${summary} caption="Rates in percent over all simulations, contrasts and strata: true nulls with p < 0.05 and p < 0.01, 95% intervals covering the true fold change, calls at FDR < 0.05 and the false discovery proportion among them."></bench-table>
    <h3>Simulation</h3>
    <ul>
      <li>Proteins: mean log2 abundance N(22, 1.5); residual sd from a scaled inverse chi-square (0.2, 8 df), in the LOD scenarios rising up to 3x at low intensity; 20% of the proteins change by ±1 in group A</li>
      <li>Peptide scenarios: 2 to 12 peptides per protein, a peptide offset N(0, 1) drawn once per peptide, residual sd 0.25, and a protein × sample effect shared by the protein's peptides that takes the share rho of the residual variance</li>
      <li>Paired scenarios: a subject effect per protein and subject, shared by the subject's samples in both groups</li>
      <li>Loss: at random, and at low intensity with probability plogis((threshold − y) / 0.5), the threshold a quantile of all values</li>
      <li>Fit weights: the number of peptides seen per sample, fewer at low intensity</li>
      <li>Strata of protein × contrast: both groups observed in every sample; partly missing; one group without observations, by the number of observed values in the other group</li>
    </ul>
    <h3>Scenarios</h3>
    ${tabs(scenarios.map(s => [s, s] as const), active, key => go(['calibration', key]))}
    <p>${descriptions.get(active)}</p>
    <bench-table .columns=${[
      { title: 'stratum', field: 'stratum', frozen: true },
      { title: 'method', field: 'method' },
      { title: 'version', field: 'version' },
      ...RATE_COLUMNS
    ]} .rows=${byStratum} caption=${`${active}: rates in percent per stratum of protein × contrast.`}></bench-table>`
}

export function simulationsPage (
  simulations: Simulations, styles: Styles, parts: string[], go: (parts: string[]) => void
): TemplateResult {
  const view = VIEWS.find(([key]) => key === parts[0])?.[0] ?? 'missingness'
  return html`
    ${tabs(VIEWS, view, key => go([key]))}
    ${view === 'missingness' ? missingnessView(simulations, styles, parts[1], go) : calibrationView(simulations, parts[1], go)}`
}
