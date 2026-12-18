"""Write the tables the viewer reads, as Parquet, into <out_dir>; the viewer computes every score from them.

One flat folder, as a version of the Zenodo results record holds it (zenodo_results.py). Per dataset
(contrasts_<dataset>, proteins_<dataset>, observed_<dataset>): the contrasts of every method fitted to it, one table,
the methods in config order and each method's rows in the order of its fit (ties rank by that order); its proteins
(organism, number of peptides, contaminant flag; results/proteins/) and the protein and contrast pairs observed in a
compared group (results/observed/). Tables of the run: datasets (labels and patterns of the ground truth, from the
config), methods (tool version, level, input, fit time), method_styles, preprocessing, prolfqua_changes, the true
and false positives and step timings of the score history; the simulations: the p-values, jobs and missing cells of
the missingness simulation (results/simulation/), and the calibration counts of the current prolfqua next to those of
<tables>/calibration_baseline.tsv.

    python workflow/scripts/viewer_tables.py <config> <tables> <out_dir> <prolfquabenchmark version>
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import polars as pl
import yaml

RESULTS = Path("results")
EXTERNAL = r"^(msqrob2|proDA)"
CONTRAST_COLUMNS = ["protein_id", "contrast", "log_fc", "t_statistic", "p_value", "p_value_adjusted"]
# string columns that look like numbers
STRINGS = {
    "tool_version": pl.String,
    "prolfqua_version": pl.String,
    "prolfqua": pl.String,
    "version": pl.String,
    "date": pl.String,
}


def read_tsv(path: Path) -> pl.DataFrame:
    header = path.read_text().split("\n", 1)[0].split("\t")
    overrides = {name: dtype for name, dtype in STRINGS.items() if name in header}
    return pl.read_csv(
        path, separator="\t", null_values=["NA"], infer_schema_length=None, schema_overrides=overrides, quote_char=None
    )


def jobs(config: dict) -> list[tuple[str, str]]:
    """Every method on every dataset that provides all of its inputs, as the Snakefile runs them."""
    return [
        (dataset, method)
        for method, spec in config["methods"].items()
        for dataset, dataset_spec in config["datasets"].items()
        if set(spec["input"]) <= set(dataset_spec["inputs"])
    ]


def contrasts(dataset: str, methods: list[str]) -> pl.DataFrame:
    """The contrasts of every method of a dataset, in config order; protein, contrast and method dictionary-coded."""
    return pl.concat(
        pl.read_parquet(RESULTS / "contrasts" / dataset / method / "contrasts.parquet")
        .select(CONTRAST_COLUMNS)
        .with_columns(method=pl.lit(method))
        for method in methods
    ).select(
        pl.col("protein_id", "contrast", "method").cast(pl.Categorical),
        pl.col("log_fc", "t_statistic", "p_value", "p_value_adjusted").cast(pl.Float64),
    )


def methods_table(config: dict, run: list[tuple[str, str]]) -> pl.DataFrame:
    rows = []
    for dataset, method in run:
        metadata = yaml.safe_load((RESULTS / "contrasts" / dataset / method / "metadata.yaml").read_text())
        fit = pl.read_csv(RESULTS / "benchmarks" / dataset / f"{method}.tsv", separator="\t", null_values=["NA", "-"])
        rows.append(
            {
                "dataset": dataset,
                "method": method,
                "tool": config["methods"][method]["tool"],
                "tool_version": metadata["software_version"],
                "level": metadata["level"],
                "input": metadata["input"],
                "description": metadata["method_description"],
                "fit_seconds": round(float(fit["s"][0]), 1),
                "fit_max_rss_mb": None if fit["max_rss"][0] is None else round(float(fit["max_rss"][0])),
            }
        )
    return pl.DataFrame(rows, schema_overrides={"fit_max_rss_mb": pl.Float64})


def datasets_table(config: dict) -> pl.DataFrame:
    """The ground truth of each dataset: positive and negative label and organism pattern, the pattern of the positives
    expected to decrease, and the peptides a protein needs to be scored by default."""
    return pl.DataFrame(
        [
            {
                "dataset": name,
                "input_file": spec["input_file"],
                "description": spec["description"],
                "positive": spec["ground_truth"]["positive"]["label"],
                "positive_pattern": spec["ground_truth"]["positive"]["pattern"],
                "positive_down": spec["ground_truth"]["positive"].get("down"),
                "negative": spec["ground_truth"]["negative"]["label"],
                "negative_pattern": spec["ground_truth"]["negative"]["pattern"],
                "min_peptides": spec["ground_truth"].get("min_peptides", 0),
            }
            for name, spec in config["datasets"].items()
        ],
        schema_overrides={"positive_down": pl.String},
    )


def calibration(current: pl.DataFrame, baseline: pl.DataFrame) -> pl.DataFrame:
    """The calibration counts of the current prolfqua and, unless it is the baseline's version, of the baseline."""
    if set(current["prolfqua"]) == set(baseline["prolfqua"]):
        return current
    return pl.concat([baseline, current])


def version_key(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def history_hits(history: pl.DataFrame) -> pl.DataFrame:
    """True and false positives and FDP at each FDR cutoff per prolfqua version, all contrasts pooled.

    Methods removed from prolfqua (no row at the latest version) are left out; proDA and msqrob2 only at the latest
    version, their current performance.
    """
    latest = max(history["prolfqua_version"].unique().to_list(), key=version_key)
    current = history.filter(pl.col("prolfqua_version") == latest)["method"].unique()
    hits = (
        history.filter(
            (pl.col("contrast") == "all")
            & pl.col("metric").str.contains(r"^(TP|FP)_FDR_")
            & pl.col("method").is_in(current.implode())
        )
        .unique(["prolfqua_version", "dataset", "method", "metric"], keep="first", maintain_order=True)
        .with_columns(
            kind=pl.col("metric").str.extract(r"^(TP|FP)"),
            cutoff=pl.col("metric").str.extract(r"_FDR_(\d+)$").cast(pl.Int64),
            external=pl.col("method").str.contains(EXTERNAL),
        )
        .pivot("kind", index=["prolfqua_version", "date", "dataset", "method", "external", "cutoff"], values="value")
        .with_columns(FDP=100 * pl.col("FP") / pl.max_horizontal(pl.col("TP") + pl.col("FP"), pl.lit(1)))
    )
    hits = hits.filter(~pl.col("external") | (pl.col("prolfqua_version") == latest))
    order = sorted(hits["prolfqua_version"].unique().to_list(), key=version_key)
    return hits.with_columns(release=pl.col("prolfqua_version").replace_strict(order, range(len(order)))).sort(
        "release", "dataset", "method", "cutoff"
    )


def history_timings(history: pl.DataFrame) -> pl.DataFrame:
    """Seconds of each timed prolfqua step per version."""
    return history.filter(pl.col("metric") == "elapsed_s").select(
        "prolfqua_version", "date", "dataset", step="method", platform="tool_version", seconds="value"
    )


def main(config_file: Path, tables_dir: Path, out_dir: Path, version: str) -> None:
    config = yaml.safe_load(config_file.read_text())
    run = jobs(config)
    out_dir.mkdir(parents=True, exist_ok=True)
    for dataset in config["datasets"]:
        contrasts(dataset, [m for d, m in run if d == dataset]).write_parquet(
            out_dir / f"contrasts_{dataset}.parquet", compression="zstd"
        )
        for folder in ("proteins", "observed"):
            pl.read_parquet(RESULTS / folder / f"{dataset}.parquet").write_parquet(
                out_dir / f"{folder}_{dataset}.parquet"
            )
    history = read_tsv(tables_dir / "score_history.tsv")
    tables = {
        "datasets": datasets_table(config),
        "methods": methods_table(config, run),
        "method_styles": read_tsv(RESULTS / "method_styles.tsv"),
        "preprocessing": pl.DataFrame(
            [{"dataset": name, "step": step} for name, spec in config["datasets"].items() for step in spec["preprocessing"]]
        ),
        "prolfqua_changes": read_tsv(tables_dir / "prolfqua_changes.tsv"),
        "history_hits": history_hits(history),
        "history_timings": history_timings(history),
        "missingness_p_values": pl.read_parquet(RESULTS / "simulation" / "missingness_p_values.parquet").with_columns(
            pl.col("scenario", "method").cast(pl.Categorical)
        ),
        "missingness_jobs": pl.read_parquet(RESULTS / "simulation" / "missingness_jobs.parquet"),
        "missingness_cells": pl.read_parquet(RESULTS / "simulation" / "missingness_cells.parquet"),
        "calibration": calibration(
            read_tsv(RESULTS / "simulation" / "calibration_scores.tsv"), read_tsv(tables_dir / "calibration_baseline.tsv")
        ),
    }
    for name, table in tables.items():
        table.write_parquet(out_dir / f"{name}.parquet", compression="zstd")
    summary = {
        "prolfquabenchmark": version,
        "written": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "datasets": list(config["datasets"]),
        "tables": sorted(tables),
    }
    (out_dir / "run.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4])
