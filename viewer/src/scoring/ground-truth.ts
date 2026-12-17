// Which proteins are scored, and as changed or unchanged: the ground truth of a dataset (its organism patterns) and
// the switches of the viewer (peptides a protein needs, contaminants scored or not).

/** The ground truth of a dataset, a row of the datasets table. */
export interface DatasetTruth {
  dataset: string
  positive: string
  positive_pattern: string
  /** pattern of the positives expected to decrease; their fold change and t statistic are negated */
  positive_down: string | null
  negative: string
  negative_pattern: string
  /** the peptides a protein needs to be scored by default */
  min_peptides: number
}

/** A protein of a dataset: its one organism (null without one), observed peptides and contaminant flag. */
export interface ProteinRow {
  protein_id: string
  organism: string | null
  nr_peptides: number | null
  contaminant: boolean
}

/** How the viewer scores: proteins with at least `peptides` peptides; contaminants scored or not. */
export interface Switches {
  peptides: number
  contaminants: boolean
}

export interface Label {
  positive: boolean
  /** a positive expected to decrease */
  down: boolean
  peptides: number | null
  contaminant: boolean
}

/** R's NA: null, undefined or NaN. */
export function missing (value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || Number.isNaN(value)
}

/** The switches of the config: its minimum of peptides, contaminants scored. */
export function defaultSwitches (truth: DatasetTruth): Switches {
  return { peptides: truth.min_peptides, contaminants: true }
}

/**
 * Changed (positive) or unchanged (negative) proteins by their organism: the positive pattern first, then the
 * negative one; proteins of neither, or without an organism, have no label and are never scored.
 */
export function labelProteins (proteins: ProteinRow[], truth: DatasetTruth): Map<string, Label> {
  const positive = new RegExp(truth.positive_pattern)
  const negative = new RegExp(truth.negative_pattern)
  const down = truth.positive_down ? new RegExp(truth.positive_down) : null
  const labels = new Map<string, Label>()
  for (const protein of proteins) {
    const organism = protein.organism
    if (organism === null || organism === undefined) continue
    const isPositive = positive.test(organism)
    if (!isPositive && !negative.test(organism)) continue
    labels.set(protein.protein_id, {
      positive: isPositive,
      down: isPositive && down !== null && down.test(organism),
      peptides: missing(protein.nr_peptides) ? null : protein.nr_peptides,
      contaminant: protein.contaminant
    })
  }
  return labels
}

/** A labelled protein with enough peptides, and not a contaminant unless contaminants are scored. */
export function isScored (label: Label | undefined, switches: Switches): boolean {
  return label !== undefined && label.peptides !== null && label.peptides >= switches.peptides &&
    (switches.contaminants || !label.contaminant)
}
