import { parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'

// The tables the pipeline writes for the viewer (workflow/scripts/viewer_tables.py), one Parquet file each.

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
export interface CurveRow { dataset: string; method: string; curve: string; score: string; x: number; y: number }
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
export interface DatasetRow {
  dataset: string
  input_file: string
  description: string
  positive: string
  negative: string
  /** proteins with fewer peptides are fitted but not scored */
  min_peptides: number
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
export interface AddedPairsRow {
  dataset: string
  from_method: string
  from_contrasts: number
  to_method: string
  to_contrasts: number
  added: number
  dropped: number
  method: string
  TP: number
  FN: number
  FP: number
  TN: number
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
export interface Run { prolfquabenchmark: string; written: string; tables: string[] }

export interface Benchmark {
  run: Run
  scores: ScoreRow[]
  curves: CurveRow[]
  methods: MethodRow[]
  methodStyles: MethodStyle[]
  datasets: DatasetRow[]
  preprocessing: PreprocessingRow[]
  samePairs: SamePairsRow[]
  addedPairs: AddedPairsRow[]
  coverage: CoverageRow[]
  summaryRank: RankRow[]
  pareto: ParetoRow[]
  historyHits: HistoryHit[]
  historyTimings: HistoryTiming[]
  changes: ChangeRow[]
}

/** Parquet INT64 columns arrive as bigint; the tables hold counts, which fit a number. */
export function plainNumbers (row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])
  )
}

async function fetchOk (url: URL): Promise<Response> {
  const response = await fetch(url, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`)
  return response
}

async function table<T> (base: URL, name: string): Promise<T[]> {
  const response = await fetchOk(new URL(`${name}.parquet`, base))
  const rows = await parquetReadObjects({ file: await response.arrayBuffer(), compressors })
  return rows.map(row => plainNumbers(row) as T)
}

/** Every table of the run in `base` (the folder of run.json). */
export async function loadBenchmark (base: URL): Promise<Benchmark> {
  const run = await (await fetchOk(new URL('run.json', base))).json() as Run
  const [
    scores, curves, methods, methodStyles, datasets, preprocessing, samePairs, addedPairs, coverage, summaryRank,
    pareto, historyHits, historyTimings, changes
  ] = await Promise.all([
    table<ScoreRow>(base, 'scores'),
    table<CurveRow>(base, 'curves'),
    table<MethodRow>(base, 'methods'),
    table<MethodStyle>(base, 'method_styles'),
    table<DatasetRow>(base, 'datasets'),
    table<PreprocessingRow>(base, 'preprocessing'),
    table<SamePairsRow>(base, 'same_pairs'),
    table<AddedPairsRow>(base, 'added_pairs'),
    table<CoverageRow>(base, 'coverage'),
    table<RankRow>(base, 'summary_rank'),
    table<ParetoRow>(base, 'pareto'),
    table<HistoryHit>(base, 'history_hits'),
    table<HistoryTiming>(base, 'history_timings'),
    table<ChangeRow>(base, 'prolfqua_changes')
  ])
  return {
    run,
    scores,
    curves,
    methods,
    methodStyles,
    datasets,
    preprocessing,
    samePairs,
    addedPairs,
    coverage,
    summaryRank,
    pareto,
    historyHits,
    historyTimings,
    changes
  }
}
