# Exports the current benchmark for the display vignettes (vignettes/Benchmark_results.Rmd): scores, curves, the
# scores on the pairs of the Pareto-front methods (results/same_pairs/<dataset>.tsv) and the calls on the pairs each
# larger front set adds (results/added_pairs/<dataset>.tsv), a methods table (tool version,
# level, input, fit time), a datasets table (with the labels of the changed and unchanged proteins and n_observed, the
# protein and contrast pairs with an observed value in at least one compared group among the scored proteins, from
# results/prepared/<dataset>)
# and their preprocessing steps, as TSV files in <out_dir>. The score
# files (results/scores/<dataset>/<method>.tsv) name the jobs; the Snakefile passes them.
#   Rscript workflow/scripts/export.R <config> <out_dir> <score files...>
source("workflow/scripts/common.R")
args <- script_args(c("config", "out_dir"), rest = "score_files")
config <- yaml::read_yaml(args$config)

jobs <- data.frame(
  dataset = basename(dirname(args$score_files)),
  method = sub("\\.tsv$", "", basename(args$score_files))
)
job_file <- function(dir, extension) file.path("results", dir, jobs$dataset, paste0(jobs$method, extension))
read_tables <- function(paths, colClasses = NA) {
  dplyr::bind_rows(lapply(paths, utils::read.delim, stringsAsFactors = FALSE, colClasses = colClasses))
}
write_tsv <- function(data, name) {
  utils::write.table(data, file.path(args$out_dir, name), sep = "\t", row.names = FALSE, quote = FALSE)
}

write_tsv(read_tables(job_file("scores", ".tsv"), c(tool_version = "character")), "benchmark_scores.tsv")
write_tsv(read_tables(job_file("curves", ".tsv")), "benchmark_curves.tsv")
write_tsv(
  read_tables(file.path("results/same_pairs", paste0(sort(unique(jobs$dataset)), ".tsv"))),
  "benchmark_same_pairs.tsv"
)
# a dataset with one front method has no steps, a file with the header only, whose columns read.delim types logical
write_tsv(
  read_tables(
    file.path("results/added_pairs", paste0(sort(unique(jobs$dataset)), ".tsv")),
    c(dataset = "character", from_method = "character", to_method = "character", method = "character")
  ),
  "benchmark_added_pairs.tsv"
)

methods <- dplyr::bind_rows(lapply(seq_len(nrow(jobs)), function(i) {
  metadata <- yaml::read_yaml(file.path("results/contrasts", jobs$dataset[i], jobs$method[i], "metadata.yaml"))
  fit <- utils::read.delim(file.path("results/benchmarks", jobs$dataset[i], paste0(jobs$method[i], ".tsv")))
  data.frame(
    dataset = jobs$dataset[i],
    method = jobs$method[i],
    tool = config$methods[[jobs$method[i]]]$tool,
    tool_version = metadata$software_version,
    level = metadata$level,
    input = metadata$input,
    description = metadata$method_description,
    fit_seconds = round(fit$s, 1),
    fit_max_rss_mb = round(fit$max_rss)
  )
}))
write_tsv(methods, "benchmark_methods.tsv")
# colour, shape and line type of every method, as the vignettes draw it (prolfquabenchmark::method_styles())
write_tsv(prolfquabenchmark::method_styles(unique(methods$method)), "benchmark_method_styles.tsv")

# Protein and contrast pairs with an observed value in at least one compared group, among the proteins the scores keep
# (organism matching the positive or negative pattern of the ground truth, at least min_peptides peptides): the pairs a
# method can estimate from the data, without a prior; `lfq`: the prepared proteins, `annotation`: their organism and
# number of peptides, `contrasts`: differences of factor levels, e.g. "dilution.e - dilution.d"
observed_pairs <- function(lfq, annotation, contrasts, ground_truth) {
  lfq_config <- lfq$get_config()
  data <- lfq$data_long()
  protein <- data[[lfq_config$hierarchy_keys()[1]]]
  organism <- annotation$organism[match(protein, annotation$protein_id)]
  nr_peptides <- annotation$nr_peptides[match(protein, annotation$protein_id)]
  scored <- (grepl(ground_truth$positive$pattern, organism) | grepl(ground_truth$negative$pattern, organism)) &
    nr_peptides >= (ground_truth$min_peptides %||% 0)
  observed <- scored & !is.na(data[[lfq_config$get_response()]])
  levels <- lapply(names(lfq_config$factors), function(factor) paste0(factor, data[[factor]]))
  sum(vapply(
    contrasts,
    function(contrast) {
      in_contrast <- Reduce(`|`, lapply(levels, function(level) level %in% all.vars(str2lang(contrast))))
      length(unique(protein[observed & in_contrast]))
    },
    numeric(1)
  ))
}

write_tsv(
  data.frame(
    dataset = names(config$datasets),
    input_file = vapply(config$datasets, function(d) d$input_file, ""),
    description = vapply(config$datasets, function(d) d$description, ""),
    positive = vapply(config$datasets, function(d) d$ground_truth$positive$label, ""),
    negative = vapply(config$datasets, function(d) d$ground_truth$negative$label, ""),
    # proteins with fewer peptides are fitted but not scored
    min_peptides = vapply(config$datasets, function(d) d$ground_truth$min_peptides %||% 0, numeric(1)),
    n_observed = vapply(
      names(config$datasets),
      function(name) {
        d <- config$datasets[[name]]
        prepared <- file.path("results/prepared", name)
        annotation <- arrow::read_parquet(file.path(prepared, "proteins_annotation.parquet"))
        lfq <- read_prepared(prepared, "proteins")
        observed_pairs(lfq, annotation, unlist(config$contrasts[[d$contrasts]]), d$ground_truth)
      },
      numeric(1)
    )
  ),
  "benchmark_datasets.tsv"
)

steps <- lapply(config$datasets, function(d) unlist(d$preprocessing))
write_tsv(
  data.frame(dataset = rep(names(steps), lengths(steps)), step = unlist(steps, use.names = FALSE)),
  "benchmark_preprocessing.tsv"
)
