# ProteoBench DIA Astral module (Orbitrap Astral, 15 min, 50 ng; human/yeast/E. coli mixed as in Van Puyvelde et al.
# 2022, B vs A: yeast 2x down, E. coli 4x up), DIA-NN 2.5.0 submission 78996bf5 without match-between-runs: see
# prepare_proteobench() and proteobench_diann_peptides().
#   Rscript workflow/scripts/prepare_astral_diann.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("78996bf5833df4d475ad895da3ed60fdc38b3213", "9d78d175d84b4377a4ee8f52054e4115")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_diann_peptides(file),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
