# Fits one prolfqua method (a facade of build_contrast_analysis()) to one prepared dataset.
#   Rscript workflow/scripts/fit_prolfqua.R <config> <dataset> <method> <prepared_dir> <out_dir>
source("workflow/scripts/common.R")
args <- script_args(c("config", "dataset", "method", "prepared_dir", "out_dir"))
spec <- read_spec(args$config, args$dataset, args$method)

lfq <- readRDS(file.path(args$prepared_dir, paste0(spec$method$input, ".rds")))
# the method's parameters (`args` in the config) go into the method list; a method without them stays a string, which
# every prolfqua release takes
method <- spec$method$facade
if (!is.null(spec$method$args)) {
  method <- c(list(name = method), spec$method$args)
}
analysis <- prolfqua::build_contrast_analysis(
  lfq,
  paste(spec$dataset$formula, spec$method$formula_terms),
  spec$contrasts,
  method = method
)
write_result(
  analysis$get_contrasts(),
  args$out_dir,
  spec,
  args$dataset,
  args$method,
  software_version = paste0("prolfqua ", utils::packageVersion("prolfqua"))
)
