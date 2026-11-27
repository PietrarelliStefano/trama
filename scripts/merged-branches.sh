#!/usr/bin/env bash
# Branches of GitHub whose content is already on main (docs/PIANO_CRITICITA.md, C8), to delete from GitHub
# (Stefano: Code › Branches, and Settings › General › «Automatically delete head branches»).
# The PRs are squash-merged, so `git branch --merged` does not see them. A branch counts as merged when its whole
# change is the change of one commit of main (same `git patch-id`: a squash merge), or when merging it into main
# changes nothing (`git merge-tree`, git 2.38 or later). Only reads; deletes nothing.
#   pnpm branches:merged
set -euo pipefail
git fetch --quiet --prune origin
main_tree="$(git rev-parse 'origin/main^{tree}')"
# The change of every commit of main, by patch-id.
main_ids="$(git log -p --no-merges origin/main | git patch-id --stable | cut -d' ' -f1 | sort -u)"
merged=0
open=0
while read -r ref; do
  name="${ref#origin/}"
  [ "$name" = "main" ] && continue
  base="$(git merge-base origin/main "$ref" || true)"
  id="$([ -n "$base" ] && git diff "$base" "$ref" | git patch-id --stable | cut -d' ' -f1 || true)"
  if { [ -n "$id" ] && grep -qx "$id" <<<"$main_ids"; } ||
    { tree="$(git merge-tree --write-tree origin/main "$ref" 2>/dev/null)" && [ "$tree" = "$main_tree" ]; }; then
    echo "unito     $name"
    merged=$((merged + 1))
  else
    open=$((open + 1))
  fi
done < <(git for-each-ref --format='%(refname:short)' refs/remotes/origin | grep -v '^origin$' | grep -v '/HEAD$')
echo "$merged rami già su main (da eliminare su GitHub), $open con modifiche non ancora su main"
