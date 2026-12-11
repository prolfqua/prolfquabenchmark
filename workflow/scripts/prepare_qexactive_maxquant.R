# The ProteoBench DDA Q Exactive samples (Q Exactive HF-X, PXD028735, Van Puyvelde et al. 2022; human/yeast/E. coli,
# B vs A: yeast 2x down, E. coli 4x up), MaxQuant 2.0.1.0 peptides.txt with match-between-runs, searched at FGCZ and
# published in the APB example datasets (Zenodo record 24418695, maxquant_dda_qexactive.zip): proteotypic peptides,
# reverse and contaminant hits removed, peptide intensities; protein the leading razor protein, accessions all proteins
# of the peptide. Then prepare_proteobench().
#   Rscript workflow/scripts/prepare_qexactive_maxquant.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

zip <- downloaded_file(
  "https://zenodo.org/records/24418695/files/maxquant_dda_qexactive.zip?download=1",
  "291aba0c7bff3492add889d06ac5f540",
  "results/downloads/zenodo"
)
peptides <- prolfquapp::tidyMQ_Peptides(extracted_file(zip, "/peptides\\.txt$", "24418695")) |>
  dplyr::filter(!.data$reverse, !.data$potential.contaminant)
species <- proteobench_species("ProteoBenchFASTA_MixedSpecies_HYE.zip", "8c680a816d98eb31b0c9684662c74ef9")
prepare_proteobench(
  tibble::tibble(
    raw.file = peptides$raw.file,
    protein = uniprot_accessions(peptides$leading.razor.protein, ";"),
    accessions = uniprot_accessions(peptides$proteins, ";"),
    peptide = peptides$sequence,
    intensity = peptides$peptide.intensity,
    pep = peptides$pep
  ),
  species,
  conditions = c(A = "Condition_A", B = "Condition_B"),
  out_dir = args$out_dir
)
