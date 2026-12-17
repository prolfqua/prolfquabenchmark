# Colour, point shape and line type of every method of the config, as a table the viewer styles each method with.
# A prolfqua method (prolfqua_<facade>) takes the style of its facade from facade_styles.tsv of the installed prolfqua:
# the colour of its family in the factory figure of the prolfqua README, and a point shape and line type per method
# within the family. A method that runs a facade with parameters has the colour of the facade and its own shape and
# line type. proDA and msqrob2 are dark grey with open shapes. Columns: method, family, colour, shape (ggplot2 point
# shape number), linetype (ggplot2 line type); one row per method, in the order of the factory figure, the external
# tools last. A method without a style is an error.
#   Rscript workflow/scripts/method_styles.R <config> <method_styles.tsv>
source("workflow/scripts/common.R")
args <- script_args(c("config", "output"))
methods <- names(yaml::read_yaml(args$config)$methods)

facades <- utils::read.delim(
  system.file("extdata", "facade_styles.tsv", package = "prolfqua", mustWork = TRUE),
  stringsAsFactors = FALSE
)
facades$method <- paste0("prolfqua_", facades$method)
facades$facade <- facades$method
variants <- data.frame(
  method = c(
    "prolfqua_lm_impute_detection",
    "prolfqua_lm_impute_detection_p0_sample",
    "prolfqua_lm_impute_tobit",
    "prolfqua_lm_impute_posterior"
  ),
  facade = "prolfqua_lm_impute",
  shape = c(8, 4, 3, 10),
  linetype = c("dotted", "twodash", "F282", "4212")
)
variants$colour <- facades$colour[match(variants$facade, facades$facade)]
variants$family <- facades$family[match(variants$facade, facades$facade)]
columns <- c("method", "facade", "family", "colour", "shape", "linetype")
prolfqua <- rbind(facades[columns], variants[columns])
prolfqua <- prolfqua[order(match(prolfqua$facade, facades$facade)), ]
external <- data.frame(
  method = c("proDA", "msqrob2", "msqrob2_protein", "msqrob2_hurdle"),
  family = "external",
  colour = "#4d4d4d",
  shape = c(2, 0, 5, 6),
  linetype = c("longdash", "dashed", "dotdash", "dotted")
)
columns <- c("method", "family", "colour", "shape", "linetype")
styles <- rbind(prolfqua[columns], external[columns])
unknown <- setdiff(methods, styles$method)
if (length(unknown) > 0) {
  stop("No style for method(s): ", paste(unknown, collapse = ", "))
}
styles <- styles[styles$method %in% methods, ]
utils::write.table(styles, args$output, sep = "\t", row.names = FALSE, quote = FALSE)
