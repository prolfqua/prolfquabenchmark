# Prepares one dataset of the config from its APB2 result: read_dataset() (decoys removed; proteotypic and q-value
# filters as configured; precursors summed to peptides), normalized (config `normalization`), peptides median-polished
# to proteins. Writes into <out_dir>: peptides.parquet (datasets with peptides) and proteins.parquet with their
# configurations, record.json (every step of the proteins, prolfqua::write_record()) and proteins_annotation.parquet:
# protein_id, organism (the one species of the protein's observed features, NA when they have none or several) and
# nr_peptides (observed peptides; the child count at protein level), for the ground truth.
#   Rscript workflow/scripts/prepare.R <config> <dataset> <out_dir>
source("workflow/scripts/common.R")
args <- script_args(c("config", "dataset", "out_dir"))
config <- yaml::read_yaml(args$config)
spec <- config$datasets[[args$dataset]]
dir.create(args$out_dir, showWarnings = FALSE, recursive = TRUE)

lfq <- read_dataset(config, args$dataset)
protein <- lfq$hierarchy_keys()[1]
observed <- dplyr::filter(lfq$data_long(), !is.na(.data[[lfq$response()]]))
one_species <- function(organism) {
  organism <- unique(organism[!is.na(organism) & organism != "" & !grepl(";", organism, fixed = TRUE)])
  if (length(organism) == 1L) organism else NA_character_
}
annotation <- if (length(lfq$hierarchy_keys()) > 1) {
  dplyr::summarize(
    observed,
    organism = one_species(.data$organism),
    nr_peptides = dplyr::n_distinct(.data$peptide_Id),
    .by = dplyr::all_of(protein)
  )
} else {
  dplyr::summarize(
    observed,
    organism = one_species(.data$organism),
    nr_peptides = max(.data$nr_children),
    .by = dplyr::all_of(protein)
  )
}
annotation <- dplyr::rename(annotation, protein_id = dplyr::all_of(protein))
arrow::write_parquet(annotation, file.path(args$out_dir, "proteins_annotation.parquet"))

if (length(lfq$hierarchy_keys()) > 1) {
  peptides <- prolfqua::transform_lfqdata(sum_precursors(lfq), spec$normalization)
  aggregator <- peptides$get_aggregator("medpolish")
  aggregator$aggregate()
  proteins <- aggregator$lfq_agg
  write_prepared(peptides, args$out_dir, "peptides")
} else {
  proteins <- prolfqua::transform_lfqdata(lfq, spec$normalization)
}
write_prepared(proteins, args$out_dir, "proteins")
prolfqua::write_record(proteins, file.path(args$out_dir, "record.json"))
message(
  args$dataset,
  ": ",
  nrow(annotation),
  " proteins, ",
  sum(!is.na(annotation$organism)),
  " with one species, ",
  sum(annotation$nr_peptides >= 2),
  " with at least 2 peptides"
)
