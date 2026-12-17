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

# One dataset of the config read from its APB2 result (<inputs_dir>/<dataset>/result.parquet) with
# prolfquapp::LFQData_from_apb() (config `apb`), with the filters of the config as LFQData steps: decoys removed, the
# proteotypic features kept where `apb$proteotypic` names a field and the switch `filter_proteotypic` is on, values
# above the q-value threshold removed where `qvalue` is set, intensities below 4 removed, and with them the features
# without any value; precursors summed to peptides (prolfqua's topN aggregation with every precursor). Each step is in
# the record. The columns `proteotypic` and `organism` stay in the data until the aggregation.
read_dataset <- function(config, dataset) {
  spec <- config$datasets[[dataset]]
  apb <- spec$apb
  lfq <- prolfquapp::LFQData_from_apb(
    file.path(config$inputs_dir, dataset, "result.parquet"),
    level = apb$level,
    hierarchy = unlist(apb$hierarchy),
    response = apb$response,
    factors = unlist(apb$factors),
    ident_q_value = spec$qvalue$column,
    nr_children = apb$nr_children,
    columns = unlist(list(proteotypic = apb$proteotypic, organism = apb$organism))
  )
  lfq <- lfq$remove_decoys()
  if (config$filter_proteotypic && !is.null(apb$proteotypic)) {
    lfq <- lfq$filter_proteotypic("proteotypic")
  }
  if (!is.null(spec$qvalue)) {
    lfq <- lfq$filter_qvalue(spec$qvalue$threshold)
  }
  lfq$remove_small_intensities()
}

# The peptides of a dataset read with read_dataset(): precursors summed to peptides, modelled at protein level
sum_precursors <- function(lfq) {
  if (length(lfq$hierarchy_keys()) < 3) {
    return(lfq)
  }
  aggregator <- lfq$with_config("hierarchy_depth", 2)$get_aggregator("topN", N = Inf, func = "sum")
  aggregator$aggregate()
  aggregator$lfq_agg$with_config("hierarchy_depth", 1)
}

# Writes a prepared LFQData as <dir>/<input>.parquet (the long table) and <dir>/<input>_config.yaml (its
# configuration, prolfqua::r6_extract_values())
write_prepared <- function(lfq, dir, input) {
  arrow::write_parquet(lfq$data_long(), file.path(dir, paste0(input, ".parquet")))
  yaml::write_yaml(prolfqua::r6_extract_values(lfq$get_config()), file.path(dir, paste0(input, "_config.yaml")))
}

# The prepared LFQData written by write_prepared() (prolfqua::list_to_analysis_configuration()); YAML reads an empty
# field as an empty list, which is character() again
read_prepared <- function(dir, input) {
  values <- yaml::read_yaml(file.path(dir, paste0(input, "_config.yaml")))
  empty <- vapply(values, function(value) is.list(value) && length(value) == 0L, logical(1))
  empty[c("hierarchy", "factors")] <- FALSE
  values[empty] <- list(character())
  config <- prolfqua::list_to_analysis_configuration(values)
  prolfqua::LFQData$new(arrow::read_parquet(file.path(dir, paste0(input, ".parquet"))), config)
}

# Writes the contrasts of one dataset and method as a result directory (contrasts.parquet, metadata.yaml), the format
# prolfquabenchmark::read_contrast_results() reads; `data` has prolfqua's column names (estimate, statistic, p.value,
# FDR, avgInt, protein_Id) or the standard ones. The proteins' organism and number of peptides
# (<prepared_dir>/proteins_annotation.parquet) are joined for the ground truth.
write_result <- function(data, out_dir, spec, dataset, method, software_version, prepared_dir) {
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
  annotation <- arrow::read_parquet(file.path(prepared_dir, "proteins_annotation.parquet"))
  data <- dplyr::left_join(tibble::as_tibble(data), annotation, by = "protein_id")
  dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
  arrow::write_parquet(data, file.path(out_dir, "contrasts.parquet"))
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
