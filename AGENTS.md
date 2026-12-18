# CLAUDE.md — prolfquabenchmark

## Changelog

Record every change to the pipeline's or the viewer's code or user-visible behaviour in `CHANGELOG.md` at the repository root, under the heading for the current version (`version` in `pyproject.toml`), creating a new version heading when a change opens one. Log the user-visible effect, not the implementation detail, and match the existing format. Do not log changes that only touch agent-instruction or repository meta files (`AGENTS.md`, `CLAUDE.md`, and similar) unless explicitly asked.

## Purpose

Benchmark of the prolfqua models against proDA and msqrob2 on spike-in datasets (IonStar, CPTAC, ProteoBench), each an APB2 result read through apbCatalogR (`prolfquapp::LFQData_from_apb()`). Not an R package: a Snakemake pipeline (`workflow/Snakefile`, `config/config.yaml`, scripts in `workflow/scripts`) prepares the datasets, fits the methods, runs the simulations and writes the viewer's tables; the TypeScript viewer (`viewer/`) computes every score from them and shows it.

## Build & Test

```bash
make benchmark J=4       # run the pipeline
make benchmark-dry       # list the jobs
make score-history       # append scores and step timings of the installed prolfqua (REPLACE=1 to rerun a version; needs make sync-web)
make sync-web            # viewer: npm ci in viewer/
make test-web            # viewer: tsc and tests
make serve-web           # viewer: dev server on results/viewer/data
make build-web           # viewer: viewer/dist, the site (the app; it reads the tables from Zenodo)
make deploy-web          # viewer: build, then replace the gh-pages branch (GitHub Pages) with one commit of viewer/dist
make zenodo-draft        # results/viewer/data as a draft version of the Zenodo results record
make zenodo-publish      # publish that draft (ask first: it cannot be undone); the site then reads it
make lint                # lintr on workflow/
make format              # Air on workflow/
```

## Viewer

- `viewer/` (TypeScript, Vite, Lit, Plotly, Tabulator, hyparquet; the stack and look of APB Studio's viewers: `src/shared/` and `app.css` follow its `viewer/src`)
- It reads the Parquet tables of rule `viewer_tables` (`workflow/scripts/viewer_tables.py`, polars), one flat folder `results/viewer/data` (gitignored), and computes every score (`viewer/src/scoring`) from each dataset's contrasts, proteins and observed pairs, under the switches in its header bar (peptides per protein, contaminants scored); `viewer/tests/scoring.test.ts` holds it to R reference scores of Plasma_DIANN under each switch setting (computed by the former R scoring code, kept as fixtures)
- Where the tables come from: the dev server (`make serve-web`) reads `results/viewer/data`; the built site reads the latest published version of the Zenodo results record, whose concept record id is in `viewer/zenodo.json` (`workflow/scripts/zenodo_results.py`). Each approved run is one version: `make zenodo-draft`, the user checks the run on the dev server, then `make zenodo-publish`. No tables in git, gh-pages included
- The score history uses the same scoring, run by Node (`viewer/scripts/score-history.ts`, rule `score_history`)
- Simulations page: the missingness simulation's p-values (rule `simulate_missingness`), scored by `viewer/src/scoring/simulation.ts`, and the calibration counts (rule `simulate_calibration`) next to `tables/calibration_baseline.tsv` (prolfqua 1.18.0)
- Method colours, shapes and line types come from `workflow/scripts/method_styles.R` (prolfqua's facade styles; table `method_styles`)

## Pipeline

- Add a method: an entry under `methods` in `config/config.yaml` with the `input` it needs; it runs on every dataset whose `inputs` contain all of them; a prolfqua facade needs no new script; prolfqua methods are named `prolfqua_<facade>`
- External tools on proteins (proDA, msqrob2_protein) fit the same `proteins` as the prolfqua protein models, so protein-level models are compared on identical input; on protein-level datasets these are the search software's protein table. msqrob2 aggregates the peptides itself
- Add a dataset: its APB2 result as `<inputs_dir>/<dataset>/result.parquet` (APB Studio's `prolfquabenchmark` workflow, or hand-made by `results/zenodo_benchmark/handmade.R` and `handmade.py`, staged by `stage.py`); an entry under `datasets` with its `inputs`, the fields `prepare.R` reads (`apb`), its `qvalue` filter, `normalization` and `ground_truth`. Every filter is an `LFQData` step, so the record (`results/prepared/<dataset>/record.json`) lists it; prepared data and contrasts are Parquet, no RDS
- Score history (`tables/score_history.tsv`): the scores from prolfqua 1.33.5 on, the first version run on the APB2 inputs; a row per later prolfqua change that affects models, with `make score-history` on the installed prolfqua (it also records proDA and msqrob2). Earlier releases are not refitted
- A prolfqua change that can move a benchmark result gets a row in `tables/prolfqua_changes.tsv`: version, the anchor of its subsection in "Changes by version" of prolfqua's `LMImputeModels` vignette, one line, the benchmark methods it touches; the viewer's Score history page lists it
- One name per dataset and method, used in the results, the viewer's tables and the score history; never a second label for the same input
- Each rule's `params` carry the version and build time of the R packages it uses, so reinstalling a package reruns only the jobs that use it; `config/config.yaml` and `workflow/scripts/common.R` are inputs of every fit, so editing them reruns all fits: after a change that cannot move a result (a comment), check `make benchmark-dry` and mark the fits up to date with `snakemake --touch` on their outputs

## Dependencies

- R: the installed packages of the normal user library, declared in `DESCRIPTION` (a dependency manifest: `Imports` the packages the scripts load directly or through the configured prolfqua facades, `Remotes` the GitHub ones); add a missing package there instead of installing it ad hoc
- Python (snakemake, polars): the uv environment (`pyproject.toml`, `uv.lock`)
- Viewer: `viewer/package.json`, `viewer/package-lock.json`
- prolfqua is on the `main` branch (specified in Remotes)
