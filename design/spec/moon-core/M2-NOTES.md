# M2 notes: mana ledger, making cost, Moon create, storage fee (2026-12-20)

Built in `apps/core` and `packages/core-types` (migration `0003_money.sql`; `0002` belongs to chat). Nothing here deploys, schedules, takes real money or touches `apps/api`, the shipped screens or the story code. All numbers marked **PLACEHOLDER** are for the owner to confirm (list at the end).

## 1. What exists

| Area | Where | In one line |
|---|---|---|
| Ledger | `src/money/ledger.ts` | ONE append-only, hash-chained ledger. `postTx` is the only place money moves: it locks accounts in id order, checks the idempotency key, requires each unit to sum to zero, refuses a negative balance, appends entries (seq + hash per account). |
| Mana | `src/money/mana.ts` | buckets `monthly` and `gem`, spend order monthly then gem, grant, refund, monthly reset (`expiry_reset`). Integer tenths. User <-> platform only: mana never moves between users. |
| Making cost | `src/money/formulas.ts`, `modelCosts.ts`, `making.ts` | quote, charge, complete, refund; cost table in config. |
| Storage fee | `src/money/storage.ts`, `renewal.ts` | daily snapshot function, period bill, debt and 30-day grace record, no deletion code. |
| Renewal | `src/money/renewal.ts` | `renewSubscription(...)`: the function the later payment code calls (fee first, reset, grant). |
| Earnings | `src/money/earnings.ts` | yen in hundredths: pure `planSale`, `planSellerLeaves`, `splitEarnings`, `payableYen`, plus two executors `postSale`, `postSellerLeavesRefund` (no endpoint; M4 calls them). |
| Ledger check | `src/money/check.ts` | `verifyLedger`, `runNightlyLedgerCheck` (a function; nothing schedules it). |
| Media | `src/media/*` | register, probe interface (`MediaBackend`), preset validation (pure), fake backend, stored once per (owner, sha256). |
| Work create | `src/works/create.ts` | create (one row), post (once), unpost, own list. |
| Routes | `src/routes/*` | `registerMoneyRoutes` is called once from `app.ts`. |

Not built (on purpose): chat (MC agent), buying UI/endpoint, gem purchase, Stripe/KOMOJU, payouts (M4/M5), the real R2 adapter, a scheduler, the generators' no-charge route, a web adapter seam (it would have been more than a few lines; the old `?core=1` adapter is untouched).

## 2. API (all JSON, `Authorization: Bearer ...`, test env also `x-dev-user`)

| Method and path | Notes |
|---|---|
| `GET /v1/me/mana` | `{monthlyTenths, gemTenths, totalTenths, nextRenewalAt, storageDebtTenths, history[50]}` |
| `GET /v1/me/storage` | `{usedBytes, monthEstimateTenths, unitTenthsPerGb, gbBytes, debtTenths, state: ok/grace/grace_over, graceEndsAt}` (the Bluena one line) |
| `POST /v1/making/quote` `{model, units}` | `{priceTenths}`; no side effect |
| `POST /v1/making` `{model, units}` + `Idempotency-Key` (required) | charges now (monthly first, then gem); 201 first time, 200 on replay; 402 `MANA_SHORT` writes nothing; 409 `IDEMPOTENCY_CONFLICT` if the key was used for another making |
| `GET /v1/making/:id` | own job |
| `POST /internal/making/:id/complete` `{actualCostMicroYen?}` and `/fail` | service token header `x-service-token` (`CORE_SERVICE_TOKEN`); without a configured token the routes answer 404. complete records `cost_events`; fail gives the mana back to the same buckets. Idempotent; a done job cannot fail, a refunded one cannot complete (`STATE_CONFLICT`). |
| `POST /v1/media` `{kind, mime, bytes, sha256}` | 201 new, 200 if the same file already exists (`existing: true`, nothing to upload or pay). Errors: `FILE_TOO_LARGE` 413 (hidden 200 MB cap), `QUOTA_EXCEEDED` 413 (hidden total cap), `BAD_MEDIA_PRESET` 422 (mime), `MANA_SHORT` 402 (storage bill unpaid) |
| `POST /v1/media/:id/complete` | probes the stored object (never converts); preset fail -> `BAD_MEDIA_PRESET` with the failing field, row marked deleted, object removed |
| `POST /v1/works` `{kind, title, mediaId, coverMediaId?, tags?, payload?, makingJobId?, post?, price?}` + optional `Idempotency-Key` | one private Work row + version 1; `post: true` posts at once. Only `art` (Jupiter) and `song` (Mercury); other kinds `PLANET_NOT_OPEN` |
| `POST /v1/works/:id/post` `{price?: 0\|8}` | sets `posted_at` once; `ALREADY_POSTED` 409 for any second try (flying, after 88 h, taken back); `PLAZA_FULL` 409 only when 88 pinned works already fill the My-○○ |
| `POST /v1/works/:id/unpost` (月へもどす) | sets `taken_back_at`, keeps `posted_at`; repeatable; never-posted -> `STATE_CONFLICT` |
| `GET /v1/me/works?state=private\|posted\|back\|all&cursor=&limit=` | the author's own works |
| `POST /v1/test/mana` `{bucket, tenths}`, `POST /v1/test/renewal` `{periodStart?, days?}` | exist ONLY when `CORE_ENV=test` (not registered otherwise; tested) |

The 88 h life is not an endpoint: the M1 read side derives it from `posted_at` and the clock.

## 3. Tables (migration 0003; every money row has `test`)

- `accounts` (per user: `mana_monthly`, `mana_gem`, `earnings`; platform: `platform_mana_issuer`, `platform_mana_sink`, `platform_yen_clearing`, `platform_yen_fee`). `balance` has a CHECK >= 0 except the platform issuer and clearing accounts.
- `ledger_txs` (idempotency key UNIQUE, fingerprint of the intent, reason, ref) and `ledger_entries` (delta, balance_after, seq per account, prev_hash, hash). UPDATE/DELETE/TRUNCATE are refused by trigger.
- `making_jobs`, `cost_events`, `storage_days`, `storage_bills`, `renewals`; `works.create_key` (client key of create).

Units: mana = integer tenths (8 mana = 80); earnings = integer hundredths of a yen (7.36 yen = 736). One mana = one yen, so 1 tenth = 10 hundredths.

Invariants (checked by `verifyLedger`, tested including a forged row): each account's chain (seq, link, hash, running balance) and its cached balance/seq/last hash; every transaction sums to zero per unit; all accounts of a unit sum to zero; no negative non-platform balance; `test` flag identical on account, tx and entry and equal to the database's world; a storage bill's `paid_tenths` equals what the ledger took for it; a making job's price is in the sink unless refunded.

## 4. Formulas with worked examples

**Making price** (tenths of a mana, exact integer arithmetic): `ceil( cost / (1 - fee) x 1.08 x 10 )`, fee 3.6%, margin 8%.

| cost | exact mana | charged |
|---|---|---|
| 0.2 yen | 0.224 | 0.3 mana (3) |
| 1 yen | 1.120 | 1.2 mana (12) |
| 4 yen | 4.481 | 4.5 mana (45) |
| 18 yen | 20.166 | 20.2 mana (202) |
| 88 yen | 98.589 | 98.6 mana (986) |

One mana buys about 0.89 yen of real cost (1/1.12). Rounding is always up, so OBOLO is never below the rule (tested over hundreds of costs).

**Storage fee** (owner decision 2026-12-20): 0 bytes stored = 0 mana; any storage above 0 costs at least **1.0 mana per month**; above that **2.5 mana per GB-month**, proportional: `fee = max(MIN_STORAGE_FEE_TENTHS=10, round(average GB x STORAGE_MANA_PER_GB_TENTHS=25))` in tenths, rounded to the nearest tenth (no round-up rule, no 2.52). Average = sum of each day's bytes / days in the period. Examples (30 days, constant use): 1 KB to 0.4 GB = 1.0 mana, 0.5 GB = 1.3, 1 GB = 2.5, 10 GB = 25.0, 40 GB = 100.0. Days without a snapshot carry yesterday forward; deleting works lowers the fee from that day (a 0 row is written). Nothing is charged up front.

**Sale** (M4 will call it): 8 yen = 80 tenths from the buyer; seller +736, platform fee +64, clearing -800 (hundredths). Screen: 「8円が売れた / 手数料 −0.6円 / 入金 約7.4円」. Payout totals round DOWN to whole yen. Hold: 14 days (`splitEarnings`).

**Seller leaves**: buyer gets the full 80 tenths back into the buckets it came from; seller's earnings -736; platform -64; clearing +800. `planSellerLeaves` refunds newest first only while the seller's unpaid balance covers each 7.36; the ledger itself refuses (`NOT_ENOUGH_BALANCE`) a reversal the balance cannot cover. Paid-out money is never clawed back. The card-fee part (about 0.29) is simply not recovered (no entry).

**Renewal** (one transaction per user, idempotent on user + period start): (1) the storage bill of the period that just closed is paid FIRST from the old monthly mana, then gems; (2) the rest of the monthly bucket is reset to zero (`expiry_reset`); (3) +88.0 monthly mana; (4) a bill the old buckets could not cover is paid from what exists now. Example (test): 1 GB for 30 days, 88.0 monthly mana left: fee 2.5, 85.5 expires, 88.0 granted, gems untouched. 100 GB: fee 250.0; 88.0 old monthly + 88.0 new grant pay 176.0; 74.0 stays as debt with the grace start recorded; new making and uploads answer `MANA_SHORT`; posted works stay; a top-up pays the debt first.

## 5. Tests

Unit (formulas rounding tables, earnings), PGlite integration (ledger, making, storage/renewal, media and work create), property-style random operations (3 seeds x 60 ops, check clean), double-spend tests. Caveat: PGlite runs one query at a time, so the "parallel" tests prove the check-then-write logic and key handling, not Postgres row-lock behaviour under real concurrency; that is why the accounts are locked `FOR UPDATE` in id order and the key has a UNIQUE index. A run against a real Postgres is worth doing in M4 before real money.

## 6. Owner decisions (all answered 2026-12-20)

1. **Storage fee: flat minimum 1.0 mana, then 2.5 mana per GB-month, proportional** (section 4). Configurable: `MIN_STORAGE_FEE_TENTHS=10`, `STORAGE_MANA_PER_GB_TENTHS=25`.
2. **Making is charged at start and fully refunded on failure.** A refunded making goes back to the bucket it came from.
3. **Storage shortfall**: the fee is paid first from the old monthly mana and gems; what is missing is taken from the new 88.0 grant; the remainder stays a debt (new works, uploads and making pause, posted works stay, 30-day grace recorded, nothing deleted by code).
4. **Chat images count as billable storage** (every ready `media` file of the user except head files). **Chat media expires with chat retention** (1-1 and group 400 days, Bati chat 88 days): when chat deletes a message's media, the file is marked deleted and drops out of the meter from the next daily snapshot. The core's chat code must do that marking (not part of M2).
5. **Billing days are Japan time; 1 GB = 1,000,000,000 bytes** (check against the Cloudflare invoice later).
6. Still to confirm: the placeholders below.

## 7. Placeholders to confirm before real money

| Value | Where | Now |
|---|---|---|
| storage price | `STORAGE_MANA_PER_GB_TENTHS` | 25 (2.5 mana per GB-month, owner); verify against the R2 invoice, reviewed every 3 months |
| minimum storage fee | `MIN_STORAGE_FEE_TENTHS` | 10 (1.0 mana per month when any storage exists, owner) |
| bytes in a billed GB | `STORAGE_GB_BYTES` | 1,000,000,000 |
| card fee share, margin | `CARD_FEE_BPS`, `MANA_MARGIN_BPS` | 360 (3.6%), 800 (8%); KOMOJU methods need their own rates |
| monthly grant | `MONTHLY_MANA_TENTHS` | 880 |
| `MONTHLY_MANA_BUYS_WORKS` | config | on |
| model costs | `src/money/modelCosts.ts` / `MODEL_COSTS_JSON` | every row (`image.fast` 0.2 yen, `image.standard` 0.6, `image.quality` 4, `song.standard` 18, `song.long` 36, `cover.fast` 0.3) is invented; real values from provider price lists and the old `gen_costs` |
| hidden per-file cap | `MEDIA_MAX_FILE_BYTES` | 200 MB |
| hidden total cap per user (single, all kinds) | `USER_TOTAL_QUOTA_BYTES` | 50 GB (a safety net, not a free quota) |
| grace days | `STORAGE_GRACE_DAYS` | 30 |
| file presets | `src/media/preset.ts` | taken from the old `MEDIA_POLICY`; video max 180 s is a guess |
| service token | `CORE_SERVICE_TOKEN` | unset (internal routes off); set a secret in the environment, never in code |

## 8. Known limits and follow-ups

- Platform sink / issuer / clearing / fee accounts are single rows: every spend updates the sink row, so money transactions serialise on it. Fine for 300 people; shard by day or reason before it matters.
- `verifyLedger` reads the whole ledger into memory; page it by account when it grows.
- The nightly job and the daily snapshot are functions; a scheduler is a later cloud step. `run_nightly` alert definition is in `src/obs/alerts.ts` (`filterLedgerCheckFailed`).
- The generators' no-charge internal route in the old API (CORE-DESIGN §5a integration risk) is not part of this change; `POST /internal/making/:id/complete|fail` is the core side of that hand-off.
- Work delete (`DELETE /v1/works/:id`) and price-to-free are not in M2; deleting a work will lower the storage meter from the next daily snapshot once media is marked deleted.
