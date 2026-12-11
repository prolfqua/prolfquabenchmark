# ProteoBench DIA diaPASEF module (timsTOF; human/yeast/E. coli mixed as in Van Puyvelde et al. 2022, B vs A: yeast 2x
# down, E. coli 4x up), Spectronaut 21.0 submission e0b85747 with default settings: see prepare_proteobench() and
# proteobench_spectronaut_peptides().
#   Rscript workflow/scripts/prepare_diapasef_spectronaut.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("e0b85747554042cf392ea706aee617abcf70901f", "998810d0f555c6c02056e5be14741871")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_spectronaut_peptides(file),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
