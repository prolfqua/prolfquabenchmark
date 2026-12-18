import { parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import type { ContrastRow, ObservedRow } from './scoring/dataset.js'
import type { ProteinRow, Switches } from './scoring/ground-truth.js'
import type { SimulatedPValue, SimulationJob } from './scoring/simulation.js'

// The tables the pipeline writes for the viewer (workflow/scripts/viewer_tables.py), one Parquet file each, read from
// the latest version of the Zenodo results record or, on the dev server, from results/viewer/data; and the scores the
// viewer computes from them (src/scoring).

export interface ScoreRow {
  model_name: string
  model_description: string
  dataset: string
  contrast: string
  score: string
  AUC: number
  pAUC_5: number
  pAUC_10: number
  pAUC_20: number
  AP: number
  pAP_50: number
  pAP_80: number
  n_TP: number
  n_TN: number
  n_total: number
  n_missing_contrasts: number
  TP_FDR_5: number
  FP_FDR_5: number
  TP_FDR_10: number
  FP_FDR_10: number
  TP_FDR_25: number
  FP_FDR_25: number
  level: string
  tool_version: string
}
/** y: null before the first point of the curve */
export interface CurveRow { dataset: string; method: string; curve: string; score: string; x: number; y: number | null }
export interface MethodRow {
  dataset: string
  method: string
  tool: string
  tool_version: string
  level: string
  input: string
  description: string
  fit_seconds: number
  fit_max_rss_mb: number | null
}
export interface MethodStyle { method: string; family: string; colour: string; shape: number; linetype: string }
/** A dataset and its ground truth: labels and organism patterns of the changed and unchanged proteins. */
export interface DatasetRow {
  dataset: string
  input_file: string
  description: string
  positive: string
  positive_pattern: string
  /** pattern of the positives expected to decrease */
  positive_down: string | null
  negative: string
  negative_pattern: string
  /** the peptides a protein needs to be scored by default (config) */
  min_peptides: number
}
/** A dataset as scored under the switches: `min_peptides` and `contaminants` are theirs. */
export interface DatasetView extends DatasetRow {
  /** contaminants scored */
  contaminants: boolean
  /** protein and contrast pairs with an observed value in a compared group, among the scored proteins */
  n_observed: number
}
export interface PreprocessingRow { dataset: string; step: string }
export interface SamePairsRow {
  dataset: string
  score: string
  front_method: string
  contrasts: number
  method: string
  pAUC_5: number
  pAUC_10: number
}
/** What a method calls at an FDR of 5% on the scored pairs of a step. */
export interface MethodCalls { method: string; TP: number; FN: number; FP: number; TN: number }
/**
 * A step of the chain of Pareto-front pair sets: the pairs the larger set adds to the smaller one (from_method null:
 * the first step, from the empty set to the smallest front set).
 */
export interface AddedPairsStep {
  dataset: string
  from_method: string | null
  from_contrasts: number
  to_method: string
  to_contrasts: number
  /** the pairs added, by their protein: scored as changed (positive) or unchanged (negative), or not scored */
  positive: number
  negative: number
  not_scored: number
  /** pairs of the smaller set the larger one does not compute */
  dropped: number
  /** per method that computes every pair of the larger set */
  calls: MethodCalls[]
}
export interface CoverageRow { model_name: string; all_contrasts: boolean }
export interface RankRow { group: string; rank: number; method: string; mean_pAUC_10: number }
export interface ParetoRow {
  dataset: string
  score: string
  method: string
  pAUC_5: number
  contrasts: number
  on_front: boolean
}
export interface HistoryHit {
  prolfqua_version: string
  date: string
  dataset: string
  method: string
  external: boolean
  cutoff: number
  TP: number
  FP: number
  FDP: number
  release: number
}
export interface HistoryTiming {
  prolfqua_version: string
  date: string
  dataset: string
  step: string
  platform: string
  seconds: number
}
export interface ChangeRow { version: string; anchor: string; change: string; methods: string }
/** A missing cell of the first missingness simulation: the protein's rank by mean abundance (1 = lowest). */
export interface MissingCell { scenario: string; sample: string; rank: number }
/** Calibration counts of one scenario, seed, method and stratum of protein x contrast, and the prolfqua version. */
export interface CalibrationRow {
  scenario: string
  description: string
  seed: number
  method: string
  stratum: string
  n: number
  n_tested: number
  n_null: number
  null_p05: number
  null_p01: number
  n_ci: number
  ci_covered: number
  calls: number
  false_calls: number
  prolfqua: string
}
export interface Run { prolfquabenchmark: string; written: string; tables: string[] }

/** The tables of the run that do not depend on the switches. */
export interface Tables {
  run: Run
  methods: MethodRow[]
  methodStyles: MethodStyle[]
  datasets: DatasetRow[]
  preprocessing: PreprocessingRow[]
  historyHits: HistoryHit[]
  historyTimings: HistoryTiming[]
  changes: ChangeRow[]
}

/** What the pages show: the tables and the scores of the datasets scored so far, under `switches`. */
export interface Benchmark extends Omit<Tables, 'datasets'> {
  switches: Switches
  datasets: DatasetView[]
  scores: ScoreRow[]
  curves: CurveRow[]
  samePairs: SamePairsRow[]
  addedPairs: AddedPairsStep[]
  coverage: CoverageRow[]
  summaryRank: RankRow[]
  pareto: ParetoRow[]
}

/** Parquet INT64 columns arrive as bigint; the tables hold counts, which fit a number. */
export function plainNumbers (row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])
  )
}

async function fetchOk (url: URL): Promise<Response> {
  const response = await fetch(url, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`${url.href}: HTTP ${response.status}`)
  return response
}

/** Where the files of a run are: `url` gives a file's URL; `record`, the Zenodo version they come from, if any. */
export interface Source {
  url: (file: string) => URL
  record?: { doi: string; link: string; version: string }
}

/** The files in `base`: results/viewer/data, as the dev server serves it. */
export function localSource (base: URL): Source {
  return { url: file => new URL(file, base) }
}

interface ZenodoRecord {
  doi: string
  metadata: { version: string }
  links: { self_html: string }
  files: { key: string; links: { self: string } }[]
}

/** The files of the latest published version of the Zenodo record with concept record id `concept`. */
export async function zenodoSource (concept: string): Promise<Source> {
  const latest = new URL(`https://zenodo.org/api/records/${concept}/versions/latest`)
  const record = await (await fetchOk(latest)).json() as ZenodoRecord
  const files = new Map(record.files.map(file => [file.key, file.links.self]))
  return {
    url: file => {
      const link = files.get(file)
      if (link === undefined) throw new Error(`${record.links.self_html} has no file ${file}`)
      return new URL(link)
    },
    record: { doi: record.doi, link: record.links.self_html, version: record.metadata.version }
  }
}

async function table<T> (source: Source, name: string): Promise<T[]> {
  const response = await fetchOk(source.url(`${name}.parquet`))
  const rows = await parquetReadObjects({ file: await response.arrayBuffer(), compressors })
  return rows.map(row => plainNumbers(row) as T)
}

/** The tables of the run that do not depend on the switches. */
export async function loadTables (source: Source): Promise<Tables> {
  const run = await (await fetchOk(source.url('run.json'))).json() as Run
  const [methods, methodStyles, datasets, preprocessing, historyHits, historyTimings, changes] = await Promise.all([
    table<MethodRow>(source, 'methods'),
    table<MethodStyle>(source, 'method_styles'),
    table<DatasetRow>(source, 'datasets'),
    table<PreprocessingRow>(source, 'preprocessing'),
    table<HistoryHit>(source, 'history_hits'),
    table<HistoryTiming>(source, 'history_timings'),
    table<ChangeRow>(source, 'prolfqua_changes')
  ])
  return { run, methods, methodStyles, datasets, preprocessing, historyHits, historyTimings, changes }
}

/** A dataset's proteins and observed pairs (small tables). */
export async function loadProteins (
  source: Source,
  dataset: string
): Promise<{ proteins: ProteinRow[]; observed: ObservedRow[] }> {
  const [proteins, observed] = await Promise.all([
    table<ProteinRow>(source, `proteins_${dataset}`),
    table<ObservedRow>(source, `observed_${dataset}`)
  ])
  return { proteins, observed }
}

/** The contrasts of every method fitted to a dataset (0.5 to 8 MB). */
export async function loadContrasts (source: Source, dataset: string): Promise<ContrastRow[]> {
  return await table<ContrastRow>(source, `contrasts_${dataset}`)
}

/** The tables of the simulations (the missingness p-values: about 6 MB). */
export async function loadSimulations (source: Source): Promise<{
  pValues: SimulatedPValue[]
  jobs: SimulationJob[]
  cells: MissingCell[]
  calibration: CalibrationRow[]
}> {
  const [pValues, jobs, cells, calibration] = await Promise.all([
    table<SimulatedPValue>(source, 'missingness_p_values'),
    table<SimulationJob>(source, 'missingness_jobs'),
    table<MissingCell>(source, 'missingness_cells'),
    table<CalibrationRow>(source, 'calibration')
  ])
  return { pValues, jobs, cells, calibration }
}
