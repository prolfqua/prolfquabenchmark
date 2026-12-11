# ProteoBench DIA plasma module (timsTOF, nano-LC; human plasma with yeast and E. coli spiked in, Distler et al. 2025,
# B vs A: yeast 3x up, E. coli 2x down; 6 runs per condition), DIA-NN 2.5.0 submission 06d9780a without
# match-between-runs: see prepare_proteobench() and proteobench_diann_peptides().
#   Rscript workflow/scripts/prepare_plasma_diann.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("06d9780a25e8cb1d3584fbd0b39233bf5c63ca9e", "d4e8e317c76122018b87c867ee81830d")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_diann_peptides(file),
  species,
  conditions = c(A = "^A9_", B = "^B9_"),
  out_dir = args$out_dir
)
