/**
 * Alert definitions as code (nothing here creates anything in the cloud: M1 rule "no cloud changes"). The owner / ops person turns these two
 * filters into log-based metrics and alert policies when core-test is provisioned (apps/core/ops/ALERTS.md has the exact steps).
 * Every request writes one JSON line (app.ts onResponse): message "req", severity ERROR for 5xx, WARNING for slow, plus `status`, `ms`,
 * `route`, `requestId`. test/obs.test.ts checks that a real 5xx and a real slow request match these definitions.
 */
export const CORE_SERVICE = 'obolo-core-test';
const base = (service: string) => `resource.type="cloud_run_revision" AND resource.labels.service_name="${service}" AND jsonPayload.message="req"`;

/** any 5xx answer */
export const filter5xx = (service = CORE_SERVICE): string => `${base(service)} AND jsonPayload.status>=500`;
/** any request slower than SLOW_REQUEST_MS (default 1500 ms) */
export const filterSlow = (service = CORE_SERVICE): string => `${base(service)} AND jsonPayload.slow=true`;

/** the nightly ledger check found a problem (src/money/check.ts logs this message at ERROR; the same fact is also an `events` row of type ledger.check_failed) */
export const filterLedgerCheckFailed = (service = CORE_SERVICE): string => `resource.type="cloud_run_revision" AND resource.labels.service_name="${service}" AND jsonPayload.message="ledger.check_failed"`;

/** how the policies are meant to be set: count of matching lines per window */
export const ALERT_POLICIES = [
  { name: 'core-5xx', filter: 'filter5xx', condition: 'more than 3 lines in 5 minutes', severity: 'critical' },
  { name: 'core-ledger-check', filter: 'filterLedgerCheckFailed', condition: 'any line', severity: 'critical' },
  { name: 'core-slow', filter: 'filterSlow', condition: 'more than 20 lines in 10 minutes', severity: 'warning' },
] as const;
