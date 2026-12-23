# core alerts (definitions only; nothing is created by the repo)

Every request writes one JSON log line: `message="req"`, `severity` (INFO, WARNING for slow, ERROR for 5xx), `status`, `ms`, `slow`, `route`, `method`, `requestId`, `user` (an 8-character hash, never a name or e-mail), `env`, `sha`. The two filters live in code (`src/obs/alerts.ts`) and are tested against real lines (`test/obs.test.ts`).

## Logs Explorer queries (copy and paste)
5xx:
```
resource.type="cloud_run_revision" AND resource.labels.service_name="obolo-core-test" AND jsonPayload.message="req" AND jsonPayload.status>=500
```
slow (1500 ms or more; change `SLOW_REQUEST_MS` to tune):
```
resource.type="cloud_run_revision" AND resource.labels.service_name="obolo-core-test" AND jsonPayload.message="req" AND jsonPayload.slow=true
```
one user action across the web, core and the old API: search the `requestId` (the web sends `x-request-id`, core passes it on to the old API and returns it in every response header).

## When core-test exists (owner / ops, once)
1. Create two log-based counter metrics from the filters above: `core_5xx`, `core_slow` (Logging > Log-based metrics > Create metric > Counter).
2. Create two alert policies (Monitoring > Alerting): `core_5xx` above 3 in 5 minutes, `core_slow` above 20 in 10 minutes; notify the owner's e-mail.
3. `/health` is the uptime check target (on Cloud Run use `/health`: the front end reserves `/healthz`; the core answers both elsewhere): expects 200 and `"db":"ok"` (it returns 503 and `"db":"down"` when the database does not answer). It also shows `env` (`test` or `real`), `test` (true in the test environment), `devAuth` and `sha`.
