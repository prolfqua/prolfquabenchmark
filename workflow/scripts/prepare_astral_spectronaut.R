# ProteoBench DIA Astral module (Orbitrap Astral, 15 min, 50 ng; human/yeast/E. coli mixed as in Van Puyvelde et al.
# 2022, B vs A: yeast 2x down, E. coli 4x up), Spectronaut 21.0 submission a7faaa71 with default settings: see
# prepare_proteobench() and proteobench_spectronaut_peptides().
#   Rscript workflow/scripts/prepare_astral_spectronaut.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("a7faaa71f772271b86fad397a7c0e8632322b8a3", "919f0bf1c32e6acf39a54e073fbac4c7")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_spectronaut_peptides(file),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
