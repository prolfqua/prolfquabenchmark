#!/usr/bin/env bash
# Writes the prolfqua versions the score history covers to inst/extdata/prolfqua_versions.tsv: every version on the
# first-parent history of ../prolfqua main from <first> on, with its last commit, that commit's date, the prolfquapp
# commit of that time (last commit on ../prolfquapp master before it) and whether R/ changed from the version before.
# Versions are ordered as released; a version that reappears later (1.99.0 between 1.10.0 and 1.10.1) is left out.
#   inst/scripts/prolfqua_versions.sh <first version, e.g. 1.13.0>
# Run from the prolfquabenchmark root, next to ../prolfqua and ../prolfquapp.
set -euo pipefail
first=$1
out=inst/extdata/prolfqua_versions.tsv
# newest first: version, commit, commit time; keep each version's newest commit
git -C ../prolfqua log --first-parent --format='%h %cI' main |
  while read -r commit time; do
    version=$(git -C ../prolfqua show "$commit:DESCRIPTION" | sed -n 's/^Version: //p')
    echo "$version $commit $time"
  done |
  awk '!seen[$1]++' |
  tail -r |
  awk -v first="$first" '$1 == first { on = 1 } on' |
  awk '{ split($1, v, "."); key = v[1] * 1e6 + v[2] * 1e3 + v[3];
       if (key > last) { print; last = key } }' > "$out.tmp"
{
  printf 'version\tprolfqua_commit\tdate\tprolfquapp_commit\tr_changed\n'
  previous=""
  while read -r version commit time; do
    app=$(git -C ../prolfquapp log -1 --format=%h --before="$time" master)
    changed=TRUE
    if [ -n "$previous" ] && git -C ../prolfqua diff --quiet "$previous" "$commit" -- R/; then
      changed=FALSE
    fi
    printf '%s\t%s\t%s\t%s\t%s\n' "$version" "$commit" "${time%%T*}" "$app" "$changed"
    previous=$commit
  done < "$out.tmp"
} > "$out"
rm "$out.tmp"
echo "$(($(wc -l < "$out") - 1)) versions in $out"
