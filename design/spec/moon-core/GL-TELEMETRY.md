# GL telemetry: how many real devices cannot open 3D

Status: built (core route + web sink + tests). Needs **Deploy core real** before the web sink does anything useful. Owner decision: receive the failure records; lightest design; cost ¥0.

## 1. What it is

The 3D screens (the temple start first) count four failures, plus one success, in the browser (`apps/web/lib/gl/report.ts`):

| event | meaning | reason |
|---|---|---|
| `gl_unsupported` | the capability check said no (WebGL2 and MAX_TEXTURE_SIZE >= 2048) | `no_canvas` `no_webgl` `no_webgl2` `small_texture` |
| `gl_init_fail` | the 3D world threw while starting | `world_throw` |
| `gl_context_lost` | the WebGL context was lost | `n1` (restarts once) / `n2` (ends in the notice) |
| `gl_asset_fail` | a needed file failed 3 times | `asset` |
| `gl_ok` | the 3D screen came up (the **denominator**) | `ok` |

`lib/gl/beacon.ts` is the default sink of `reportGl`: it posts each event to the core with `navigator.sendBeacon` (fallback `fetch` with `keepalive`), as `text/plain` (a "simple" request: no CORS preflight). The core (`apps/core/src/telemetry/gl.ts`) validates it with zod and writes **one structured log line** (`message: "gl_telemetry"`, the fields under `gl`) to stdout, which Cloud Run ships to Cloud Logging. **No database table, no migration**, so nothing is added to the Deploy-core migration list.

`gl_ok` is sent by `reportGlOk(screen)` (exported from `lib/gl/report.ts`). **Follow-up (not done here, to avoid a merge clash with the temple-start work):** call `reportGlOk('templestart')` once in `TempleStart.tsx` right after the 3D scene has started without error. Without it the failure share has no denominator (the query then only counts failures).

## 2. What is sent (and what never is)

Fields (the schema is strict: any other field is a 400): `v` (1), `event`, `reason`, `screen` (the screen's short name), `ua` (a FAMILY: `ios_safari` `ios_other` `android_chrome` `android_other` `desktop_chrome` `desktop_safari` `desktop_firefox` `desktop_other` `unknown`), `major` (browser major version; iOS: the OS major), `webgl1` / `webgl2` (flags), `maxTex` (MAX_TEXTURE_SIZE), `renderer` (GPU name, cleaned: letters, digits and `() . , : _ / + -` only, e-mail / url / 8+ digit runs removed, at most 120 characters, cleaned again by the core), `build` (web build id: `NEXT_PUBLIC_BUILD_SHA`, else Vercel's `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`, else `unknown`), `sid` (random per browser tab session, kept in sessionStorage only to dedupe; links the events of one visit and nothing else).

Never: user id, name, e-mail, birth, cookies, auth header, full user agent, URL, referrer, timing, IP. The core does not log the client address (the per-request `req` line has none); it uses the address only for the rate limit, as a salted hash (random salt per process, in memory, one minute). The platform (Cloud Run / Google front end) keeps its own request logs as it does for every request: that is outside this feature. Works for logged-out users (no login, no cookie).

## 3. Limits (a flood or a broken client costs a bounded amount)

* Browser: at most 6 events per page load; each (event, reason, screen) once per tab session; failures are silent and never retried; never blocks the UI; off when the build has no `NEXT_PUBLIC_CORE_URL`.
* Core: body at most 2048 bytes (413 above); `GL_TELEMETRY_PER_MINUTE` (default 20) per client address and `GL_TELEMETRY_GLOBAL_PER_MINUTE` (default 1200) for the whole service, then 429. Answer is 204 with no body.

## 4. Reading the numbers (after release)

* Raw lines: Cloud Logging filter
  `resource.type="cloud_run_revision" AND resource.labels.service_name:"obolo-core" AND jsonPayload.message="gl_telemetry"`
  (add `AND jsonPayload.gl.event!="gl_ok"` for failures only; `AND jsonPayload.gl.ua:"ios_"` for iPhone / iPad). To see it in the `Cloud logs` workflow, put that line in `scripts/cloud-logs/query.txt`.
* Share per day and device class: `scripts/cloud-logs/gl-summary.sh [freshness=7d]` (gcloud + jq). It prints `day  device  sessions  failed  share`, where sessions = distinct `sid`, failed = distinct `sid` with a blocking failure (`gl_unsupported`, `gl_init_fail`, `gl_asset_fail`, or `gl_context_lost` with `n2`). Example: 
  `2026-12-30  ios  2  1  50%`.
* The GPU names of the failing devices: the same filter with `jsonPayload.gl.event!="gl_ok"`, read `jsonPayload.gl.renderer`, `.major`, `.maxTex`.

## 5. Release checklist

1. **Deploy core real** first (the web sink posts to the core; without the route it gets a 404 and silently drops). No migration is involved.
2. Release the web.
3. After release (a day, then a week): run the filter / `gl-summary.sh` above and note the failure share per device class in the release notes; decide with the owner whether a non-3D path is needed.
4. If the lines are not in Cloud Logging, check that the core logs at `LOG_LEVEL` info or lower (the line is INFO).

## 6. If logging proves unsuitable (proposal only, NOT built)

If Cloud Logging cannot answer (sampling, retention shorter than the study), a table `gl_events(day date, ua text, event text, reason text, major int, webgl2 bool, max_tex int, renderer text, build text, n int)` with an upsert counter per day would replace the log line. It would need a migration and the Deploy-core migration list, so it is deliberately not part of this change.

## 7. Privacy and the lawyer

See `LEGAL-TODO-JA.md` (弁護士 item 9): the fields above are a device description, not personal data by our design, but whether the GPU name, the browser major version and the per-tab random id count as information that needs a notice in the privacy policy, and where the policy should mention it, is for the lawyer. No legal conclusion is claimed here.
