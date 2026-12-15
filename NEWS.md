# prolfquabenchmark 0.4.1

- New TypeScript viewer (`viewer/`; Vite, Lit, Plotly, Tabulator, the stack of APB Studio's viewers): Overview, Summary, Benchresults with one view per dataset (Data, Scores, Pareto front, Added pairs, ROC, Calibration), Methods and Score history, the pages of the `Benchmark_results` and `Score_history` vignettes. It reads Parquet tables only and computes no scores; `make serve-web` serves it, `make build-web` builds it with its tables into `viewer/dist`.
- Viewer, Benchresults, All methods at FDR 5%: a figure of the top row of the table, the true positives against the FDP of each method summed over all datasets.
- Viewer, Added pairs: a bar per step on top with the pairs it adds (changed, unchanged, not scored) and drops; the method panels show the unchanged pairs not called (TN) next to the false positives.
- New rule `viewer_tables` (`workflow/scripts/viewer_tables.py`, polars) writes the viewer's tables to `results/viewer/data`: the exported benchmark tables and the score history, plus the coverage groups, ranks by mean pAUC_10, Pareto fronts and history true and false positives the vignettes computed while rendering. `make benchmark` runs it.
- New `method_styles()`: the colour, point shape and line type of each method as a table, from which `method_scales()` builds its scales; exported as `benchmark_method_styles.tsv`, so the viewer draws each method as the vignettes do.

# prolfquabenchmark 0.4.0

- Every dataset is an APB2 result in `results/zenodo_benchmark/inputs/<dataset>/result.parquet`: 10 converted, annotated and FASTA-annotated by APB Studio's `prolfquabenchmark` workflow, 2 hand-made from the vendor tables (CPTAC_MaxQuant, IonStar_FragPipe_protein). One script, `workflow/scripts/prepare.R`, reads each through apbCatalogR (`prolfquapp::LFQData_from_apb()`) by catalog key or the result's own names (config `apb`) and replaces the 13 vendor-specific `prepare_*.R`.
- Preprocessing as `LFQData` steps, recorded in `results/prepared/<dataset>/record.json`: decoys removed, contaminants kept; proteotypic peptides on the MaxQuant peptide datasets (apb-fasta's `is_proteotypic`; CPTAC, without a FASTA, MaxQuant's protein-group rule); precursor q-value at most 0.01 on the DIA-NN datasets (config `qvalue`); precursors summed to peptides; normalization and median polish as before. The minimum of 2 peptides per protein and the removal of small intensities are no longer applied before the fits: proteins with one peptide are fitted and left out of the scores (`ground_truth$min_peptides`).
- Ground truth from the protein's organism, the one species of its observed features in the FASTA annotation (`organism` in the contrast tables); proteins of several species or none are not scored.
- Prepared data and contrasts are Parquet (`results/prepared/<dataset>/*.parquet`, `results/contrasts/<dataset>/<method>/contrasts.parquet`); no RDS is written. `write_contrast_results()` and `read_contrast_results()` use `contrasts.parquet`.
- MSstats and its only dataset, IonStar_FragPipe_MSstats, are removed from the benchmark, the exported tables and `method_scales()`.
- Score history restarted: `score_history.tsv` holds the versions run on the APB2 inputs, from prolfqua 1.33.5 on; the earlier rows, the release refits (`make score-history-release`, `inst/scripts/*.sh`) and `prolfqua_versions.tsv` are removed.

# prolfquabenchmark 0.3.37

- The prolfqua article source (`inst/MyArticle`) moved to its own repository, prolfquarticle2023, with its history and the benchmark results its `paper.Rmd` reads. `inst/Benchresults` (RDS results of the benchmark before the Snakemake pipeline) and `inst/triqler` are removed.

# prolfquabenchmark 0.3.36

- `Benchmark_results`, Benchresults: first tab **All methods at FDR 5%**, the true positives and, in parentheses, the false discovery proportion of every method (columns) on every dataset (rows); the top row, all datasets, sums the true and false positives over the datasets each method ran on.

# prolfquabenchmark 0.3.35

- proDA and `msqrob2_protein` fit the same proteins as the prolfqua protein models (input `proteins`) and run on all 13 datasets instead of the 2 with a protein table of the search software; on those 2 their input and results do not change. FDR 5%, true positives of `prolfqua_lm`, proDA and `msqrob2_protein`: Astral_DIANN 2342, 2089, 2143; diaPASEF_Spectronaut 3165, 2801, 3025; Plasma_DIANN 1190, 1553, 1196. The prepared datasets no longer carry a separate `protein_table`.
- `prolfqua_lmer_nested` removed from the benchmark, its exported results and its score history (all versions), and the 1.22.0 row of `prolfqua_changes.tsv`, which touched only it. The missingness and calibration simulations keep `lmer_nested`.

# prolfquabenchmark 0.3.34

- Benchmark and score history with prolfqua 1.33.2 and 1.33.3; `prolfqua_changes.tsv` has a row for each.
- prolfqua 1.33.2, a protein whose observed values the fit matches exactly borrows the residual variance instead of NA tests: every `lm_impute` mode and `hurdle_nested` compute all pairs with an observation (Astral_DIANN, `prolfqua_lm_impute` 10630 to 10707 pairs), so all five `lm_impute` modes are in **All contrasts (impute)** of `Benchmark_results`. True positives at an FDR of 5% move by at most 3, pAUC_10 by at most 0.4 points.
- prolfqua 1.33.3, median polish without peptides seen in one sample: the 12 prolfqua methods fitted to the aggregated proteins move on the 10 datasets with peptide input. Proteins with values (`n_observed` pairs): Astral_DIANN 10707 to 10425, QExactive_FragPipe 6350 to 6122, SingleCell_DIANN 6822 to 6727. FDR 5%, `prolfqua_lm`: QExactive_FragPipe 1124 to 1142 true positives, pAUC_10 3.2 points higher; Astral_DIANN 2296 to 2342, false discovery proportion 10.0% to 10.9%. `prolfqua_lm_impute`: CPTAC_MaxQuant false discovery proportion 11.1% to 5.0%; SingleCell_DIANN 1122 to 1076 true positives. The datasets with protein tables and the methods of other tools do not change.

# prolfquabenchmark 0.3.33

- `Benchmark_results`, Summary: **All contrasts (impute)** counts a method as computing every pair when it computes 99.5% of the protein and contrast pairs with an observed value in at least one compared group (`n_observed`, new column of `benchmark_datasets.tsv`), not of the most pairs any method computes. Since prolfqua 1.33.0 `lm_impute` does not estimate pairs without any observation, which limpa and proDA estimate from their priors, so the `lm_impute` modes had dropped out of the group (IonStar_MaxQuant_protein: 15130 of 16940 pairs). `prolfqua_lm_impute_detection`, `_detection_p0_sample`, `_tobit` and `_posterior` are in it again; `prolfqua_lm_impute` is not, as it gives no p-value for 77 of 10707 pairs on Astral_DIANN (proteins with a residual standard deviation of 0).

# prolfquabenchmark 0.3.32

- `Benchmark_results`, each dataset: tab **Added pairs**, the calls at an FDR of 5% on the protein and contrast pairs that each larger Pareto-front set of the Same contrasts figure adds (true positives, false negatives, false positives per method), from the new `added_pairs_calls()` and the exported table `benchmark_added_pairs.tsv`. IonStar_MaxQuant, the 198 pairs `prolfqua_lm_impute_posterior` adds over `prolfqua_limma` (62 E. coli, 136 human): the curve modes of `lm_impute` call 5 E. coli and 6 to 7 human pairs, `prolfqua_lm_impute` 2 and 4, msqrob2 and limpa none.
- `Benchmark_results`, Summary: each FDR tab has a Figure and a Table tab; the figure shows four datasets per row at the full page width, the table a smaller font and scrolls sideways.

# prolfquabenchmark 0.3.31

- `AstralDDA_DIANN` removed: DIA-NN is not made for DDA data, and its false discovery proportion (12.9% for `prolfqua_lm` at an FDR of 5%) reflects the search, not the models. DDA is covered by the three Q Exactive datasets; the score history no longer holds its rows.

# prolfquabenchmark 0.3.30

- Three DDA datasets on the ProteoBench DDA Q Exactive samples (Q Exactive HF-X, Van Puyvelde et al. 2022; human, yeast, E. coli; 3 runs per group): `QExactive_FragPipe` and `QExactive_FragPipe_MBR`, FragPipe 22.0 `combined_ion.tsv` without and with match-between-runs (ProteoBench submissions 45486140 and 88dfa519, otherwise the same settings), and `QExactive_MaxQuant`, MaxQuant 2.0.1.0 `peptides.txt` with match-between-runs, searched at FGCZ (Zenodo record 24418695, `maxquant_dda_qexactive.zip`, MD5 pinned). FragPipe ions are summed to peptides; a peptide is kept when its razor and mapped proteins (MaxQuant: all its proteins) have one species, and its protein is the razor protein.
- FDR 5%, `prolfqua_lm`, true positives and false discovery proportion: QExactive_FragPipe 1124, 2.5%; QExactive_FragPipe_MBR 1435, 3.8%; QExactive_MaxQuant 1249, 2.7%. The other datasets are unchanged. Score history: the rows of prolfqua 1.33.1 cover all 14 datasets.

# prolfquabenchmark 0.3.29

- Five ProteoBench datasets with human, yeast and E. coli, one submission each from the ProteoBench server (MD5 pinned), species from the ProteoBench FASTA: `Astral_DIANN` (DIA Astral, DIA-NN 2.5.0, no match-between-runs), `Astral_Spectronaut` (DIA Astral, Spectronaut 21.0, default settings), `AstralDDA_DIANN` (DDA Astral, same samples, DIA-NN 2.6.0 with match-between-runs, the module's only DIA-NN submission with a full report), `diaPASEF_Spectronaut` (diaPASEF, Spectronaut 21.0) and `Plasma_DIANN` (human plasma with yeast and E. coli spiked in, timsTOF, DIA-NN 2.5.0, 6 runs per group). Spectronaut reports are read with prolfquapp's BGS reader, precursors summed to peptides. ProteoBench has no Spectronaut submission in its DDA modules.
- The ground truth can name positives expected to decrease (`positive$down` in `config.yaml`); their fold change and t statistic are negated before scoring, so yeast (down in the three-species sets, up in plasma) and E. coli (up, down in plasma) are scored together as `YEAST_ECOLI`.
- FDR 5%, `prolfqua_lm`, true positives and false discovery proportion: Astral_DIANN 2296, 10.0%; Astral_Spectronaut 2748, 4.4%; AstralDDA_DIANN 1735, 12.9%; diaPASEF_Spectronaut 3163, 4.3%; Plasma_DIANN 1191, 16.4%. In plasma the low-CV reference includes E. coli peptides (941 of 3329), so human proteins end at median log2 fold change +0.22 instead of 0.
- Benchmark rerun with prolfqua 1.33.1, which fixes `lm_impute` with `lod_weight = "tobit"` on proteins whose residual SD is exactly 0 (it failed on AstralDDA_DIANN); the results of the other datasets are unchanged. Score history: prolfqua 1.33.1 recorded on all 11 datasets; `inst/extdata/prolfqua_changes.tsv` has its row.
- `Benchmark_results`: the TP-against-FDP figure grows with the number of datasets.

# prolfquabenchmark 0.3.28

- The IonStar and SingleCell_DIANN data are normalized with prolfqua's `robscale_lowcv`: medians and MADs from the half of the features observed in every sample with the lowest standard deviation, chosen without species labels, instead of robust scaling on the observed human proteins. The human medians were biased where a condition misses more human peptides. CPTAC_MaxQuant keeps `vsn`.
- SingleCell_DIANN: human median log2 fold change of `prolfqua_lm` -0.122 before, -0.043 now; false discovery proportion at an FDR of 5% about halved for every method at about the same true positives: `prolfqua_lm` 34.7% to 13.8%, `prolfqua_lm_impute` 33.6% to 16.8%, `prolfqua_limma` 34.5% to 13.6%, `msqrob2_hurdle` 7.9% to 4.6%.
- IonStar and CPTAC: true positives at an FDR of 5% 6–10% higher for every method on the IonStar datasets (`prolfqua_lm` 4913 to 5270, FDP 2.8% to 2.4%), CPTAC unchanged; pAUC_10 0.7 to 1 point lower.
- Score history: an earlier prolfqua version fits the data prepared with the installed prolfqua, so only the models differ between versions; every version from 1.13.0 is rerun on the new normalization.
- Benchmark, missingness and calibration simulations rerun with prolfqua 1.33.0, whose rescue takes a rescued protein's testable contrasts from its observed-data fit and no longer estimates contrasts that no observed value enters. `prolfqua_lm_impute`, spike-in datasets, FDR 5%: true positives 5092 to 5248 at a false discovery proportion of 2.8% and 2.9%, 2150 fewer contrasts, pAUC_10 76.0 to 78.5; the other `lm_impute` modes 2.3 to 2.4 points higher pAUC_10. `Calibration_simulation`, `lm_impute`, partly missing proteins in paired designs: true nulls with p < 0.05 10.6% and 13.5% before, 5.6% and 6.7% now (subject SD 1 and 2); the 351 contrasts between two empty groups are no longer tested.
- `inst/extdata/prolfqua_changes.tsv` has the row for prolfqua 1.33.0.

# prolfquabenchmark 0.3.27

- `Score_history` is tabbed: Overview, Change by change (one tab per prolfqua change, in it one tab per FDR cutoff with TP, its change, FDP now and before as columns), Undocumented moves, TP and FDP (one tab per dataset, full page width) and Timings.

# prolfquabenchmark 0.3.26

- Scores also count true and false positives at an FDR of 25% (`TP_FDR_25`, `FP_FDR_25`); the score history keeps TP and FP at 5%, 10% and 25%.
- The score history holds every prolfqua version from 1.13.0 to 1.32.1 whose R code changed, 29 versions, each rerun on today's datasets with the prolfqua of that version and the prolfquapp of its time (`inst/scripts/prolfqua_versions.sh`, `inst/scripts/score_history_releases.sh`); a release run leaves out the methods whose facade or arguments that version lacks. Earlier versions cannot run today's scripts.
- `Score_history` lists, for each prolfqua change in `inst/extdata/prolfqua_changes.tsv`, how TP and the false discovery proportion (FDP) at FDR 5%, 10% and 25% moved, with a link to its formulas in "Changes by version" of the prolfqua vignette `LMImputeModels`; it lists moves that no change explains (none) and plots TP and FDP across versions per dataset.
- `prolfqua_lm_impute`, all datasets pooled, FDR 5%: 1.14.0 (LOD from rarely observed groups) +784 TP, FDP 11.4% to 19.4%; 1.20.0 (LOD term in the covariance) -1367 TP, FDP 19.8% to 8.5%; 1.31.0 (LOD term per protein) +319 TP, FDP 8.5% to 11.0%. `prolfqua_lm_impute_detection` 1.32.0 +507 TP, FDP 8.6% to 11.0%; `prolfqua_deqms_voom` 1.23.0 +634 TP, FDP 6.5% to 9.1%. The changes of 1.19.0, 1.21.0, 1.24.0 and 1.24.6 moved no benchmark result.

# prolfquabenchmark 0.3.25

- Benchmark, missingness and calibration simulations rerun with prolfqua 1.32.1, which changes only documentation and the `settings()` text of the `lm_impute` detection modes; every score is the same as with 1.32.0.
- The method descriptions of `prolfqua_lm_impute`, `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_p0_sample` say where they enter missing values: the rescue at the LOD, only in proteins whose fit fails; the detection modes at (LOD + N mean) / (N + 1) of the group, between the LOD and its observed mean. `Missingness_simulation` describes the detection value and links to the table of the prolfqua vignette that compares the `lm_impute` modes step by step.

# prolfquabenchmark 0.3.24

- Benchmark, missingness and calibration simulations rerun with prolfqua 1.32.0, whose `lm_impute` detection modes enter a missing value at (LOD + N m) / (N + 1) of its group instead of the LOD; the other methods give the same results as with 1.31.0.
- `prolfqua_lm_impute_detection`, true positives at an FDR of 5% before and now: IonStar_MaxQuant_protein 837 and 964 (false discovery proportion 1.1% and 4.5%), IonStar_FragPipe_protein 1045 and 1218 (1.2% and 2.6%), IonStar_FragPipe_MSstats 1303 and 1378 (1.7% and 2.3%), IonStar_MaxQuant 1138 and 1165, SingleCell_DIANN 1077 and 1181 (28.5% and 32.7%); pAUC_10 0.2 to 4.4 points higher.
- `Calibration_simulation`, `lm_impute_detection`, true nulls with p < 0.05: partly missing proteins 1.5% and 1.0% before, 7.1% and 5.4% now (LOD 2 x 4 and 3 x 4), true discoveries 151 and 461, 410 and 934; empty groups 2.1% and 1.5% before, 8.5% and 8.2% now; paired scenarios unchanged.

# prolfquabenchmark 0.3.23

- `Benchmark_results`, Summary, tabs FDR 5% and FDR 10% of each method group: a figure of the true positives against the false discovery proportion at that FDR, one point per method and one panel per dataset, below the table.
- `Benchmark_results`, Summary: **Any contrasts** compares all methods, also those of **All contrasts (impute)**; before, it held only the methods that compute some protein and contrast pairs.

# prolfquabenchmark 0.3.22

- Benchmark, missingness and calibration simulations rerun with prolfqua 1.31.0, whose `lm_impute` enters the LOD rows of a refit protein with the unknown level sqrt(tau * s) of the protein instead of the dataset's tau.
- pAUC_10 of `prolfqua_lm_impute` before and now: SingleCell_DIANN 67.8 and 86.8, CPTAC_MaxQuant 68.9 and 74.2, IonStar_FragPipe_protein 78.6 and 82.7, IonStar_MaxQuant_protein 64.9 and 67.7, IonStar_FragPipe_MSstats 83.3 and 85.0, IonStar_MaxQuant 73.3 and 74.7; the tobit, posterior and detection variants gain alike (SingleCell 87.3 to 87.9). False discovery proportion at FDR 5% on IonStar and CPTAC at most 6.4% (`prolfqua_lm_impute_posterior`, IonStar_MaxQuant_protein; 2.3% before); on SingleCell_DIANN 32.3% and 33.6%, about as before.
- `Calibration_simulation`, true nulls with p < 0.05 in the strata with an empty group: 0.0% before for every `lm_impute` mode, now 5.2% and 3.8% (rescue, LOD 2 x 4 and 3 x 4), rescue_empty 8.2% and 8.1%, posterior 4.9% and 7.3%, tobit 3.8% and 5.8%, detection 2.1% and 1.5%. Paired design, subject SD 2, partly missing proteins: rescue 7.7% before, 13.5% now, false discovery proportion 9.1% and 22.8%; rescue_empty 6.2% and detection 5.4%, unchanged.

# prolfquabenchmark 0.3.21

- `Calibration_simulation` compares three ways of entering missing values in `lm_impute` (prolfqua 1.29.0): the default rescue (LOD in every missing value of a rescued protein), `lm_impute_rescue_empty` (LOD only in groups without observations) and `lm_impute_detection` (LOD weighted by the detection probability), in the LOD and paired scenarios.
- Paired design, subject SD 2, partly missing proteins, true nulls with p < 0.05: rescue 7.7%, rescue_empty 6.2%, detection 5.3% (`lm` 6.0%); false discovery proportion at FDR 5% 9.1%, 4.2% and 3.9%, true discoveries 308, 340 and 342.
- LOD scenarios 2 x 4 and 3 x 4, true nulls with p < 0.05 over all proteins: rescue 4.4% and 4.0%, rescue_empty 5.3% and 4.6%, detection 1.4% and 1.1%; true discoveries 711 and 1395, 720 and 1413, 407 and 836. On partly missing proteins rescue_empty reaches 6.6% and 5.6% (rescue 5.1% and 4.6%): proteins rescued for too few residual df borrow a sigma that is too small at low intensity, where the residual sd of these scenarios rises.

# prolfquabenchmark 0.3.20

- `Calibration_simulation` scored with prolfqua 1.24.6, which no longer assigns the refits of the LOD rescue to the wrong proteins when the last refit fails. Only `rfit_impute` in the 3 x 4 LOD scenario changes: 3 fewer true nulls are rescued in the strata with an empty group (103 to 102 and 267 to 265), 95% interval coverage 87.3% to 87.2% and 88.4% to 88.3%; no rescued true null had p < 0.05 before or after.

# prolfquabenchmark 0.3.19

- Benchmark, missingness simulation and `Calibration_simulation` rescored with prolfqua 1.24.0. Only three paths change; the missingness simulation and all other methods give the same scores.
- `prolfqua_deqms_voom` (prolfqua 1.23.0 fits the vooma trend on proteins with a residual variance only): pAUC_10 of its p-values 83.3 to 86.0 over the six datasets (CPTAC_MaxQuant 76.8 to 83.8, IonStar_MaxQuant 71.3 to 76.0), true positives at FDR 5% up on all six (IonStar_FragPipe_protein 1114 to 1342). On SingleCell_DIANN its false discovery proportion rises from 25.3% to 36.1%, the level of `prolfqua_lm` (34.7%) and `prolfqua_limma` (34.5%). In `Calibration_simulation` (limma edge cases, partly missing proteins) true nulls with p < 0.05 go from 3.7% to 4.8% (`limma_voom` 3.9% to 5.0%).
- `prolfqua_lmer_nested` (prolfqua 1.22.0 reports lmerTest's Satterthwaite test without moderation): pAUC_10 81.3 to 81.4 over the four peptide-level datasets, SingleCell_DIANN false discovery proportion 29.8% to 27.0%. `Calibration_simulation`, peptides sharing a sample effect, true nulls with p < 0.05: share 0.5 8.6% to 5.3% (false discovery proportion 12.9% to 5.3%), share 0.8 8.3% to 4.9% (21.5% to 10.0%, from 643 to 30 discoveries).
- `Calibration_simulation`, topN aggregation (prolfqua 1.23.0 ranks peptides per protein and applies the log transform's zero rule to vsn): `topN_vsn_lm` on complete proteins 6.1% to 2.7% true nulls with p < 0.05, 95% interval coverage 92.6% to 97.2%.

# prolfquabenchmark 0.3.18

- Benchmark, missingness simulation and `Calibration_simulation` rescored with prolfqua 1.20.0, whose LOD rescue adds the spread of the LOD to the standard errors of imputed estimates. `prolfqua_lm_impute` at FDR 5%, false discovery proportion: IonStar_FragPipe_protein 17.4% to 1.6%, IonStar_MaxQuant_protein 27.5% to 1.8%, CPTAC_MaxQuant 18.2% to 0%, with 1229, 977 and 16 true positives (`prolfqua_lm` 1326, 1028, 16). pAUC_10 of its p-values falls from 80.4 to 72.8 over the six datasets, most on SingleCell_DIANN (92.6 to 67.8) and CPTAC_MaxQuant (79.4 to 68.9). Missingness simulation, mean pAUC_10: `prolfqua_lm_impute` 85.7 to 83.9, `prolfqua_lm_impute_posterior` 86.9 to 85.5, `prolfqua_lm_impute_tobit` 86.5 to 85.1, the detection modes 83.2-83.4 to 79.2-79.3.
- `Calibration_simulation`, true nulls with p < 0.05 in the LOD scenarios (2 x 4 and 3 x 4): `lm_impute` 8.0% and 7.0% to 4.4% and 4.0%, `limma_impute` 7.6% and 7.0% to 5.2% and 4.3%, `lm_impute_posterior` 7.8% and 8.1% to 5.5% and 4.6%, `lm_impute_tobit` 6.0% and 7.3% to 3.9% and 3.5%; the false discovery proportion at FDR 5% of `lm_impute` 11.2% and 8.6% to 3.8% and 3.6%. `rfit_impute` no longer tests fits below 2 residual degrees of freedom: 3x4 false discovery proportion 6.0% to 1.6%.

# prolfquabenchmark 0.3.17

- `Calibration_simulation` scored with prolfqua 1.19.0, whose group means average over every combination of the factor levels. Paired design, true nulls with p < 0.05 at subject SD 1 and 2: `lm` 13.1% and 36.7% to 5.4% and 6.3%, `deqms` 13.7% and 37.0% to 5.1% and 6.0%, 95% interval coverage of `lm` 86.7% and 63.2% to 94.7% and 93.7%. `lm_impute` falls from 15.3% and 38.9% to 7.6% and 9.1%: 5.2% and 6.4% on complete proteins, 12.3% and 14.5% on partly missing ones, which its LOD rescue refits. `limma` and the other scenarios do not change.

# prolfquabenchmark 0.3.16

- New vignette `Calibration_simulation` and pipeline rule `simulate_calibration`: nine simulated scenarios, one per problem of the prolfqua 1.17.1 review (paired designs, LOD rescue with 2 and 3 groups, nested peptide models with shared sample effects, topN aggregation, limma edge cases), 2000 proteins and 3 simulations each, with known fold changes. Per method and stratum (complete, partly missing, one group empty) it reports the true nulls with p < 0.05 and p < 0.01, the 95% interval coverage and the false discovery proportion at FDR 5%. `calibration_baseline.tsv` keeps the scores of prolfqua 1.18.0, before the fixes; the vignette shows it next to the current version.
- Baseline, prolfqua 1.18.0, true nulls with p < 0.05: paired design with subject SD 1 `lm` 13.1%, `lm_impute` 15.3%, `deqms` 13.7%, `limma` 5.4%; with subject SD 2 `lm` 36.7% (`limma` 6.4%); LOD 2x4 `lm_impute` 8.0% (FDP 11.2%), 3x4 7.0%; nested peptides with shared sample share 0.8 `lmer_nested` 8.3%, `ropeca_nested` 11.7%, `ropecaV2_nested` 5.1%. topN and the limma edge cases are near 5%.

# prolfquabenchmark 0.3.15

- `Benchmark_results`: the Summary tab has one tab per group of methods, **All contrasts (impute)** (the methods that compute every protein and contrast pair, also where a group has no observations) and **Any contrasts** (the others). Each group has the tabs Rank (pAUC_10 per dataset with mean and rank within the group, the best value of each column in bold), FDR 5% and FDR 10% (true and false positives and the false discovery proportion at that FDR), and the pAUC_10 and pAUC_5 tables with the contrasts computed. Dataset names in the table headers wrap at their underscores, so the tables fit the page.
- `benchmark_scores.tsv` has the new columns `TP_FDR_5`, `FP_FDR_5`, `TP_FDR_10` and `FP_FDR_10`: the true and false positives among the protein and contrast pairs with an FDR of at most 0.05 and 0.1.

# prolfquabenchmark 0.3.14

- The exported benchmark tables and the missingness simulation are rescored with prolfqua 1.17.1, whose LOD rescue no longer raises observed values below the LOD. Only the methods built on the rescue change: mean pAUC_10 over the datasets `prolfqua_lm_impute` 80.5 to 80.4 (-0.4 to +0.1 per dataset), `prolfqua_hurdle_nested` 84.3 to 84.2; in the simulation `prolfqua_lm_impute` gains 0.0 to 0.2 per scenario (mean 85.6 to 85.7). No rank in the Summary table changes, and the posterior and Tobit modes stay below the rescue on the IonStar datasets.

# prolfquabenchmark 0.3.13

- `Benchmark_results`: the Summary tab opens with one table of every method's pAUC_10 on each dataset, its mean over the datasets it ran on and its rank by that mean, with the best value of each column in bold. Rank 1 is `msqrob2_protein` (92.0, two protein tables only); of the methods run on all six datasets, `prolfqua_lm` and `prolfqua_rlm` lead (86.0) and `prolfqua_limpa` is last (74.4).

# prolfquabenchmark 0.3.12

- New method `prolfqua_lm_impute_posterior`: prolfqua's `lm_impute` with `lod_weight = "posterior"` (prolfqua >= 1.17.0), in the benchmark and in `Missingness_simulation`; `method_scales()` styles it next to `lm_impute`.
- Simulation, mean pAUC at 10% FPR over the 8 scenarios: `prolfqua_lm_impute_posterior` 86.9, `prolfqua_lm_impute_tobit` 86.5, `prolfqua_lm_impute` 85.6, `prolfqua_lm_impute_detection` 83.2, `prolfqua_limpa` 81.4. The posterior mode is above `prolfqua_lm_impute` in every scenario and highest with two or three samples that also lose at random (86.5, 85.8); the Tobit mode stays highest under intensity-dependent loss and with deeper samples; under random loss only the posterior mode reaches 93.3 (Tobit 89.3).
- The exported benchmark tables are rescored with prolfqua 1.17.0, which fixes the weighting of the detection modes for peptide-weighted proteins. Mean pAUC at 10% FPR over the six datasets: `prolfqua_lm_impute` 80.5, `prolfqua_lm_impute_posterior` 79.3, `prolfqua_lm_impute_tobit` 78.8 (was 79.1), `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_p0_sample` 78.2 (were 79.0). The posterior mode is above `prolfqua_lm_impute` on CPTAC_MaxQuant and SingleCell_DIANN and 1.3-3.3 below it on the four IonStar datasets.

# prolfquabenchmark 0.3.11

- New methods `prolfqua_lm_impute_detection_p0_sample` and `prolfqua_lm_impute_tobit`: prolfqua's `lm_impute` with `lod_weight = "detection_p0_sample"` and `"tobit"` (prolfqua >= 1.16.0); `prolfqua_lm_impute_detection_sample` is removed with its prolfqua mode. `method_scales()` styles the new methods next to `lm_impute`.
- `Missingness_simulation` compares `prolfqua_lm_impute`, its three detection modes and `prolfqua_limpa` and explains the Tobit value. `prolfqua_lm_impute_tobit` has the highest pAUC at 10% FPR in 6 of 8 scenarios: intensity-dependent loss (88.1), with one or two samples also losing at random (87.2, 85.9), and with one to three samples censored deeper (86.3, 86.4, 83.9); `prolfqua_lm_impute` with three samples losing at random (84.7 against 84.6), `prolfqua_lm_impute_detection` under random loss only (93.4 against 89.3 for the Tobit mode).
- The exported benchmark tables are rescored with prolfqua 1.16.0. Only the detection modes of `lm_impute` change: `prolfqua_lm_impute_detection` by at most 0.2 (the random-loss rate p0 of prolfqua 1.15.0). Mean pAUC at 10% FPR over the six datasets, proteins ranked by p-value: `prolfqua_lm_impute` 80.5, `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_p0_sample` 79.0, `prolfqua_lm_impute_tobit` 79.1; the Tobit mode ranks above `prolfqua_lm_impute` on CPTAC_MaxQuant and SingleCell_DIANN and 1.5-3.2 below it on the four IonStar datasets.

# prolfquabenchmark 0.3.10

- New vignette `Missingness_simulation`: `prolfqua_lm_impute`, `prolfqua_lm_impute_detection`, `prolfqua_lm_impute_detection_sample` and `prolfqua_limpa` on 3000 simulated proteins in 2 x 4 samples under 8 missingness scenarios (MNAR; MCAR; MNAR with 1-3 samples that also lose 20% at random; MNAR with 1-3 samples censored deeper), 5 simulations each, with a missingness heatmap per scenario and the weighting of the detection modes explained. The new pipeline rule `simulate_missingness` writes its tables, `inst/extdata/simulation_scores.tsv` and `simulation_missingness.tsv`. With prolfqua 1.15.0, `prolfqua_lm_impute` has the highest pAUC at 10% FPR in every scenario with intensity-dependent loss (81.6-86.8); the detection modes are highest only under pure random loss (93.4 against 91.2); `prolfqua_lm_impute_detection_sample` falls furthest when samples differ in depth (72.7 with three deeper samples).
- The config descriptions of `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_sample` name the weight as the missing rate above the random-loss rate (prolfqua 1.15.0).

# prolfquabenchmark 0.3.9

- The exported benchmark tables are rescored with prolfqua 1.14.0, whose lower default limit of detection (the 10% quantile of the groups seen least often, was their median) changes the methods that enter missing values at it. Mean pAUC at 10% FPR over the datasets: `prolfqua_lm_impute` 75.1 to 80.5, `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_sample` 73.8 to 78.9, `prolfqua_hurdle_nested` 79.3 to 84.3; on SingleCell_DIANN `lm_impute` goes from 79.2 to 92.9. All other methods are unchanged.

# prolfquabenchmark 0.3.8

- New dataset `SingleCell_DIANN`: the ProteoBench DIA single-cell module (Orbitrap Astral, 250 pg; yeast 10 pg in A, 50 pg in B, in a human background), DIA-NN 2.5.0 submission without match-between-runs, read with prolfquapp's DIA-NN reader. The report is downloaded from the ProteoBench server with a pinned MD5, the species of each protein group comes from the ProteoBench FASTA. Brought over from the identification-weights development branch, without identification confidences.
- `method_scales()` styles `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_sample` with the colour of `lm_impute`, own shapes and line types, next to `lm_impute`; with the 0.3.7 tables `Benchmark_results` stopped at "No style for method(s)".

# prolfquabenchmark 0.3.7

- New methods `prolfqua_lm_impute_detection` and `prolfqua_lm_impute_detection_sample`: prolfqua's `lm_impute` with `lod_weight = "detection"` and `"detection_sample"` (prolfqua >= 1.13.0), which enter every missing value at the limit of detection weighted by its detection probability.
- A method's prolfqua parameters go under `args` in `config/config.yaml` and reach `build_contrast_analysis()` in its method list; the score history of an earlier release skips the methods whose parameters that release does not take.
- The exported benchmark tables are rescored with prolfqua 1.13.0 and include the two detection modes; the scores of all other methods are unchanged. On the five spike-in datasets the detection modes rank below `lm_impute`'s default rescue in four (pAUC at 10 % FPR lower by 1.3-4.0) and above it on CPTAC.

# prolfquabenchmark 0.3.6

- The pipeline's prepare and timing scripts build their data with `build_lfqdata()` and `with_data()` when the installed prolfqua has them (1.12.0, whose data-changing methods return a new object), and with `setup_analysis()` and `set_data()` for the earlier releases of the score history.

# prolfquabenchmark 0.3.5

- Requires prolfqua >= 1.11.0. `make_benchmark()`, `ms_bench_add_scores()` and the benchmark scores default to prolfqua's fold-change column `estimate` (was `diff`). Contrast results with `estimate` or, from earlier prolfqua releases, `diff` are written as `log_fc`, so the score history still runs older releases; the pipeline uses the lowercase getters `get_aggregator()` and `get_stats()` when the installed prolfqua has them.

# prolfquabenchmark 0.3.4

- Requires prolfqua >= 1.10.0. The pipeline normalizes with `transform_lfqdata()` and fits the timed model with `build_model(method = "lm")` when the installed prolfqua has them, and keeps the former calls for earlier releases in the score history. From prolfqua 1.10.0 the step timings have no separate `contrasts_lm` row; `facade_lm` times the lm contrasts.
- Withdrawn: the identification-confidence and peptide-consistency benchmark work, the ProteoBench and MetaMorpheus datasets and the pAUC_5 views, all made after the 1.9.10 run, move to a separate development branch; scores are again those of prolfqua 1.9.10.
- `Benchmark_results` is a tabbed Quarto page in the FGCZ template: Overview (datasets), Methods (methods table, score definitions, report provenance, session info), Summary (pAUC_10 and pAUC_5 of every method on every dataset, sorted by the median) and Benchresults, one tab per dataset with Data, Scores, Pareto front, ROC and Calibration. Tables are interactive (DT). Content and scores are those of the previous page.
- `prolfqua_ropeca_impute_nested` and `prolfqua_ropecaV2_impute_nested` are out again: they ranked last or next to last on all three peptide datasets, and prolfqua 1.9.10 removed them. Their 1.9.9 scores stay in `score_history.tsv`; `Score_history` shows only the models of the latest release. prolfquabenchmark now requires prolfqua 1.9.10.
- New benchmark methods `prolfqua_rlm`, `prolfqua_ropeca_impute_nested` and `prolfqua_ropecaV2_impute_nested` (ROPECA on peptide models refit at the limit of detection, prolfqua 1.9.9); prolfquabenchmark now requires prolfqua 1.9.9.
- `Benchmark_results` plots pAUC_5 against the number of contrasts computed (protein and contrast pairs with a result, all contrasts together) instead of the proteins tested averaged over the contrasts; the Pareto front is the same. The same-pairs panels and `benchmark_same_pairs.tsv` give the front method's contrasts computed (column `contrasts`).
- Same pairs: a method may be on the Pareto front because it tests fewer, easier proteins. The new pipeline step `score_same_pairs` scores every method that tests all the pairs of a front method's protein and contrast pairs on exactly these pairs (`inst/extdata/benchmark_same_pairs.tsv`), and `Benchmark_results` shows them per dataset in a figure after the Pareto front: one panel per front method's set of contrasts, each with its own x axis, the methods scored on these contrasts on a dashed line. New exported functions `same_pairs_scores()`, `score_on_pairs()` and `pareto_optimal()`; the pairs come from prolfqua's `ContrastsComparison`, so prolfquabenchmark now requires prolfqua 1.9.8.
- Benchmark rerun with prolfqua 1.9.7 and its scores added to the score history. prolfqua 1.9.6 computes each protein's limma contrasts from its own observed samples: `prolfqua_limma`, `prolfqua_deqms_voom`, `prolfqua_limpa` and `prolfqua_limpa_nested` score higher (pAUC_5 on IonStar MaxQuant: limma 63.9 to 69.2, deqms_voom 57.9 to 64.5, limpa 60.0 to 67.0), and the vooma methods test more proteins; the other methods are unchanged.
- The documentation site is built with altdoc (`make site`, GitHub workflow `altdoc.yml`) instead of pkgdown; the vignettes are at `https://prolfqua.github.io/prolfquabenchmark/vignettes/<name>.html` (formerly `articles/`). The vignettes read the benchmark tables of the installed package, so run `make install` after `make benchmark` before rendering them.
- `Benchmark_results` lists the methods once each (16 rows instead of one per dataset and method), with the number of datasets they ran on; the per-dataset rows and fit times are in the linked `benchmark_methods.tsv`.
- New `method_scales()`: ggplot2 colour, shape and line type scales by method, from prolfqua's `facade_styles.tsv` (colour of the facade's family in the prolfqua factory figure, shape and line type per facade) plus dark grey open shapes for MSstats, proDA and msqrob2. Both vignettes style every method plot with it.
- The benchmarks run in a Snakemake pipeline (`workflow/Snakefile`, `config/config.yaml`; `make benchmark`) instead of in the vignettes. Each dataset is one input file (IonStar MaxQuant peptides.txt and proteinGroups.txt, IonStar FragPipe MSstats.csv and combined_protein.tsv, CPTAC study 6 peptides.txt) and is prepared once, every method (prolfqua facades, MSstats, proDA, msqrob2) is fitted to every dataset that provides its input (peptides, proteins, the search software's protein table or MSstats' feature table; the external tools take only their own input, never the proteins prolfqua aggregated) and scored, and the results are exported to `inst/extdata`. Snakemake comes from a uv environment (`pyproject.toml`).
- New vignette `Benchmark_results`: per dataset its preprocessing steps (from `config/config.yaml`, exported as `benchmark_preprocessing.tsv`), the scores of every method with the number of contrasts it computed, ROC curves up to a false positive rate of 0.2, the partial AUC up to a false positive rate of 0.05 (`pAUC_5`, new column of `benchmark_scores.tsv`) against the number of proteins tested (as in ProteoBench, first in each section; points labelled with the method, ggrepel in Suggests; the Pareto front drawn) and the false discovery proportion against the nominal FDR. Every figure and table has a caption naming the metric, the axes, the encoding and the changed and unchanged proteins (new columns `positive` and `negative` of `benchmark_datasets.tsv`). Colour marks the model family of the prolfqua factory figure (linear models, limma, limpa, LOD imputation, peptide level, hurdle), point shape and line type the model within its family, and MSstats, proDA and msqrob2 are dark grey with open shapes; a method looks the same in every plot of both vignettes. The analysis vignettes `Benchmark_prolfqua`, `Benchmark_MSStats`, `Benchmark_proDA`, `Benchmark_msqrob2`, `Benchmark_hurdle` and `Benchmark_ropeca` and the studies `Benchmark_null_split`, `Benchmark_pipeline_demo`, `Benchmark_Model_IonStar_With2Factors` and `SqueezeVar_comparison` are removed.
- New vignette `Score_history` with the partial AUC (pAUC_10, all contrasts pooled) and step timings of each recorded prolfqua release: per dataset a captioned figure of pAUC_10 per release and model, then a table of each model's latest pAUC_10 with the change from its previous release (MSstats, proDA and msqrob2 at their latest run only), and figures of the elapsed time of the lm, limma, lm_impute and rlm facades and of transform, aggregate, lm fit and contrasts. Every other score, also per contrast, is in the linked `inst/extdata/score_history.tsv`. `make score-history` appends the pipeline's scores and timings for the installed prolfqua (`REPLACE=1` reruns a recorded version). The history starts with prolfqua 1.9.0, rerun with the pipeline: `make score-history-release V=1.9.0 PROLFQUA=f4dfb7f3 PROLFQUAPP=18914707` installs that release and the prolfquapp of its time into a library of their own (`inst/scripts/install_release.sh`), fits every prolfqua method whose facade the release has (all except `ropecaV2_nested`, 42 fits on the five datasets) and records the rows with the date of the prolfqua commit. Each tagged prolfqua release adds its block.
- The hurdle model is benchmarked as prolfqua's `hurdle_nested` facade (`prolfqua_hurdle_nested`); the hand-built variants `hurdle_binomial`, `hurdle_binomial_firth_unbound` and `hurdle_binomial_firth_df4` are dropped (Firth against plain binomial detection and msqrob2's combination rule changed the scores by less than 0.2 points; without the dispersion bound the ranking was worse). New method `msqrob2_protein`: msqrob2 without its detection model, fitted to the search software's protein table (MaxQuant LFQ intensities, FragPipe combined_protein.tsv).
- prolfqua models are named `prolfqua_<facade>`: `prolfqua_lm`, `prolfqua_lm_impute`, `prolfqua_limma`, `prolfqua_deqms`, `prolfqua_deqms_voom` and `prolfqua_limpa` on proteins, `prolfqua_lmer_nested`, `prolfqua_ropeca_nested`, `prolfqua_ropecaV2_nested`, `prolfqua_limpa_nested` and `prolfqua_hurdle_nested` on peptides; DEqMS and limpa are new. The former `prolfqua_lm` (`lm_missing`, now in prolfquatakeoutmissing) is dropped from the benchmark and the score history; prolfquabenchmark no longer uses prolfquatakeoutmissing.
- Each dataset and method has one name: the MaxQuant results formerly under `IonStar_MQ`, `IonStar_MQ_LFQ` and `IonStar_MQ_medpolish` are `IonStar_MaxQuant` (peptides.txt), `IonStar_MaxQuant_protein` (proteinGroups.txt LFQ intensities; proDA runs here only, proDA on the proteins prolfqua aggregated is dropped); MSstats on MaxQuant's evidence.txt, the only method on that file, is dropped, and the duplicate `limma` of the ROPECA benchmark is dropped (same model as `prolfqua_limma`).
- CPTAC is benchmarked again; its MaxQuant peptides come from Bioconductor `MsDataHub` (`cptac_a_b_peptides.txt()`, the file `msdata::quant()` provided before its deprecation).
- MSstats on FragPipe's MSstats.csv gets proteins with at least 2 peptides, like the other methods (it tested 1152 single-peptide proteins more), and its infinite fold changes (one condition without observations, no test) are no longer ranked.
- proDA results are reproducible: its fit draws random numbers, so it is now seeded; two unseeded fits of the same data differed by up to 1.3 in log fold change. msqrob2 results carry each protein's average intensity instead of one value per contrast, proDA results their average abundance, and CPTAC uses `_YEAST` as the negative pattern for every tool.
- Uses no prolfqua function that prolfqua 1.9.5 deprecates: the msqrob2 and hurdle vignettes and `tolong()` convert result tables with `tibble::as_tibble(rownames = )` instead of `prolfqua::matrix_to_tibble()`, and the paper supplement applies ROPECA with `ContrastsROPECA` and shows contrast weights with `Contrasts$get_linfct()`.
- The vignettes and the squeezeVar benchmark script no longer set an isotope label, which label-free prolfqua 1.9.5 removed.
- Requires prolfqua >= 1.9.5; the vignettes call its renamed functions and simulator arguments (`lfqdata_to_summarized_experiment()`, `n_proteins`).
- New vignette `Benchmark_null_split`: splits the runs of each IonStar dilution at random into two pseudo-groups and tests them against each other with `lm`, `limma` and `lm_impute` after no normalization, `robscale()` or human-subset `robscale_subset()`. It reports the share of p < 0.05 and p < 0.01, FDR hits, KS distance and p-value histograms over 20 splits, plus a split along the two run blocks. Both normalizations are calibrated; without normalization single splits are far off; the run-block split gives about 100 FDR hits per 1000 proteins.

- New vignette `Benchmark_ropeca` comparing prolfqua's `ropeca_nested` with the new `ropecaV2_nested`, `lmer_nested` and `limma`: on simulated proteins with correlated peptides and on the unchanged human proteins of IonStar it tabulates the share of p < 0.05 and p < 0.01 by number of peptides, and on IonStar it scores the E. coli vs human ranking (AUC, partial AUC, FDR vs FDP). Requires prolfqua >= 1.9.4.
- `Benchmark_hurdle` drops `firth_nested`, which prolfqua 1.9.3 removed, and its hurdle variants; the msqrob2-rule variant now combines `lm_impute` with `binomial_firth_nested` (`hurdle_binomial_firth_df4`). The calibration text keeps the `firth_nested` result: the share of unchanged proteins with detection p < 0.05 rose from 1.3% to 7.7% with the number of peptides.
- New vignette `Benchmark_hurdle` benchmarking prolfqua's hurdle contrasts (`ContrastsHurdleFacade`: `lm_impute` combined with `firth_nested`, `binomial_nested` or `binomial_firth_nested`) against `lm_impute` alone and msqrob2's hurdle model on the IonStar MaxQuant peptides. It also scores msqrob2's rule of combining the detection p-value for fully detected proteins too, and tabulates how often each detection model calls the unchanged human proteins significant, by number of peptides.
- The example datasets `data_benchmarkExample` and `data_test_confusion_matrix_scores` now ship with prolfquabenchmark (they were removed from prolfqua 1.9.0); load them with `prolfqua::prolfqua_data(<name>, package = "prolfquabenchmark")`.
- `SqueezeVar_comparison` no longer lists `lm_missing` among the prolfqua facades that feed variance moderation.

- New vignette `SqueezeVar_comparison` comparing variance moderation across `limma::squeezeVar()`, `msqrob2`, and
  `prolfqua::squeezeVarRob()`. It shows msqrob2 delegates to limma, and that `prolfqua::squeezeVarRob()` is limma's
  classic `fitFDist` plus a `min_df` filter — explaining why old MSqRob forked it (classic limma collapses to
  `df.prior = Inf` on fractional/low-df features). It documents that `prolfqua` reaches this regime through its `rlm` /
  `rfit`, `lmer_nested`, and imputation facades (fractional / low residual df; `firth` is not a consumer), and includes
  a benchmark (synthetic + real IonStar spike-in data) showing the former fork and modern `limma::squeezeVar()` give
  near-identical results — the evidence behind prolfqua migrating its moderation to `limma::squeezeVar()`.
- Began tracking user-visible changes in `NEWS.md`. For changes before this version, see the git history.
