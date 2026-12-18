// Appends the scores of every dataset and method (scored by src/scoring at the config's switches, from the viewer's
// tables) and the step timings of one prolfqua version to the score history, dated <date> (`today` or YYYY-MM-DD).
// Refuses a prolfqua version already recorded unless <replace> is true (make score-history REPLACE=1).
//   tsx scripts/score-history.ts <data_dir> <history.tsv> <timing_rows.tsv> <replace> <version> <date>
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MethodRow, ScoreRow } from '../src/data.js'
import { prepareDataset } from '../src/scoring/dataset.js'
import type { ContrastRow, ObservedRow } from '../src/scoring/dataset.js'
import { defaultSwitches } from '../src/scoring/ground-truth.js'
import type { DatasetTruth, ProteinRow } from '../src/scoring/ground-truth.js'
import { appendHistory, formatHistory, historyRows, parseHistory } from '../src/scoring/history.js'
import type { HistoryRow } from '../src/scoring/history.js'
import { scoreDataset } from '../src/scoring/summary.js'
import { readTable } from './node-tables.js'

const args = process.argv.slice(2)
if (args.length !== 6) {
  throw new Error('expected arguments: data_dir history.tsv timing_rows.tsv replace version date')
}
const [dataDir, historyFile, timingFile, replace, version, dateArgument] = args
const date = dateArgument === 'today' ? new Date().toLocaleDateString('sv-SE') : dateArgument

const datasets = await readTable<DatasetTruth>(join(dataDir, 'datasets.parquet'))
const methods = await readTable<MethodRow>(join(dataDir, 'methods.parquet'))
const scores: ScoreRow[] = []
for (const truth of datasets) {
  const table = <T>(prefix: string) => readTable<T>(join(dataDir, `${prefix}_${truth.dataset}.parquet`))
  const data = prepareDataset(
    truth, await table<ContrastRow>('contrasts'), await table<ProteinRow>('proteins'), await table<ObservedRow>('observed')
  )
  scores.push(...scoreDataset(data, methods, defaultSwitches(truth)).scores)
}
const timings = parseHistory(await readFile(timingFile, 'utf8')) as unknown as Parameters<typeof historyRows>[1]
const rows = historyRows(scores, timings, version, date)
const history: HistoryRow[] = parseHistory(await readFile(historyFile, 'utf8'))
const updated = appendHistory(history, rows, replace.toLowerCase() === 'true')
await writeFile(historyFile, formatHistory(updated))
console.log(`prolfqua ${version}: ${rows.length} rows; ${new Set(updated.map(row => row.prolfqua_version)).size} versions in ${historyFile}`)
