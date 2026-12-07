test_that("a facade run with parameters has the facade's colour, its own shape, and follows the facade", {
  methods <- c("MSstats", "prolfqua_lm_impute_detection", "prolfqua_lm_impute", "prolfqua_lm")
  scales <- method_scales(methods)
  colour <- scales[[1]]
  shape <- scales[[2]]
  expect_equal(colour$breaks, c("prolfqua_lm", "prolfqua_lm_impute", "prolfqua_lm_impute_detection", "MSstats"))
  colours <- colour$palette(4)
  expect_equal(colours[["prolfqua_lm_impute_detection"]], colours[["prolfqua_lm_impute"]])
  shapes <- shape$palette(4)
  expect_false(shapes[["prolfqua_lm_impute_detection"]] == shapes[["prolfqua_lm_impute"]])
})

test_that("a method without a style is an error", {
  expect_error(method_scales("prolfqua_unknown"), "No style for method")
})
