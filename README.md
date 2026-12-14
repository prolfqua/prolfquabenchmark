# prolfquabenchmark

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.18775961.svg)](https://doi.org/10.5281/zenodo.18775961)

Benchmark of differential expression methods for label-free proteomics — the **prolfqua** models, **proDA** and **msqrob2** — on spike-in datasets: IonStar (E. coli in human), CPTAC (UPS1 in yeast) and the ProteoBench modules (human, yeast, E. coli), with the scores of every later prolfqua change that affects models.

Rendered results: **https://prolfqua.github.io/prolfquabenchmark/**

- [Benchmark results](https://prolfqua.github.io/prolfquabenchmark/vignettes/Benchmark_results.html): current scores, ROC and FDP-vs-FDR curves per dataset and method
- [Benchmark scores across prolfqua releases](https://prolfqua.github.io/prolfquabenchmark/vignettes/Score_history.html): TP and FDP at FDR 5%, 10% and 25% per prolfqua change, step timings per version

## The benchmark pipeline

A Snakemake pipeline in this repository runs the benchmark; the vignettes only show its results.

- `config/config.yaml`: the datasets (their APB2 result and how to read it, the inputs they provide, filters, normalization, contrasts, ground truth) and the methods (tool, the inputs they need, level); every method runs on every dataset that provides its inputs
- `workflow/Snakefile`, `workflow/scripts/`: prepare each dataset once, fit every method, score, export to `inst/extdata`
- Uses the installed R packages (prolfqua, prolfquapp with apbCatalogR, and the Suggests of `DESCRIPTION`); Snakemake comes from the uv environment of `pyproject.toml`

```bash
make install            # the pipeline loads the installed prolfquabenchmark
make benchmark J=4      # run the pipeline, export inst/extdata/benchmark_*.tsv
make benchmark-dry      # list the jobs
make score-history      # append the scores and step timings of the installed prolfqua to the history
```

A method is added in `config/config.yaml` (a prolfqua facade needs no new code); a dataset needs its APB2 result in the inputs folder and an entry in `config/config.yaml`; `workflow/scripts/prepare.R` prepares every dataset.

The source of the prolfqua article (`paper.Rmd`) and its supplement moved to [prolfquarticle2023](https://github.com/prolfqua/prolfquarticle2023).

## Installation

```r
remotes::install_github("prolfqua/prolfquabenchmark", dependencies = TRUE)
```
