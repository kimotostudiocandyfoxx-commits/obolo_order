#!/usr/bin/env bash
# Share of visits that could NOT open 3D, per day and device class, from the gl_telemetry log lines of the core
# (design/spec/moon-core/GL-TELEMETRY.md). Needs gcloud (logged in) and jq.
#   scripts/cloud-logs/gl-summary.sh [freshness, default 7d] [service-name substring, default obolo-core]
# Output: day, device (ios|android|desktop|unknown), sessions (distinct sid), failed (distinct sid with a blocking failure), share = failed / sessions.
# A blocking failure = gl_unsupported, gl_init_fail, gl_asset_fail, or gl_context_lost with reason n2 (the second loss ends in the notice).
# gl_ok (the 3D screen came up) is the denominator together with the failures; a visit with neither never reached the check and is not counted.
set -euo pipefail
FRESH="${1:-7d}"
SVC="${2:-obolo-core}"
FILTER="resource.type=\"cloud_run_revision\" AND resource.labels.service_name:\"${SVC}\" AND jsonPayload.message=\"gl_telemetry\""
gcloud logging read "$FILTER" --freshness="$FRESH" --limit=100000 --format=json | "$(dirname "$0")/gl-summary.jq.sh"
