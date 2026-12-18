import { loadContrasts, loadProteins, loadSimulations } from './data.js'
import type { Benchmark, CalibrationRow, DatasetView, MissingCell, Source, Tables } from './data.js'
import { prepareDataset } from './scoring/dataset.js'
import type { DatasetData, ObservedRow } from './scoring/dataset.js'
import { labelProteins } from './scoring/ground-truth.js'
import type { Label, ProteinRow, Switches } from './scoring/ground-truth.js'
import { coverage, observedPairs, scoreDataset, summaryRank } from './scoring/summary.js'
import type { DatasetScores } from './scoring/summary.js'
import { simulationScores } from './scoring/simulation.js'
import type { SimulationScore } from './scoring/simulation.js'

/** The simulations as the viewer shows them: the scored missingness jobs, its missing cells, the calibration counts. */
export interface Simulations { scores: SimulationScore[]; cells: MissingCell[]; calibration: CalibrationRow[] }

// The datasets the viewer has read and scored: each dataset's tables are read when first needed, its contrasts
// prepared once, its scores computed once per setting of the switches.

interface ProteinTables { proteins: ProteinRow[]; observed: ObservedRow[]; labels: Map<string, Label> }

const settingKey = (switches: Switches) => `${switches.peptides}|${switches.contaminants}`

export class BenchmarkStore {
  private readonly proteins = new Map<string, Promise<ProteinTables>>()
  private readonly prepared = new Map<string, Promise<DatasetData>>()
  private readonly scored = new Map<string, DatasetScores>()
  private readonly observed = new Map<string, number>()

  private simulationTables?: Promise<Simulations>

  constructor (private readonly source: Source, readonly tables: Tables) {}

  /** The simulation tables, read and scored once. */
  simulations (): Promise<Simulations> {
    this.simulationTables ??= loadSimulations(this.source).then(({ pValues, jobs, cells, calibration }) =>
      ({ scores: simulationScores(pValues, jobs), cells, calibration }))
    return this.simulationTables
  }

  private truth (dataset: string) {
    const truth = this.tables.datasets.find(row => row.dataset === dataset)
    if (!truth) throw new Error(`no dataset ${dataset}`)
    return truth
  }

  private proteinTables (dataset: string): Promise<ProteinTables> {
    let tables = this.proteins.get(dataset)
    if (!tables) {
      tables = loadProteins(this.source, dataset)
        .then(read => ({ ...read, labels: labelProteins(read.proteins, this.truth(dataset)) }))
      this.proteins.set(dataset, tables)
    }
    return tables
  }

  private dataset (dataset: string): Promise<DatasetData> {
    let data = this.prepared.get(dataset)
    if (!data) {
      data = Promise.all([loadContrasts(this.source, dataset), this.proteinTables(dataset)])
        .then(([contrasts, { proteins, observed }]) => prepareDataset(this.truth(dataset), contrasts, proteins, observed))
      this.prepared.set(dataset, data)
    }
    return data
  }

  /**
   * Read the protein tables of every dataset (for the observed pairs), then read and score `datasets` under
   * `switches`; `progress` after each dataset.
   */
  async load (datasets: string[], switches: Switches, progress: (done: number) => void): Promise<void> {
    const setting = settingKey(switches)
    await Promise.all(this.tables.datasets.map(async row => {
      const { labels, observed } = await this.proteinTables(row.dataset)
      this.observed.set(`${row.dataset}|${setting}`, observedPairs(labels, observed, switches))
    }))
    for (const [i, dataset] of datasets.entries()) {
      const key = `${dataset}|${setting}`
      if (!this.scored.has(key)) {
        const data = await this.dataset(dataset)
        // let the status line show the progress before the synchronous scoring
        await new Promise(resolve => setTimeout(resolve))
        this.scored.set(key, scoreDataset(data, this.tables.methods, switches))
      }
      progress(i + 1)
    }
  }

  /** The benchmark of `datasets` under `switches` once load() has read and scored them, else undefined. */
  benchmark (datasets: string[], switches: Switches): Benchmark | undefined {
    const setting = settingKey(switches)
    if (!this.tables.datasets.every(row => this.observed.has(`${row.dataset}|${setting}`))) return undefined
    const scored = datasets.map(dataset => this.scored.get(`${dataset}|${setting}`))
    if (scored.some(entry => entry === undefined)) return undefined
    return this.assemble(scored as DatasetScores[], switches)
  }

  private assemble (scored: DatasetScores[], switches: Switches): Benchmark {
    const datasets: DatasetView[] = this.tables.datasets.map(row => ({
      ...row,
      min_peptides: switches.peptides,
      contaminants: switches.contaminants,
      n_observed: this.observed.get(`${row.dataset}|${settingKey(switches)}`)!
    }))
    const groups = coverage(scored)
    return {
      ...this.tables,
      switches,
      datasets,
      scores: scored.flatMap(entry => entry.scores),
      curves: scored.flatMap(entry => entry.curves),
      samePairs: scored.flatMap(entry => entry.samePairs),
      addedPairs: scored.flatMap(entry => entry.addedPairs),
      pareto: scored.flatMap(entry => entry.pareto),
      coverage: groups,
      summaryRank: summaryRank(scored, groups)
    }
  }
}
