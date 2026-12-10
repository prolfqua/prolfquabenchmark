#!/usr/bin/env bash
# Runs `make score-history-release` for every version of inst/extdata/prolfqua_versions.tsv whose R/ changed and
# that the score history does not have yet (every such version with REPLACE=1), one after the other; the installed
# prolfqua is left out, `make score-history` records it with MSstats, proDA and msqrob2. After each run
# the release's src and lib are removed; its contrasts and scores stay in results/releases/<version>. A version that
# fails is logged and the next one runs. Progress: logs/score_history_releases.log.
#   inst/scripts/score_history_releases.sh [J] [REPLACE]
# Run from the prolfquabenchmark root, next to ../prolfqua and ../prolfquapp, with no other snakemake running here.
set -uo pipefail
jobs=${1:-4}
replace=${2:-}
log=logs/score_history_releases.log
mkdir -p logs
recorded=$(cut -f1 inst/extdata/score_history.tsv | sort -u)
installed=$(Rscript -e 'cat(as.character(packageVersion("prolfqua")))')
tail -n +2 inst/extdata/prolfqua_versions.tsv | while IFS=$'\t' read -r version commit date app changed; do
  [ "$changed" = TRUE ] && [ "$version" != "$installed" ] || continue
  if [ -z "$replace" ] && grep -qx "$version" <<< "$recorded"; then
    continue
  fi
  echo "$(date '+%F %T') $version ($commit, prolfquapp $app) start" >> "$log"
  if make score-history-release V="$version" PROLFQUA="$commit" PROLFQUAPP="$app" J="$jobs" \
    ${replace:+REPLACE=1} >> "$log" 2>&1; then
    echo "$(date '+%F %T') $version done" >> "$log"
  else
    echo "$(date '+%F %T') $version FAILED" >> "$log"
  fi
  rm -rf "results/releases/$version/src" "results/releases/$version/lib"
done
