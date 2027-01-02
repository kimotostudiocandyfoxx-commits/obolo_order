#!/usr/bin/env bash
# One command, a reliable green / red verdict for the tip of a branch (default: the current branch's remote head):
#   scripts/tipcheck.sh [branch]        needs the GitHub CLI (`gh`), logged in
# It dispatches CI (install, build, every test, typecheck, web build: .github/workflows/ci.yml) and Visual (the screen tests: visual.yml) on that branch and waits for both. A dispatched run
# is never cancelled by a newer push (ci.yml has no concurrency group; visual.yml cancels only pull-request runs). Exit 0 = both green, 1 = red (the failing run's URL is printed), 2 = no answer.
# Core CI (apps/core) runs by itself on every push that touches the core and needs no dispatch.
set -euo pipefail
REPO="${REPO:-kimotostudiocandyfoxx-commits/obolo_order}"
BR="${1:-$(git rev-parse --abbrev-ref HEAD)}"
SHA="$(gh api "repos/$REPO/commits/$BR" --jq .sha)"
echo "tip of $BR: ${SHA:0:8}"
for wf in ci.yml visual.yml; do gh workflow run "$wf" --repo "$REPO" --ref "$BR" >/dev/null; done
sleep 15
red=0
for wf in ci.yml visual.yml; do
  id="$(gh api "repos/$REPO/actions/workflows/$wf/runs?event=workflow_dispatch&branch=$BR&per_page=1" --jq '.workflow_runs[0].id')"
  [ -n "$id" ] || { echo "$wf: no run found"; exit 2; }
  echo "$wf: https://github.com/$REPO/actions/runs/$id"
  gh run watch "$id" --repo "$REPO" --exit-status >/dev/null 2>&1 && echo "$wf: GREEN" || { echo "$wf: RED"; red=1; }
done
exit $red
