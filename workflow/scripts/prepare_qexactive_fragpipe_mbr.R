# ProteoBench DDA Q Exactive module (Q Exactive HF-X, Van Puyvelde et al. 2022; human/yeast/E. coli, B vs A: yeast 2x
# down, E. coli 4x up), FragPipe 22.0 submission 88dfa519 with match-between-runs (ionquant.mbr=1), otherwise the
# settings of QExactive_FragPipe: see prepare_proteobench() and proteobench_fragpipe_peptides().
#   Rscript workflow/scripts/prepare_qexactive_fragpipe_mbr.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

file <- proteobench_submission("88dfa519f8ea30521e209ef1c005eee9ac38e555", "8024f823d8b33f37bdd79851059eb876")
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  proteobench_fragpipe_peptides(file),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
