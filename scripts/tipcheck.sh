#!/usr/bin/env bash
# One command, a reliable verdict for the tip of a branch (default: the current branch's remote head):
#   scripts/tipcheck.sh [branch]        needs the GitHub CLI (`gh`), logged in
# It runs CI (install, build, every test, typecheck, web build: ci.yml) and Visual (screens, 6 behaviour shards, playthrough, one verdict job: visual.yml) on the tip and waits.
# A dispatched run for the SAME sha is reused, never started twice (push runs are not used: a newer push cancels a waiting one). Dispatched runs are not cancelled by newer pushes.
# Per workflow: GREEN (success) / RED (a job failed: its name and the failed step are printed) / NO VERDICT (cancelled, timed out or never finished: nothing failed, nothing is proven).
# Exit 0 = both green, 1 = at least one RED, 2 = no red but at least one NO VERDICT. Core CI (apps/core) runs by itself on every push that touches the core.
set -euo pipefail
REPO="${REPO:-kimotostudiocandyfoxx-commits/obolo_order}"
BR="${1:-$(git rev-parse --abbrev-ref HEAD)}"
SHA="$(gh api "repos/$REPO/commits/$BR" --jq .sha)"
echo "tip of $BR: ${SHA:0:8}"
find_run() { # newest dispatched run of $1 that is not cancelled/skipped, on this sha or created since $START (push runs are superseded by every newer push, so they are no verdict)
  gh api "repos/$REPO/actions/workflows/$1/runs?event=workflow_dispatch&branch=$BR&per_page=20" \
    --jq "[.workflow_runs[] | select(.conclusion != \"cancelled\" and .conclusion != \"skipped\") | select(.head_sha == \"$SHA\" or .created_at >= \"$START\")] | sort_by(.created_at) | reverse | .[0].id // empty"
}
START="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
for wf in ci.yml visual.yml; do
  [ -n "$(find_run "$wf")" ] || gh workflow run "$wf" --repo "$REPO" --ref "$BR" >/dev/null
done
sleep 15
red=0; none=0
for wf in ci.yml visual.yml; do
  id=""; for _ in 1 2 3 4 5 6; do id="$(find_run "$wf")"; [ -n "$id" ] && break; sleep 10; done
  [ -n "$id" ] || { echo "$wf: NO VERDICT (no run found)"; none=1; continue; }
  echo "$wf: https://github.com/$REPO/actions/runs/$id"
  gh run watch "$id" --repo "$REPO" >/dev/null 2>&1 || true
  concl="$(gh api "repos/$REPO/actions/runs/$id" --jq '.conclusion // "none"')"
  case "$concl" in
    success) echo "$wf: GREEN" ;;
    failure)
      echo "$wf: RED"; red=1
      gh api "repos/$REPO/actions/runs/$id/jobs?per_page=100" \
        --jq '.jobs[] | select(.conclusion=="failure") | "  job: \(.name)  failed step: \([.steps[]|select(.conclusion=="failure")|.name]|join(", "))"' ;;
    *) echo "$wf: NO VERDICT ($concl: cancelled / timed out, no test failed)"; none=1 ;;
  esac
done
[ $red -eq 1 ] && exit 1
[ $none -eq 1 ] && exit 2
exit 0
