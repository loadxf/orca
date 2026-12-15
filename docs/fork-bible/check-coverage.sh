#!/usr/bin/env bash
# Run from the repo root: bash docs/fork-bible/check-coverage.sh
# Exit 0 only if every fork commit, merge and changed path is in the appendices,
# every non-merge commit is cited in a section file, and every non-merge commit is
# described in prose in its owning section (check-prose-coverage.py).
set -u
D=docs/fork-bible; rc=0; BASE=upstream/main
n=$(git log --no-merges --format=%h main ^$BASE | wc -l); m=$(git log --merges --format=%h main ^$BASE | wc -l); f=$(git diff --name-status -M $BASE...main | wc -l)
echo "non-merge=$n merges=$m paths=$f"
miss=0; for h in $(git log --no-merges --format=%h main ^$BASE); do grep -qF "\`$h\`" $D/appendix-a-commits.md || { echo "MISSING-A $h"; miss=$((miss+1)); }; done; echo "appendix A non-merge missing: $miss"; [ $miss -eq 0 ] || rc=1
miss=0; for h in $(git log --merges --format=%h main ^$BASE); do grep -qF "\`$h\`" $D/appendix-a-commits.md || { echo "MISSING-M $h"; miss=$((miss+1)); }; done; echo "appendix A merges missing: $miss"; [ $miss -eq 0 ] || rc=1
miss=0; while IFS= read -r p; do grep -qF "\`$p\`" $D/appendix-b-files.md || { echo "MISSING-B $p"; miss=$((miss+1)); }; done < <(git diff --name-status -M $BASE...main | awk -F'\t' '{print $NF}'); echo "appendix B paths missing: $miss"; [ $miss -eq 0 ] || rc=1
cat $D/[0-9][0-9]-*.md > "${TMPDIR:-/tmp}/fork-bible-sections.txt"
miss=0; for h in $(git log --no-merges --format=%h main ^$BASE); do grep -qF "$h" "${TMPDIR:-/tmp}/fork-bible-sections.txt" || { echo "UNCITED $h"; miss=$((miss+1)); }; done; echo "not cited in any section file: $miss"; [ $miss -eq 0 ] || rc=1
python3 $D/check-prose-coverage.py $D || rc=1
exit $rc
