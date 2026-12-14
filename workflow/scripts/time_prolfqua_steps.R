#!/usr/bin/env Rscript
# Times the core prolfqua steps on the IonStar MaxQuant peptides (read_dataset(), as prepared for the benchmark) with
# the installed prolfqua, for the score history (vignette `Score_history`). Median elapsed seconds over 3 repetitions of
#   transform     the dataset's normalization (config `normalization`)
#   aggregate     median polish from peptides to proteins
#   fit_lm        build_model(), one lm per protein
#   facade_<m>    build_contrast_analysis() for lm, limma, lm_impute and rlm
#   Rscript workflow/scripts/time_prolfqua_steps.R <config> <out_dir>
# The rows go to <out_dir>/history_rows.tsv.
source("workflow/scripts/common.R")
args <- script_args(c("config", "out_dir"))
config <- yaml::read_yaml(args$config)
dataset <- "IonStar_MaxQuant"
spec <- config$datasets[[dataset]]
contrasts <- unlist(config$contrasts[[spec$contrasts]])
lfq <- suppressMessages(read_dataset(config, dataset))

time_step <- function(f) {
  elapsed <- numeric(3)
  for (i in seq_along(elapsed)) {
    start <- proc.time()[["elapsed"]]
    value <- suppressMessages(suppressWarnings(f()))
    elapsed[i] <- proc.time()[["elapsed"]] - start
  }
  list(value = value, elapsed = stats::median(elapsed))
}

timings <- list()
step <- time_step(function() prolfqua::transform_lfqdata(lfq, spec$normalization))
timings$transform <- step$elapsed
normalized <- step$value

step <- time_step(function() {
  aggregator <- normalized$get_aggregator("medpolish")
  aggregator$aggregate()
  aggregator$lfq_agg
})
timings$aggregate <- step$elapsed
protein <- step$value

timings$fit_lm <- time_step(function() prolfqua::build_model(protein, spec$formula, method = "lm"))$elapsed
for (method in c("lm", "limma", "lm_impute", "rlm")) {
  timings[[paste0("facade_", method)]] <- time_step(function() {
    prolfqua::build_contrast_analysis(protein, spec$formula, contrasts, method = method)$get_contrasts()
  })$elapsed
}

rows <- data.frame(
  dataset = dataset,
  method = names(timings),
  tool_version = paste0("R ", getRversion(), " ", R.version$platform),
  contrast = "all",
  score = "elapsed",
  metric = "elapsed_s",
  value = unlist(timings, use.names = FALSE)
)
dir.create(args$out_dir, showWarnings = FALSE, recursive = TRUE)
utils::write.table(rows, file.path(args$out_dir, "history_rows.tsv"), sep = "\t", row.names = FALSE, quote = FALSE)
print(rows[, c("method", "value")], row.names = FALSE)
