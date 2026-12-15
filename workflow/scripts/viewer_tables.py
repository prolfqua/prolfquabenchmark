"""Write the tables the viewer reads, as Parquet, into <out_dir>.

The benchmark tables come from <extdata> (written by export.R and update_score_history.R); this script adds what the
viewer shows but does not compute: the coverage groups of the summary, the rank by mean pAUC_10 within each group, the
Pareto front of each dataset and ranking score, and the true and false positives of the score history.

    python workflow/scripts/viewer_tables.py <extdata> <out_dir> <prolfquabenchmark version>
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import polars as pl

# A method computes every protein and contrast pair if, on every dataset it ran on, it computes at least this share
# of the pairs with an observed value in at least one of the two compared groups
ALL_CONTRASTS_COVERAGE = 0.995
GROUPS = ("All contrasts (impute)", "Any contrasts")
EXTERNAL = r"^(msqrob2|proDA)"
COPIED = {
    "scores": "benchmark_scores.tsv",
    "curves": "benchmark_curves.tsv",
    "methods": "benchmark_methods.tsv",
    "method_styles": "benchmark_method_styles.tsv",
    "datasets": "benchmark_datasets.tsv",
    "preprocessing": "benchmark_preprocessing.tsv",
    "same_pairs": "benchmark_same_pairs.tsv",
    "added_pairs": "benchmark_added_pairs.tsv",
    "prolfqua_changes": "prolfqua_changes.tsv",
}
# string columns that look like numbers
STRINGS = {"tool_version": pl.String, "prolfqua_version": pl.String, "version": pl.String, "date": pl.String}


def read_tsv(path: Path) -> pl.DataFrame:
    header = path.read_text().split("\n", 1)[0].split("\t")
    overrides = {name: dtype for name, dtype in STRINGS.items() if name in header}
    return pl.read_csv(
        path, separator="\t", null_values=["NA"], infer_schema_length=None, schema_overrides=overrides, quote_char=None
    )


def pooled(scores: pl.DataFrame) -> pl.DataFrame:
    """All contrasts of a dataset pooled, ranking by the p-value signed by the fold change."""
    return scores.filter((pl.col("contrast") == "all") & (pl.col("score") == "scaled.p_value"))


def coverage(scores: pl.DataFrame, datasets: pl.DataFrame) -> pl.DataFrame:
    """Whether each method computes every protein and contrast pair with an observed value, on every dataset."""
    return (
        pooled(scores)
        .join(datasets.select("dataset", "n_observed"), on="dataset")
        .group_by("model_name")
        .agg((pl.col("n_total") / pl.col("n_observed") >= ALL_CONTRASTS_COVERAGE).all().alias("all_contrasts"))
        .sort("model_name")
    )


def summary_rank(scores: pl.DataFrame, groups: pl.DataFrame) -> pl.DataFrame:
    """pAUC_10 mean over the datasets each method ran on, and its rank within each group of methods."""
    means = pooled(scores).group_by("model_name").agg(pl.col("pAUC_10").mean().alias("mean_pAUC_10"))
    members = {
        GROUPS[0]: groups.filter(pl.col("all_contrasts"))["model_name"],
        GROUPS[1]: groups["model_name"],
    }
    return pl.concat(
        means.filter(pl.col("model_name").is_in(methods.implode()))
        .with_columns(
            group=pl.lit(group),
            rank=pl.col("mean_pAUC_10").rank(method="min", descending=True).cast(pl.Int64),
        )
        .sort("rank", "model_name")
        for group, methods in members.items()
    ).select("group", "rank", method="model_name", mean_pAUC_10="mean_pAUC_10")


def pareto(scores: pl.DataFrame) -> pl.DataFrame:
    """pAUC_5 and contrasts computed of every method; on_front: no other method has both higher."""
    points = scores.filter(pl.col("contrast") == "all").select(
        "dataset", "score", method="model_name", pAUC_5="pAUC_5", contrasts="n_total"
    )
    other = points.select("dataset", "score", x="pAUC_5", y="contrasts")
    beaten = (
        points.join(other, on=["dataset", "score"])
        .filter(
            (pl.col("x") >= pl.col("pAUC_5"))
            & (pl.col("y") >= pl.col("contrasts"))
            & ((pl.col("x") > pl.col("pAUC_5")) | (pl.col("y") > pl.col("contrasts")))
        )
        .select("dataset", "score", "method")
        .unique()
    )
    return points.join(beaten, on=["dataset", "score", "method"], how="anti").select(
        "dataset", "score", "method", on_front=pl.lit(True)
    ).join(points, on=["dataset", "score", "method"], how="right").with_columns(
        pl.col("on_front").fill_null(False)
    ).select("dataset", "score", "method", "pAUC_5", "contrasts", "on_front").sort("dataset", "score", "method")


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


def main(extdata: Path, out_dir: Path, version: str) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    tables = {name: read_tsv(extdata / file) for name, file in COPIED.items()}
    history = read_tsv(extdata / "score_history.tsv")
    groups = coverage(tables["scores"], tables["datasets"])
    tables |= {
        "coverage": groups,
        "summary_rank": summary_rank(tables["scores"], groups),
        "pareto": pareto(tables["scores"]),
        "history_hits": history_hits(history),
        "history_timings": history_timings(history),
    }
    for name, table in tables.items():
        table.write_parquet(out_dir / f"{name}.parquet")
    run = {
        "prolfquabenchmark": version,
        "written": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "tables": sorted(tables),
    }
    (out_dir / "run.json").write_text(json.dumps(run, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
