# The protein tables of one prepared dataset that the viewer scores with: <proteins.parquet> has protein_id, organism
# and nr_peptides (results/prepared/<dataset>/proteins_annotation.parquet) and contaminant
# (prolfqua::is_contaminant() with the prepared configuration's pattern); <observed.parquet> has the protein and
# contrast pairs with an observed value in at least one sample of a compared group, the pairs a method can estimate
# from the data without a prior.
#   Rscript workflow/scripts/protein_tables.R <config> <dataset> <prepared_dir> <proteins.parquet> <observed.parquet>
source("workflow/scripts/common.R")
args <- script_args(c("config", "dataset", "prepared_dir", "proteins", "observed"))
config <- yaml::read_yaml(args$config)
spec <- config$datasets[[args$dataset]]

lfq <- read_prepared(args$prepared_dir, "proteins")
lfq_config <- lfq$get_config()
proteins <- arrow::read_parquet(file.path(args$prepared_dir, "proteins_annotation.parquet"))
proteins$contaminant <- prolfqua::is_contaminant(proteins$protein_id, lfq_config$pattern_contaminants)
arrow::write_parquet(proteins, args$proteins)

# contrasts: differences of factor levels, e.g. "dilution.e - dilution.d"; a sample is in a contrast when one of its
# levels (factor name and value) is a variable of the contrast
data <- lfq$data_long()
data <- data[!is.na(data[[lfq_config$get_response()]]), ]
protein <- data[[lfq_config$hierarchy_keys()[1]]]
levels <- lapply(names(lfq_config$factors), function(factor) paste0(factor, data[[factor]]))
contrasts <- unlist(config$contrasts[[spec$contrasts]])
observed <- dplyr::bind_rows(lapply(names(contrasts), function(name) {
  in_contrast <- Reduce(`|`, lapply(levels, function(level) level %in% all.vars(str2lang(contrasts[[name]]))))
  data.frame(protein_id = unique(protein[in_contrast]), contrast = name)
}))
arrow::write_parquet(observed, args$observed)
message(
  args$dataset,
  ": ",
  nrow(proteins),
  " proteins, ",
  sum(proteins$contaminant),
  " contaminants, ",
  nrow(observed),
  " observed pairs"
)
