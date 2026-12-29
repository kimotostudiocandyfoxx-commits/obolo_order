#!/usr/bin/env bash
# stdin: a JSON array of Cloud Logging entries with jsonPayload.gl (gl-summary.sh pipes into this; also runnable on a saved file for a test)
set -euo pipefail
jq -r '
  def blocking: .event == "gl_unsupported" or .event == "gl_init_fail" or .event == "gl_asset_fail" or (.event == "gl_context_lost" and .reason == "n2");
  [ .[] | select(.jsonPayload.gl != null) | { day: .timestamp[0:10], g: .jsonPayload.gl } ]
  | group_by([.day, (.g.ua | split("_")[0])])
  | map({ day: .[0].day, device: (.[0].g.ua | split("_")[0]),
          sessions: (map(.g.sid) | unique | length),
          failed: (map(select(.g | blocking) | .g.sid) | unique | length) })
  | (["day","device","sessions","failed","share"] | @tsv),
    (.[] | [.day, .device, .sessions, .failed, (if .sessions > 0 then (.failed / .sessions * 1000 | round / 10 | tostring + "%") else "-" end)] | @tsv)
'
