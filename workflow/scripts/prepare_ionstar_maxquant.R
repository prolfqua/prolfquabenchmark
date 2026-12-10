# IonStar, MaxQuant peptides.txt: contaminants and decoys removed, proteins with at least 2 peptides, log2 and robust
# scaling on the low-CV features observed in every sample, median polish to proteins.
#   Rscript workflow/scripts/prepare_ionstar_maxquant.R <out_dir>
source("workflow/scripts/common.R")
args <- script_args("out_dir")

peptides <- prolfquapp::tidyMQ_Peptides(quantdata_file("MAXQuant_IonStar2018_PXD003881.zip"))
annotation <- readxl::read_xlsx(quantdata_file("annotation_Ionstar2018_PXD003881.xlsx"))
data <- dplyr::inner_join(peptides, annotation, by = "raw.file")

config <- create_mq_peptide_config()
config$factors[["dilution."]] <- "sample"
config$factors[["run_Id"]] <- "run_ID"
config$factor_depth <- 1

lfq <- build_lfqdata_of(data, config)
lfq <- with_data_of(lfq, dplyr::filter(lfq$data_long(), !grepl("^REV__|^CON__", .data$protein_Id)))
lfq <- lfq$filter_proteins_by_peptide_count()
lfq <- lfq$remove_small_intensities()

normalized <- normalize_lowcv(lfq)
aggregator <- aggregator_of(normalized)
aggregator$aggregate()
save_prepared(args$out_dir, proteins = aggregator$lfq_agg, peptides = normalized)
