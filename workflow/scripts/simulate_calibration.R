# Calibration on simulated data with known fold changes: the scenarios of `calibration` in the config, each with its
# methods. Each scenario targets one problem found in the review of prolfqua 1.17.1 (TODO_review_1.17.1.md).
#   Rscript workflow/scripts/simulate_calibration.R <config> <threads> <scores.tsv>
# scores.tsv, one row per scenario, seed, method and stratum of protein x contrast: proteins, proteins with a p-value,
# true nulls, nulls with p < 0.05 and p < 0.01, intervals covering the true fold change, calls at FDR < 0.05 and
# false calls among them. Strata: both groups observed in every sample, partly missing, or one group without
# observations (with the number of observed values in the other group).
source("workflow/scripts/common.R")
args <- script_args(c("config", "threads", "scores"))
config <- yaml::read_yaml(args$config)$calibration

N_PROTEINS <- config$n_proteins
N_PER_GROUP <- 4
DE_SHARE <- 0.2

# Samples of `groups` with N_PER_GROUP each; `subject_` pairs the i-th sample of every group
sample_table <- function(groups) {
  data.frame(
    sample = sprintf("%s_%d", rep(groups, each = N_PER_GROUP), rep(seq_len(N_PER_GROUP), length(groups))),
    group_ = rep(groups, each = N_PER_GROUP),
    subject_ = sprintf("P%d", rep(seq_len(N_PER_GROUP), length(groups)))
  )
}

# Proteins: mean ~ N(22, 1.5) (log2); residual sd from a scaled inverse chi-square (0.2, 8 df), rising up to 3x at low
# intensity if `hetero`; DE_SHARE of the proteins change by +-1 in group "A"
simulate_proteins <- function(groups) {
  mu <- stats::rnorm(N_PROTEINS, 22, 1.5)
  sd_base <- sqrt(0.2^2 * 8 / stats::rchisq(N_PROTEINS, 8))
  n_de <- DE_SHARE * N_PROTEINS
  data.frame(
    protein_Id = sprintf("P%05d", seq_len(N_PROTEINS)),
    mu = mu,
    sd_base = sd_base,
    sd_hetero = sd_base * (1 + 2 * stats::plogis((20.5 - mu) / 0.7)),
    fc = c(sample(c(-1, 1), n_de, replace = TRUE), rep(0, N_PROTEINS - n_de)),
    n_pep = pmin(2 + stats::rgeom(N_PROTEINS, 0.3), 12)
  )
}

# Loss: at random with `mcar`, and at low intensity with plogis((threshold - y) / 0.5), the threshold the `mnar`
# quantile of all values
draw_missing <- function(y, mnar, mcar) {
  p <- rep(mcar, length(y))
  if (mnar > 0) {
    threshold <- stats::quantile(y, mnar)
    p <- mcar + (1 - mcar) * stats::plogis((threshold - y) / 0.5)
  }
  stats::runif(length(y)) < p
}

# Protein-level cells: abundance = mean + fold change + subject effect + residual
protein_cells <- function(sc) {
  proteins <- simulate_proteins(sc$groups)
  cells <- merge(proteins, sample_table(sc$groups), by = NULL)
  subject <- stats::rnorm(N_PROTEINS * N_PER_GROUP, 0, sc$subject_sd %||% 0)
  subject_index <- (match(cells$protein_Id, proteins$protein_Id) - 1) *
    N_PER_GROUP +
    as.integer(sub("P", "", cells$subject_))
  sd <- if (isTRUE(sc$hetero)) cells$sd_hetero else cells$sd_base
  cells$abundance <- cells$mu +
    ifelse(cells$group_ == "A", cells$fc, 0) +
    subject[subject_index] +
    stats::rnorm(nrow(cells), 0, sd)
  cells$missing <- draw_missing(cells$abundance, sc$mnar %||% 0, sc$mcar %||% 0)
  if (isTRUE(sc$no_complete)) {
    # every protein loses at least one value; a share keeps one value per group only (no residual df)
    one <- tapply(seq_len(nrow(cells)), cells$protein_Id, function(i) i[sample.int(length(i), 1)])
    cells$missing[unlist(one)] <- TRUE
    zero_df <- proteins$protein_Id[seq_len(round(sc$zero_df_share * N_PROTEINS))]
    for (p in zero_df) {
      rows <- which(cells$protein_Id == p)
      keep <- tapply(rows, cells$group_[rows], function(i) i[1])
      cells$missing[rows] <- !rows %in% keep
    }
  }
  # peptides seen per sample, fewer at low intensity: the default fit weights
  cells$nr_children <- pmax(1, stats::rbinom(nrow(cells), cells$n_pep, stats::plogis((cells$abundance - 20.5) / 0.7)))
  cells
}

# Peptide-level cells: abundance = protein mean + peptide offset (sd 1, once per peptide) + fold change +
# protein x sample effect (share `rho` of the residual variance, shared by the protein's peptides) + residual (sd 0.25)
peptide_cells <- function(sc) {
  proteins <- simulate_proteins(sc$groups)
  peptides <- data.frame(protein_Id = rep(proteins$protein_Id, proteins$n_pep))
  peptides$peptide_Id <- sprintf(
    "%s_%02d",
    peptides$protein_Id,
    stats::ave(seq_along(peptides$protein_Id), peptides$protein_Id, FUN = seq_along)
  )
  peptides$offset <- stats::rnorm(nrow(peptides), 0, 1)
  samples <- sample_table(sc$groups)
  shared <- merge(proteins[c("protein_Id", "mu", "fc")], samples, by = NULL)
  sd_e <- 0.25
  shared$u <- stats::rnorm(nrow(shared), 0, sd_e * sqrt(sc$rho / (1 - sc$rho)))
  cells <- merge(peptides, shared, by = "protein_Id")
  cells$abundance <- cells$mu +
    cells$offset +
    ifelse(cells$group_ == "A", cells$fc, 0) +
    cells$u +
    stats::rnorm(nrow(cells), 0, sd_e)
  cells$missing <- draw_missing(cells$abundance, sc$mnar %||% 0, sc$mcar %||% 0)
  cells$nr_children <- 1
  cells
}

lfq_config <- function(peptide, paired) {
  cfg <- prolfqua::AnalysisConfiguration$new()
  cfg$file_name <- "sample"
  cfg$hierarchy[["protein_Id"]] <- "protein_Id"
  if (peptide) {
    cfg$hierarchy[["peptide_Id"]] <- "peptide_Id"
  }
  cfg$hierarchy_depth <- 1
  cfg$factors[["group_"]] <- "group_"
  if (paired) {
    cfg$factors[["subject_"]] <- "subject_"
  }
  cfg$factor_depth <- length(cfg$factors)
  cfg$set_response("abundance")
  cfg$nr_children <- "nr_children"
  cfg$is_response_transformed <- TRUE
  cfg
}

exp2 <- function(x) 2^x

# The input a method needs: proteins, peptides (nested methods), or peptides aggregated by the method's
# `aggregate` (topN on intensities, then log2; median polish on log2) and optionally vsn-normalized
method_input <- function(spec, lfq) {
  aggregate <- spec$aggregate
  if (is.null(aggregate)) {
    return(lfq)
  }
  if (aggregate == "topN") {
    raw <- prolfqua::transform_response(lfq, exp2, transformed = FALSE)
    proteins <- raw$get_aggregator("topN")$aggregate()
    return(prolfqua::transform_lfqdata(proteins, method = spec$normalize %||% "log2"))
  }
  lfq$get_aggregator(aggregate)$aggregate()
}

# Per protein and contrast: the true fold change and the stratum from the observed values of the two groups
truth_strata <- function(cells, contrasts) {
  counts <- stats::aggregate(!cells$missing, by = list(protein_Id = cells$protein_Id, group_ = cells$group_), FUN = sum)
  names(counts)[3] <- "n_obs"
  n_total <- if ("peptide_Id" %in% names(cells)) {
    stats::aggregate(rep(1, nrow(cells)), by = list(protein_Id = cells$protein_Id, group_ = cells$group_), FUN = sum)$x
  } else {
    N_PER_GROUP
  }
  counts$complete <- counts$n_obs == n_total
  fc <- unique(cells[c("protein_Id", "fc")])
  rows <- lapply(names(contrasts), function(name) {
    sides <- strsplit(sub("^group_", "", contrasts[[name]]), " - group_")[[1]]
    a <- counts[counts$group_ == sides[1], ]
    b <- counts[counts$group_ == sides[2], ][match(a$protein_Id, counts$protein_Id[counts$group_ == sides[2]]), ]
    true_fc <- fc$fc[match(a$protein_Id, fc$protein_Id)] * ((sides[1] == "A") - (sides[2] == "A"))
    empty <- (a$n_obs == 0) != (b$n_obs == 0)
    stratum <- ifelse(
      a$complete & b$complete,
      "complete",
      ifelse(empty, paste0("empty group, ", pmax(a$n_obs, b$n_obs), " observed"), "partly missing")
    )
    stratum[a$n_obs == 0 & b$n_obs == 0] <- "both groups empty"
    data.frame(protein_Id = a$protein_Id, contrast = name, true_fc = true_fc, stratum = stratum)
  })
  do.call(rbind, rows)
}

score <- function(result, truth) {
  res <- dplyr::left_join(truth, result, by = c("protein_Id", "contrast"))
  null <- res$true_fc == 0
  tested <- !is.na(res$p.value)
  covered <- res$conf.low <= res$true_fc & res$true_fc <= res$conf.high
  called <- !is.na(res$FDR) & res$FDR < 0.05
  res |>
    dplyr::mutate(null = null, tested = tested, covered = covered, called = called) |>
    dplyr::summarise(
      n = dplyr::n(),
      n_tested = sum(.data$tested),
      n_null = sum(.data$null & .data$tested),
      null_p05 = sum(.data$null & .data$tested & .data$p.value < 0.05),
      null_p01 = sum(.data$null & .data$tested & .data$p.value < 0.01),
      n_ci = sum(!is.na(.data$covered)),
      ci_covered = sum(.data$covered, na.rm = TRUE),
      calls = sum(.data$called),
      false_calls = sum(.data$called & .data$null),
      .by = "stratum"
    )
}

run_job <- function(job) {
  sc <- config$scenarios[[job$scenario]]
  withr::local_seed(job$seed * 1000 + job$index)
  peptide <- identical(sc$level, "peptide")
  cells <- if (peptide) peptide_cells(sc) else protein_cells(sc)
  paired <- isTRUE(sc$paired)
  keys <- c("protein_Id", if (peptide) "peptide_Id", "sample", "group_", if (paired) "subject_")
  observed <- cells[!cells$missing, c(keys, "abundance", "nr_children")]
  lfq <- prolfqua::build_lfqdata(observed, lfq_config(peptide, paired))
  contrasts <- unlist(sc$contrasts)
  truth <- truth_strata(cells, contrasts)
  rows <- lapply(sc$methods, function(method) {
    spec <- config$methods[[method]]
    input <- method_input(spec, lfq)
    result <- prolfqua::build_contrast_analysis(
      input,
      paste(sc$formula, spec$formula_terms %||% ""),
      contrasts,
      method = c(list(name = spec$facade), spec$args)
    )$get_contrasts()
    cols <- c("protein_Id", "contrast", "p.value", "FDR", "conf.low", "conf.high")
    data.frame(
      scenario = job$scenario,
      description = sc$description,
      seed = job$seed,
      method = method,
      score(result[cols], truth)
    )
  })
  dplyr::bind_rows(rows)
}

jobs <- unlist(
  lapply(seq_len(config$seeds), function(seed) {
    lapply(seq_along(config$scenarios), function(index) {
      list(seed = seed, index = index, scenario = names(config$scenarios)[index])
    })
  }),
  recursive = FALSE
)
results <- parallel::mclapply(jobs, function(job) try(run_job(job)), mc.cores = as.integer(args$threads))
failed <- vapply(results, inherits, logical(1), "try-error")
if (any(failed)) {
  stop(results[failed][[1]])
}
scores <- dplyr::bind_rows(results)
scores$prolfqua <- as.character(utils::packageVersion("prolfqua"))
utils::write.table(scores, args$scores, sep = "\t", quote = FALSE, row.names = FALSE)
