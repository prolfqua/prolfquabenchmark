# ProteoBench DDA Astral module (Orbitrap Astral DDA, 15 min, 50 ng; the samples of the DIA Astral module), DIA-NN 2.6.0
# submission b6b29b75, with match-between-runs (the only DIA-NN submission of the module with a full report): see
# prepare_proteobench() and proteobench_diann_peptides().
#   Rscript workflow/scripts/prepare_astral_dda_diann.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("b6b29b7502d7909980b81427ad6c9b7dc3ee61c2", "6adbfdbcfc5b68632ec7ebe807d90130")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_diann_peptides(file),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
