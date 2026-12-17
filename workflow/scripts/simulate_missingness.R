# Simulated missingness: the methods of `simulation` in the config on simulated proteins, under intensity-dependent
# loss (MNAR), random loss (MCAR), and MNAR with one to three samples that lose more, at low intensity or at random.
# The viewer scores the p-values (viewer/src/scoring/simulation.ts).
#   Rscript workflow/scripts/simulate_missingness.R <config> <threads> <p_values.parquet> <jobs.parquet> <cells.parquet>
# p_values: per scenario, seed and method the p-value of every simulated protein (NA without one) and whether it
# differs (positive), the proteins in simulation order; jobs: per scenario (with its description), seed and method
# the share of missing values and of proteins with a p-value; cells: the missing cells of seed 1, proteins ranked by
# their mean abundance (1 = lowest), for the heatmaps.
source("workflow/scripts/common.R")
args <- script_args(c("config", "threads", "p_values", "jobs", "cells"))
config <- yaml::read_yaml(args$config)
methods <- config$simulation$methods

N_PROTEINS <- 3000
SAMPLES <- data.frame(sample = sprintf("S%d", 1:8), group_ = rep(c("Ctrl", "T"), each = 4))
# Samples that lose more in the uneven scenarios, alternating between the groups, as a bad run falls anywhere
CHANGED <- c("S1", "S5", "S2")
# Proteins lost at low intensity per sample, and the extra loss
MNAR_LOST <- 500
MNAR_LOST_DEEP <- 1000
MCAR_RATE <- 0.2

# A scenario: name, description, and per sample the proteins lost at low intensity and the rate of random loss
scenario <- function(name, description, mnar_lost, mcar_rate) {
  list(
    name = name,
    description = description,
    mnar_lost = stats::setNames(mnar_lost, SAMPLES$sample),
    mcar_rate = mcar_rate
  )
}
changed <- function(k, value, other) ifelse(SAMPLES$sample %in% CHANGED[seq_len(k)], value, other)
changed_names <- function(k) paste(CHANGED[seq_len(k)], collapse = " ")
mnar_all <- sprintf("Every sample loses %d of %d proteins at low intensity", MNAR_LOST, N_PROTEINS)
scenarios <- c(
  list(
    scenario("MNAR", paste0(mnar_all, "."), rep(MNAR_LOST, 8), rep(0, 8)),
    scenario(
      "MCAR",
      sprintf("Every sample loses %d%% of its proteins at random.", 100 * MCAR_RATE),
      rep(0, 8),
      rep(MCAR_RATE, 8)
    )
  ),
  lapply(1:3, function(k) {
    scenario(
      paste("MNAR + MCAR", changed_names(k)),
      sprintf(
        "%s; %s also lose%s %d%% at random.",
        mnar_all,
        changed_names(k),
        if (k == 1) "s" else "",
        100 * MCAR_RATE
      ),
      rep(MNAR_LOST, 8),
      changed(k, MCAR_RATE, 0)
    )
  }),
  lapply(1:3, function(k) {
    scenario(
      paste("MNAR + deeper", changed_names(k)),
      sprintf(
        "%s lose%s %d of %d proteins at low intensity, every other sample %d.",
        changed_names(k),
        if (k == 1) "s" else "",
        MNAR_LOST_DEEP,
        N_PROTEINS,
        MNAR_LOST
      ),
      changed(k, MNAR_LOST_DEEP, MNAR_LOST),
      rep(0, 8)
    )
  })
)

# Proteins: mean abundance ~ N(22, 2) (log2), sd 0.25 * lognormal, 20% differential with log2 fold change +-1 in T
simulate_abundance <- function(seed) {
  withr::with_seed(seed, {
    proteins <- data.frame(
      protein_Id = sprintf("P%05d", seq_len(N_PROTEINS)),
      mu = stats::rnorm(N_PROTEINS, 22, 2),
      sd = 0.25 * exp(stats::rnorm(N_PROTEINS, 0, 0.3)),
      fc = c(sample(c(-1, 1), 0.2 * N_PROTEINS, replace = TRUE), rep(0, 0.8 * N_PROTEINS))
    )
    cells <- tidyr::crossing(proteins, SAMPLES)
    cells$abundance <- cells$mu + ifelse(cells$group_ == "T", cells$fc, 0) + stats::rnorm(nrow(cells), 0, cells$sd)
    cells
  })
}

# Per sample: a cell is lost at low intensity with plogis((threshold - abundance) / 0.5), the threshold set so the
# sample loses `mnar_lost` proteins on average, and independently at random with `mcar_rate`
draw_missing <- function(cells, scenario, seed) {
  p_mnar <- numeric(nrow(cells))
  for (s in SAMPLES$sample) {
    rows <- cells$sample == s
    lost <- scenario$mnar_lost[[s]]
    if (lost > 0) {
      y <- cells$abundance[rows]
      threshold <- stats::uniroot(function(t) sum(stats::plogis((t - y) / 0.5)) - lost, range(y))$root
      p_mnar[rows] <- stats::plogis((threshold - y) / 0.5)
    }
  }
  p_mcar <- scenario$mcar_rate[match(cells$sample, SAMPLES$sample)]
  withr::with_seed(seed, stats::runif(nrow(cells)) < 1 - (1 - p_mnar) * (1 - p_mcar))
}

analysis_config <- function() {
  config <- prolfqua::AnalysisConfiguration$new()
  config$file_name <- "sample"
  config$hierarchy[["protein_Id"]] <- "protein_Id"
  config$hierarchy_depth <- 1
  config$factors[["group_"]] <- "group_"
  config$factor_depth <- 1
  config$set_response("abundance")
  config$nr_children <- "nr_children"
  config$is_response_transformed <- TRUE
  config
}

run_job <- function(job) {
  cells <- simulate_abundance(job$seed)
  cells$missing <- draw_missing(cells, job$scenario, job$seed * 100 + job$index)
  observed <- cells[!cells$missing, c("protein_Id", "sample", "group_", "abundance")]
  observed$nr_children <- 1
  lfq <- prolfqua::build_lfqdata(observed, analysis_config())
  truth <- dplyr::distinct(cells, .data$protein_Id, .data$fc)
  fits <- lapply(methods, function(method) {
    spec <- config$methods[[method]]
    result <- prolfqua::build_contrast_analysis(
      lfq,
      "~ group_",
      c(T_vs_Ctrl = "group_T - group_Ctrl"),
      method = c(list(name = spec$facade), spec$args)
    )$get_contrasts()
    result <- dplyr::left_join(truth, result[c("protein_Id", "p.value")], by = "protein_Id")
    list(
      p_values = data.frame(
        scenario = job$scenario$name,
        seed = job$seed,
        method = method,
        positive = result$fc != 0,
        p_value = result$p.value
      ),
      job = data.frame(
        scenario = job$scenario$name,
        description = job$scenario$description,
        seed = job$seed,
        method = method,
        missing = mean(cells$missing),
        with_p_value = mean(!is.na(result$p.value))
      )
    )
  })
  missing_cells <- NULL
  if (job$seed == 1) {
    proteins <- dplyr::distinct(cells, .data$protein_Id, .data$mu)
    rank <- rank(proteins$mu)[match(cells$protein_Id, proteins$protein_Id)]
    missing_cells <- data.frame(scenario = job$scenario$name, sample = cells$sample, rank = rank)[cells$missing, ]
  }
  list(
    p_values = dplyr::bind_rows(lapply(fits, `[[`, "p_values")),
    jobs = dplyr::bind_rows(lapply(fits, `[[`, "job")),
    missing_cells = missing_cells
  )
}

jobs <- unlist(
  lapply(seq_len(config$simulation$seeds), function(seed) {
    lapply(seq_along(scenarios), function(index) list(seed = seed, index = index, scenario = scenarios[[index]]))
  }),
  recursive = FALSE
)
results <- parallel::mclapply(jobs, run_job, mc.cores = as.integer(args$threads))
failed <- vapply(results, inherits, logical(1), "try-error")
if (any(failed)) {
  stop(results[failed][[1]])
}
# jobs in scenario, seed and method order; the p-values of each job keep the simulation order of the proteins
scenario_order <- function(data) {
  order(match(data$scenario, vapply(scenarios, `[[`, character(1), "name")), data$seed, match(data$method, methods))
}
jobs_table <- dplyr::bind_rows(lapply(results, `[[`, "jobs"))
arrow::write_parquet(jobs_table[scenario_order(jobs_table), ], args$jobs)
p_values <- dplyr::bind_rows(lapply(results, `[[`, "p_values"))
p_values <- p_values[scenario_order(p_values), ]
arrow::write_parquet(p_values, args$p_values)
arrow::write_parquet(dplyr::bind_rows(lapply(results, `[[`, "missing_cells")), args$cells)
