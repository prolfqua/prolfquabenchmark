# prolfquabenchmark

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.18775961.svg)](https://doi.org/10.5281/zenodo.18775961)

Benchmark of differential expression methods for label-free proteomics (the **prolfqua** models, **proDA** and **msqrob2**) on spike-in datasets: IonStar (E. coli in human), CPTAC (UPS1 in yeast) and the ProteoBench modules (human, yeast, E. coli), with the scores of every later prolfqua change that affects models.

A Snakemake pipeline fits every method to every dataset; a TypeScript viewer computes the scores from the methods' contrasts and shows them: <https://prolfqua.github.io/prolfquabenchmark/>.

## Pipeline

- `config/config.yaml`: the datasets (their APB2 result and how to read it, the inputs they provide, filters, normalization, contrasts, ground truth) and the methods (tool, the inputs they need, level); every method runs on every dataset that provides its inputs
- `workflow/Snakefile`, `workflow/scripts/`: prepare each dataset once, fit every method, run the simulations, write the viewer's tables to `results/viewer/data`
- R: the installed packages that `DESCRIPTION` declares (prolfqua, prolfquapp with apbCatalogR, proDA, msqrob2, ...); Python: the uv environment of `pyproject.toml`
- `tables/`: the score history across prolfqua versions, the prolfqua changes that can move a score, and the calibration baseline of prolfqua 1.18.0

```bash
make benchmark J=4      # run the pipeline
make benchmark-dry      # list the jobs
make score-history      # append the scores and step timings of the installed prolfqua to tables/score_history.tsv
```

A method is added in `config/config.yaml` (a prolfqua facade needs no new code); a dataset needs its APB2 result in the inputs folder and an entry in `config/config.yaml`.

## Viewer

`viewer/` (TypeScript, Vite, Lit, Plotly, Tabulator, hyparquet) reads the pipeline's tables and computes every score in the browser: AUC and partial AUC, true and false positives at an FDR of 5%, 10% and 25%, ROC and FDP curves, Pareto fronts, methods on the same protein and contrast pairs. Switches choose the proteins scored: at least 1 or 2 peptides, contaminants scored or not.

The site reads the tables from the latest version of the Zenodo results record, [10.5281/zenodo.25397177](https://doi.org/10.5281/zenodo.25397177); each approved run is one version. `make zenodo-draft` uploads `results/viewer/data` as a draft version, `make zenodo-publish` publishes it once the run is checked (with `make serve-web`, on the local tables).

```bash
make sync-web           # install the viewer's npm packages
make test-web           # type-check and test
make serve-web          # serve it on results/viewer/data
make build-web          # viewer/dist: the site; it reads the latest Zenodo version
make deploy-web         # build, then publish viewer/dist on GitHub Pages (branch gh-pages)
make zenodo-draft       # results/viewer/data as a draft version of the Zenodo results record
make zenodo-publish     # publish that draft: the site shows it
```

The source of the prolfqua article (`paper.Rmd`) and its supplement moved to [prolfquarticle2023](https://github.com/prolfqua/prolfquarticle2023).
