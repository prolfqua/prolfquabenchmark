# Helpers shared by the pipeline scripts; each script sources this file. Scripts run from the package root.

# Positional command-line arguments, named; with `rest`, the remaining arguments (at least one) as one element
script_args <- function(names, rest = NULL) {
  args <- commandArgs(trailingOnly = TRUE)
  n <- length(names)
  complete <- if (is.null(rest)) length(args) == n else length(args) > n
  if (!complete) {
    expected <- paste(c(names, if (!is.null(rest)) paste0(rest, "...")), collapse = " ")
    stop("expected arguments: ", expected, "; got ", length(args))
  }
  named <- stats::setNames(as.list(args[seq_len(n)]), names)
  if (is.null(rest)) named else c(named, stats::setNames(list(args[-seq_len(n)]), rest))
}

# The config entries of one dataset and one method, and the dataset's contrasts as a named character vector
read_spec <- function(config_file, dataset, method) {
  config <- yaml::read_yaml(config_file)
  dataset_spec <- config$datasets[[dataset]]
  list(
    dataset = dataset_spec,
    method = config$methods[[method]],
    contrasts = unlist(config$contrasts[[dataset_spec$contrasts]])
  )
}

# Writes the contrasts of one dataset and method as a result directory (contrasts.tsv, metadata.yaml), the format
# prolfquabenchmark::read_contrast_results() reads; `data` has prolfqua's column names (estimate, before prolfqua 1.11.0
# diff; statistic, p.value, FDR, avgInt, protein_Id) or the standard ones. Does not load prolfquabenchmark, which needs today's prolfqua: the fits of
# a release (make score-history-release) run with that release's prolfqua
write_result <- function(data, out_dir, spec, dataset, method, software_version) {
  standard <- c(
    estimate = "log_fc",
    diff = "log_fc",
    statistic = "t_statistic",
    p.value = "p_value",
    FDR = "p_value_adjusted",
    avgInt = "avg_intensity",
    protein_Id = "protein_id"
  )
  renamed <- names(data) %in% names(standard)
  names(data)[renamed] <- standard[names(data)[renamed]]
  dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
  utils::write.table(data, file.path(out_dir, "contrasts.tsv"), sep = "\t", row.names = FALSE, quote = FALSE)
  yaml::write_yaml(
    list(
      dataset = dataset,
      method = method,
      method_description = spec$method$description,
      input_file = spec$dataset$input_file,
      input = paste(spec$method$input, collapse = " + "),
      level = spec$method$level,
      software_version = software_version,
      date = format(Sys.Date()),
      ground_truth = spec$dataset$ground_truth
    ),
    file.path(out_dir, "metadata.yaml")
  )
}

# MaxQuant peptides.txt configuration shared by the MaxQuant datasets
create_mq_peptide_config <- function() {
  config <- prolfqua::AnalysisConfiguration$new()
  config$file_name <- "raw.file"
  config$hierarchy[["protein_Id"]] <- "leading.razor.protein"
  config$hierarchy[["peptide_Id"]] <- "sequence"
  config$hierarchy_depth <- 1
  config$ident_q_value <- "pep"
  config$set_response("peptide.intensity")
  config$min_peptides_protein <- 2
  config
}

# prolfqua 1.10.0 replaced get_Transformer() with transform_lfqdata(); earlier releases run for the score history
has_transform_lfqdata <- exists("transform_lfqdata", envir = asNamespace("prolfqua"))

# prolfqua 1.11.0 renamed the LFQData getters to lowercase; earlier releases run for the score history
has_lowercase_getters <- "get_aggregator" %in% names(prolfqua::LFQData$public_methods)
aggregator_of <- function(lfq) if (has_lowercase_getters) lfq$get_aggregator() else lfq$get_Aggregator()
stats_of <- function(lfq) if (has_lowercase_getters) lfq$get_stats() else lfq$get_Stats()

# prolfqua 1.12.0 builds LFQData with build_lfqdata() and replaces its data with with_data(), which returns a new
# object; earlier releases run setup_analysis() and change the object in place with set_data()
has_build_lfqdata <- exists("build_lfqdata", envir = asNamespace("prolfqua"))
build_lfqdata_of <- function(data, config) {
  if (has_build_lfqdata) {
    return(prolfqua::build_lfqdata(data, config))
  }
  prolfqua::LFQData$new(prolfqua::setup_analysis(data, config), config)
}
with_data_of <- function(lfq, data) {
  if (has_build_lfqdata) {
    return(lfq$with_data(data))
  }
  lfq$set_data(data)
  lfq
}

# log2, then robust scaling on the human proteins
normalize_on_human <- function(lfq) {
  human <- with_data_of(lfq$get_copy(), dplyr::filter(lfq$data_long(), grepl("HUMAN", .data$protein_Id)))
  if (has_transform_lfqdata) {
    return(prolfqua::transform_lfqdata(lfq, "robscale", reference = human))
  }
  human <- human$get_Transformer()$log2()$lfq
  lfq$get_Transformer()$log2()$robscale_subset(lfqsubset = human)$lfq
}

# Saves the prepared data of a dataset: proteins; peptides unless the input is protein level; the protein table of
# the search software if the dataset has one
save_prepared <- function(out_dir, proteins, peptides = NULL, protein_table = NULL) {
  dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
  saveRDS(proteins, file.path(out_dir, "proteins.rds"))
  if (!is.null(peptides)) {
    saveRDS(peptides, file.path(out_dir, "peptides.rds"))
  }
  if (!is.null(protein_table)) {
    saveRDS(protein_table, file.path(out_dir, "protein_table.rds"))
  }
}

quantdata_file <- function(name) {
  file.path(find.package("prolfquadata"), "quantdata", name)
}
