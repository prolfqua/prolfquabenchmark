# CLAUDE.md — prolfquabenchmark

## Changelog

Record every change to this package's code or user-visible behaviour in `NEWS.md` at the repository root. Add a bullet
under the heading for the current `DESCRIPTION` version, creating a new version heading when a change opens one. Log the
user-visible effect, not the implementation detail, and match the existing format. Do not log changes that only touch
agent-instruction or repository meta files (`AGENTS.md`, `CLAUDE.md`, and similar) unless explicitly asked. `make
new-version` bumps the version, commits, and tags but does not write `NEWS.md`, so add the entry as part of the change
itself.

## Purpose

Benchmark of the prolfqua models against proDA and msqrob2 on spike-in datasets (IonStar, CPTAC, ProteoBench), each an
APB2 result read through apbCatalogR (`prolfquapp::LFQData_from_apb()`). A Snakemake pipeline (`workflow/Snakefile`,
`config/config.yaml`, scripts in `workflow/scripts`) runs the benchmark; the vignettes `Benchmark_results` and `Score_history` only read the tables it exports to `inst/extdata`, from the
installed package: run `make install` after `make benchmark` before rendering them.

## Build & Test

```bash
make check-fast          # R CMD check without vignettes (quick)
make install             # the pipeline loads the installed prolfquabenchmark
make benchmark J=4       # run the pipeline, export inst/extdata/benchmark_*.tsv
make benchmark-dry       # list the jobs
make score-history       # append scores and step timings of the installed prolfqua (REPLACE=1 to rerun a version; needs make sync-web)
make vignette V=Benchmark_results
make site                # altdoc site into docs/ (deployed by .github/workflows/altdoc.yml)
make sync-web            # viewer: npm ci in viewer/
make test-web            # viewer: tsc and tests
make serve-web           # viewer: dev server on results/viewer/data
make build-web           # viewer: viewer/dist with its tables, the whole site
```

## Viewer

- `viewer/` (TypeScript, Vite, Lit, Plotly, Tabulator, hyparquet; the stack and look of APB Studio's viewers: `src/shared/` and `app.css` follow its `viewer/src`) shows the pages of the `Benchmark_results` and `Score_history` vignettes
- It reads the Parquet tables of rule `viewer_tables` (`workflow/scripts/viewer_tables.py`, polars) in `results/viewer/data` (gitignored) and computes every score (`viewer/src/scoring`) from each dataset's contrasts, proteins and observed pairs, under the switches in its header bar (peptides per protein, contaminants scored); `viewer/tests/scoring.test.ts` holds it to the R reference scores of Plasma_DIANN under each switch setting
- The score history uses the same scoring, run by Node (`viewer/scripts/score-history.ts`, rule `score_history`)
- Simulations page: the missingness simulation's p-values (rule `simulate_missingness`), scored by `viewer/src/scoring/simulation.ts`, and the calibration counts (rule `simulate_calibration`) next to `inst/extdata/calibration_baseline.tsv` (prolfqua 1.18.0)
- Method colours, shapes and line types come from `workflow/scripts/method_styles.R` (prolfqua's facade styles; table `method_styles`)

- Add a method: an entry under `methods` in `config/config.yaml` with the `input` it needs; it runs on every dataset whose `inputs` contain all of them; a prolfqua facade needs no new script; prolfqua methods are named `prolfqua_<facade>`
- External tools on proteins (proDA, msqrob2_protein) fit the same `proteins` as the prolfqua protein models, so protein-level models are compared on identical input; on protein-level datasets these are the search software's protein table. msqrob2 aggregates the peptides itself
- Add a dataset: its APB2 result as `<inputs_dir>/<dataset>/result.parquet` (APB Studio's `prolfquabenchmark` workflow, or hand-made by `results/zenodo_benchmark/handmade.R` and `handmade.py`, staged by `stage.py`); an entry under `datasets` with its `inputs`, the fields `prepare.R` reads (`apb`), its `qvalue` filter and `normalization`. Every filter is an `LFQData` step, so the record (`results/prepared/<dataset>/record.json`) lists it; prepared data and contrasts are Parquet, no RDS
- Score history: TP and FDP at FDR 5%, 10% and 25% from prolfqua 1.33.4 on, the first version run on the APB2 inputs; a row per later prolfqua change that affects models, with `make score-history` on the installed prolfqua (it also records proDA and msqrob2). Earlier releases are not refitted
- A prolfqua change that can move a benchmark result gets a row in `inst/extdata/prolfqua_changes.tsv`: version, the anchor of its subsection in "Changes by version" of prolfqua's `LMImputeModels` vignette, one line, the benchmark methods it touches; `Score_history` lists its effect and links to the formulas, and lists moves no row explains
- One name per dataset and method, used in the results, the exported tables and the score history; never a second label for the same input
- Python dependencies (snakemake) in the uv environment (`pyproject.toml`, `uv.lock`); R packages are the installed ones, declared in `DESCRIPTION`

## Dependency Management

DESCRIPTION is the single source of truth for all dependencies. If a package is missing, add it to `DESCRIPTION` in the appropriate field instead of relying on ad hoc local installs.

- **Imports:** packages used in vignettes and R code (prolfqua, tidyverse, QFeatures, etc.)
- **Suggests:** dev tooling (devtools, roxygen2, covr, lintr, etc.)
- **Remotes:** non-CRAN packages (prolfqua from GitHub, prolfquadata from GitLab)

Use the normal user / system R libraries for this workspace; `renv` autoload is disabled.

## Key Notes

- The analyses live in `workflow/scripts`; vignettes contain no analysis and render without data downloads
- prolfqua is on the `main` branch (specified in Remotes)
- The old `AnalysisTableAnnotation` class was merged into `AnalysisConfiguration` in prolfqua
