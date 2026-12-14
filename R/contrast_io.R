#' @importFrom dplyr mutate filter case_when
#' @importFrom rlang sym .data
#' @importFrom utils read.delim write.table
NULL

# Column mapping: prolfqua-native → standardized snake_case; prolfqua < 1.11.0 named the estimate `diff`
.col_map_to_standard <- c(
  "estimate" = "log_fc",
  "diff" = "log_fc",
  "statistic" = "t_statistic",
  "p.value" = "p_value",
  "FDR" = "p_value_adjusted",
  "avgInt" = "avg_intensity",
  "protein_Id" = "protein_id"
)

.col_map_from_standard <- stats::setNames(
  names(.col_map_to_standard),
  .col_map_to_standard
)

.required_standard_cols <- c(
  "protein_id",
  "contrast",
  "log_fc",
  "t_statistic",
  "p_value",
  "p_value_adjusted"
)

.required_metadata_fields <- c(
  "dataset",
  "method",
  "method_description",
  "input_file",
  "software_version",
  "date",
  "ground_truth"
)


#' Write contrast results to a standardized file format
#'
#' Writes a contrasts.parquet file and a metadata.yaml sidecar file to the
#' specified directory. Accepts prolfqua-native column names and renames
#' them to the standardized snake_case format.
#'
#' @param data data.frame with contrast results (one row per protein x contrast)
#' @param path directory to write to (created if it does not exist)
#' @param metadata list with required fields: \code{dataset}, \code{method},
#'   \code{method_description}, \code{input_file}, \code{software_version},
#'   \code{date}, and \code{ground_truth}
#' @param col_map named character vector mapping input column names to standard
#'   names. Defaults to the prolfqua-native mapping. Names are input columns,
#'   values are output columns.
#' @return Invisibly returns a list with elements \code{data} (the
#'   column-renamed data.frame) and \code{metadata} (the input metadata list).
#' @export
#' @family benchmarking
#' @examples
#' \dontrun{
#' metadata <- list(
#'   dataset = "ionstar_maxquant",
#'   method = "prolfqua_lm_mod",
#'   method_description = "Linear model with variance moderation",
#'   input_file = "MAXQuant_IonStar2018_PXD003881.zip/evidence.txt",
#'   input_level = "peptide",
#'   aggregation = "median_polish",
#'   normalization = "robscale",
#'   software_version = paste0("prolfqua ", packageVersion("prolfqua")),
#'   date = Sys.Date(),
#'   contrasts = c("dilution_(4.5/3)_1.5", "dilution_(6/4.5)_1.3(3)"),
#'   ground_truth = list(
#'     id_column = "protein_id",
#'     positive = list(label = "ECOLI", pattern = "ECOLI"),
#'     negative = list(label = "HUMAN", pattern = "HUMAN")
#'   )
#' )
#' write_contrast_results(contrast_data, "/tmp/ionstar_lm", metadata)
#' }
write_contrast_results <- function(
  data,
  path,
  metadata,
  col_map = .col_map_to_standard
) {
  # Validate required metadata fields
  missing_meta <- setdiff(.required_metadata_fields, names(metadata))
  if (length(missing_meta) > 0) {
    stop(
      "Missing required metadata fields: ",
      paste(missing_meta, collapse = ", ")
    )
  }

  if (!dir.exists(path)) {
    dir.create(path, recursive = TRUE)
  }

  # Rename columns that exist in the mapping
  data_out <- data
  present <- intersect(names(col_map), colnames(data_out))
  for (old_name in present) {
    colnames(data_out)[colnames(data_out) == old_name] <- col_map[[old_name]]
  }

  # Validate required columns
  missing_cols <- setdiff(.required_standard_cols, colnames(data_out))
  if (length(missing_cols) > 0) {
    stop(
      "Missing required columns after mapping: ",
      paste(missing_cols, collapse = ", "),
      "\nPresent columns: ",
      paste(colnames(data_out), collapse = ", ")
    )
  }

  arrow::write_parquet(data_out, file.path(path, "contrasts.parquet"))

  # Write metadata YAML

  yaml_path <- file.path(path, "metadata.yaml")
  yaml::write_yaml(metadata, file = yaml_path)

  message("Wrote contrast results to: ", path)
  invisible(list(data = data_out, metadata = metadata))
}


#' Annotate ground truth species and TP columns
#'
#' Positives expected to decrease are named by \code{positive$down}; their
#' \code{log_fc} and \code{t_statistic} are negated, so that the benchmark
#' scores, which rank by these signed statistics (and \code{scaled.p_value},
#' which takes the sign of \code{log_fc}), rank them like the positives that
#' increase.
#'
#' @param data data.frame with contrast results
#' @param ground_truth list with \code{id_column}, \code{positive} (list with
#'   \code{label}, \code{pattern} and optionally \code{down}, a pattern of the
#'   positives expected to decrease), \code{negative} (list with
#'   \code{label} and \code{pattern}) and optionally \code{min_peptides}: rows
#'   whose \code{nr_peptides} is smaller are removed
#' @return data.frame with added \code{species} and \code{TP} columns, filtered
#'   to remove rows matching neither positive nor negative pattern and, with
#'   \code{min_peptides}, the proteins with fewer peptides
#' @keywords internal
annotate_ground_truth <- function(data, ground_truth) {
  if (is.null(ground_truth)) {
    return(data)
  }
  id_col <- ground_truth$id_column
  if (!id_col %in% colnames(data)) {
    stop("ground_truth$id_column '", id_col, "' not found in data")
  }
  if (!is.null(ground_truth$min_peptides)) {
    if (!"nr_peptides" %in% colnames(data)) {
      stop("ground_truth$min_peptides needs the column nr_peptides")
    }
    data <- dplyr::filter(data, .data$nr_peptides >= ground_truth$min_peptides)
  }
  data |>
    dplyr::mutate(
      species = dplyr::case_when(
        grepl(
          ground_truth$positive$pattern,
          !!rlang::sym(id_col)
        ) ~ ground_truth$positive$label,
        grepl(
          ground_truth$negative$pattern,
          !!rlang::sym(id_col)
        ) ~ ground_truth$negative$label,
        TRUE ~ "OTHER"
      )
    ) |>
    dplyr::filter(.data$species != "OTHER") |>
    dplyr::mutate(TP = (.data$species == ground_truth$positive$label)) |>
    .flip_decreasing(ground_truth$positive$down, id_col)
}

# Negates log_fc and t_statistic of the positives matching `down` (no change when `down` is NULL)
.flip_decreasing <- function(data, down, id_col) {
  if (is.null(down)) {
    return(data)
  }
  direction <- ifelse(data$TP & grepl(down, data[[id_col]]), -1, 1)
  data$log_fc <- direction * data$log_fc
  data$t_statistic <- direction * data$t_statistic
  data
}


#' Read contrast results from standardized file format
#'
#' Reads contrasts.parquet and metadata.yaml from the specified directory.
#' Applies ground truth annotation (species and TP columns) based on the
#' ground_truth specification in metadata.yaml.
#'
#' @param path directory containing contrasts.parquet and metadata.yaml
#' @return list with elements:
#'   \describe{
#'     \item{data}{data.frame with contrast results including species and TP columns}
#'     \item{metadata}{list parsed from metadata.yaml}
#'   }
#' @export
#' @family benchmarking
#' @examples
#' \dontrun{
#' res <- read_contrast_results("/tmp/ionstar_lm")
#' head(res$data)
#' res$metadata$method
#' }
read_contrast_results <- function(path) {
  parquet_path <- file.path(path, "contrasts.parquet")
  yaml_path <- file.path(path, "metadata.yaml")

  if (!file.exists(parquet_path)) {
    stop("contrasts.parquet not found in: ", path)
  }
  if (!file.exists(yaml_path)) {
    stop("metadata.yaml not found in: ", path)
  }

  data <- as.data.frame(arrow::read_parquet(parquet_path))
  meta <- yaml::read_yaml(yaml_path)

  # Validate required columns
  missing_cols <- setdiff(.required_standard_cols, colnames(data))
  if (length(missing_cols) > 0) {
    stop(
      "contrasts.parquet missing required columns: ",
      paste(missing_cols, collapse = ", ")
    )
  }

  data <- annotate_ground_truth(data, meta$ground_truth)

  list(data = data, metadata = meta)
}
