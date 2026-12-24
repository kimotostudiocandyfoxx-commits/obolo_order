# Stage 6A: the mana wallet, funded invites, avatar settlement, payments (2026-12-23)

Status: built on the new core (`apps/core`), everything behind flags that are OFF by default. Production-grade once: the only things left unset are the provider's live keys and the owner's flags. Owner decisions of 2026-12-23: invite-only, the inviter pays ¥88 for an "88 mana gem" and gifts it, every invited member starts with 88 mana; the avatar is charged by CAPPED ACTUAL-COST SETTLEMENT (actual provider cost x 1.08, never more than the maximum shown first); failures refunded in full; no remake; Bati talk/make later at actual cost x 1.08 in tenths; no daily chat caps; what to do with unused mana = the owner's lawyer (nothing implemented).

> **2026-12-24: the model changed (free per month, six-month expiry, margin option A). Read section 9 first; where it differs from sections 1-8, section 9 wins.**

## 1. What exists (code)

| Piece | Where | Notes |
|---|---|---|
| Ledger (already existed) | `src/money/ledger.ts`, migration 0003 | double entry, integer TENTHS, hash chain per account, idempotency key per transaction, append-only triggers, nightly `verifyLedger` |
| **Four buckets** | `src/money/mana.ts`, migration 0019 | `operator` (free, issued by the operator), `monthly` (DORMANT since 2026-12-24: the app is free per month), `gift` (arrived with an invite), `gem` (bought for oneself). ONE spend order constant `SPEND_ORDER = operator, monthly, gift, gem` (free first). No bucket expires; expiry would be a new transaction type on one bucket (`expiry_reset` already exists for `monthly`). |
| **Holds + settlement** | `src/money/wallet.ts`, tables `mana_holds`, `mana_charges` | `placeHold` reserves up to a maximum (platform account `platform_mana_hold`; all-or-nothing, never negative, a second hold cannot spend the same mana); `finishHold` charges `min(price(actual cost), max)`, gives the rest back to the buckets it came from; `delivered:false` gives everything back and records the provider cost as absorbed by the operator. Idempotent on keys. `releaseStaleHolds` returns holds nobody finished. Costs are micro-yen (so 0.04 yen of chat = 0.1 mana exactly). `mana_charges` stores yen cost, USD micro + FX when known, fee/margin rule, uncapped price, charge, `capped`, `absorbed_micro_yen`. |
| Price rule | `SETTLE_FEE_BPS` (default 0) + `MANA_MARGIN_BPS` (800) | `price = ceil(cost / (1 - fee) x 1.08)` in tenths. The owner's rule is "actual x 1.08", so fee 0 by default. See section 4 for why that may lose money. |
| **Gift invites** | `src/auth/invites.ts`, `native.ts` (verify), CLI `mint-invites --count N --mana 88`, admin API `POST /v1/admin/invites {count, mana?}` | an invite carries `mana_tenths` + `funding` (`operator` / `purchase`). Claiming it credits the gift bucket INSIDE the sign-up transaction (single use, expiry, replay-safe key `invite-gift:<id>`; if the credit fails the account is not created). Operator-issued: first-class admin action; the default is `INVITE_GIFT_MANA` (88). Also `POST /v1/admin/mana/grant` (free operator mana, Idempotency-Key, audited). |
| **Avatar billing** | `src/money/avatar.ts` + 4 small hooks in `figure/service.ts`, `figure/routes.ts`, `head3d/service.ts`, `head3d/routes.ts` | see section 2 |
| Balance | `GET /v1/me/mana` (now with gift/operator/held), `GET /v1/me/mana/history?limit=`, `GET /v1/me/avatar/price` | web: `lib/core/mana.ts`, `components/profile/AvatarPriceCard.tsx`, `ManaChip.tsx` |
| **Payments** | `src/pay/*`, migration 0019 tables `orders`, `payment_events` | see section 3 |
| Ledger check | `src/money/check.ts` | new checks: a settled hold put exactly its charge in the sink; the hold account equals the sum of open holds |

## 2. Avatar settlement (decision: capped actual-cost settlement)

* Flag `AVATAR_BILLING_ENABLED` (default false = the avatar stays free as before). With it on:
* **Price card first.** `GET /v1/me/avatar/price` -> `{maxTenths, figureMaxTenths, head3dMaxTenths, marginBps, balanceTenths, enough}`; the web shows 『アバターづくり さいだい N マナ（じっぴ＋8%）』 and the balance above the consent card.
* **Maximum**: `AVATAR_MAX_MANA` (default 80, must be <= 88 and <= `INVITE_GIFT_MANA`) for figure + 3D head; `AVATAR_FIGURE_MAX_MANA` (default 12) is the figure's part, the head gets the rest (68). While the 3D head is switched off only the figure part (12) is shown and held, and it naturally settles at about ¥5-6 x 1.08 (about 5.7-6.5 mana): no special interim price.
* **Insufficient balance**: the photo route answers `402 MANA_SHORT` in `onRequest`, BEFORE the body is read: no photo accepted, no job, no hold, no provider call.
* **Hold**: when the figure job row is created (same DB transaction), the figure part and (head on) the head part are held. MANA_SHORT rolls both back.
* **Settle per part**: figure ready -> charge `min(actual x 1.08, 12.0)`; head ready -> `min(actual x 1.08, 68.0)`. Unused hold goes back to the same buckets. Failed part -> released in full (a failed figure also releases the head hold). Provider cost of failed attempts/re-rolls is recorded as absorbed. The member sees the final charge as a history line (`reason: settle, purpose: avatar_figure | avatar_head`); a hold is never shown.
* **No remake**: with billing on, a member who already has a figure (or head) gets `409 avatar_already_made` (checked before the price gate). A FAILED part may be tried again (nothing was charged); the head can be retried through the existing `POST /v1/me/profile/head3d` (a new hold, charged only if delivered).
* **Caps consistent with the maximum** (`effectiveJobCaps`): with billing on, per-job yen caps become maximum / 1.08: figure 11.11, head 62.96, whole avatar 74.07 -> `AVATAR_USER_CAP_YEN` (3B's shared cap, default 74) = 74. `main.ts` hands the same numbers to the real adapters. So a job stops spending when the member's maximum is reached; the operator only absorbs the last attempt that crossed it. Measured: figure about ¥5.2, head about ¥60.4 (one pass) = ¥65.6 -> 70.8 mana of the 80.0 maximum. A head re-roll does not fit the cap (3B's rule: room >= ¥61 left); then the job fails with `qa` and the head is not charged.
* **Not billed**: the robe repaint (about ¥3.5, 3B round 4) is NOT part of this charge but it counts against the shared ¥74 cap. Decision needed: bill it, absorb it, or exclude it from the cap.
* **Stale holds**: a hold older than `HOLD_MAX_MINUTES` (45) is given back in full at the next balance/price read of that member (cost unknown = 0, flagged `stale`). A nightly sweep (`releaseStaleHolds` without a user) is a small follow-up for the scheduler.
* Rounding is always up to the next tenth; the charge never exceeds the maximum; the balance never goes negative (CHECK + lock + idempotent keys; tests include racing holds).

## 3. Payments (the ¥88 gem), provider KOMOJU first

Provider seam `PayProvider` (`src/pay/types.ts`): `createSession`, `verifyAndParse` (webhook signature), `fetchSession` (return page when the webhook is late), `refund`. Adapters: `KomojuProvider` (hosted page: cards, konbini, PayPay, ...; Basic auth with the secret key, HMAC-SHA256 hex over the raw body in `X-Komoju-Signature`), `FakePayProvider` (tests only; refused when `CORE_ENV=real`). Stripe can be added as another adapter without touching the flow. Re-implemented from the old API's documented use; no old code imported. **Assumptions about KOMOJU's exact payload field names are listed at the top of `komoju.ts` and must be checked once against the KOMOJU sandbox before the live key is set.**

Flow (all behind `PAY_ENABLED`, default false; with it off the routes do not exist):
1. `POST /v1/me/gems/checkout {kind: invite_gem | topup_gem}` + `Idempotency-Key` -> an `orders` row (amount, mana, tax, `livemode` from the key prefix `sk_live_`) + a provider session -> `order.checkoutUrl`. An invite gem also creates an UNFUNDED invite (it cannot be used yet) whose code is DERIVED from the order id and the pepper (shown again to the buyer on request, never stored in clear).
2. The buyer pays on the provider's page and returns to `PAY_RETURN_BASE/pay/return?o=<order>`; the page calls `GET /v1/me/orders/:id?sync=1`.
3. `POST /v1/pay/webhook` (no login; the signature is the login): bad signature -> 400 and nothing read; every delivery recorded once by the provider's event id (`payment_events`); amount + currency + live/sandbox checked; `captured` -> order `paid` EXACTLY ONCE, a receipt number from a DB sequence (`OB202612-000001`), the invite is funded (invite gem) or 88.0 mana credited to the buyer's gem bucket (top-up). `authorized` (konbini) -> `awaiting`; `expired/failed/cancelled` never credit and never undo a paid order. Unknown order -> 200 and ignored.
4. Refund: `POST /internal/orders/:id/refund` (service token; the admin panel/operator calls it): provider first (idempotent key), then the ledger. An unused invite gem is voided; a used one is refused unless `allowUsed` (then the new member's remaining gift is taken back; what they spent stays the operator's cost). Provider-initiated refunds (`payment.refunded`) take the same local path. **The policy for used gems is for the lawyer.**
5. Receipt: `GET /v1/me/orders/:id/receipt` returns the data (items, tax 10% inside, receipt number). It is a QUALIFIED INVOICE only when `INVOICE_REGISTRATION_NO` (T + 13 digits) is set; otherwise `qualifiedInvoice:false`. A printable page and an e-mail copy are web/mail work still to do.

Sandbox verification before the live switch: set `KOMOJU_SECRET_KEY=sk_test_...` and the sandbox webhook secret on a non-real deployment, run one konbini and one card order, and compare `komoju.ts`'s assumptions; then set the live key (orders record `livemode`; a live event for a sandbox order, or the reverse, is refused as `livemode_mismatch`).

## 4. Margin on the ¥88 gem (honest answer: yes, it can lose money if the whole gem is spent at cost + 8%)

**Does the old rule "fee + 8%" include the payment fee and the consumption tax?** It includes the PAYMENT FEE (3.6% of the price: `price = cost / (1 - 0.036) x 1.08`), see DECISIONS #7 and `OWNER-JA.md`. It does NOT include consumption tax (no document mentions it). The new owner rule "actual cost x 1.08" (SETTLE_FEE_BPS 0) includes neither.

Per ¥88 gem (tax-inclusive, tax 10%, card fee 3.6%, my assumption; KOMOJU's konbini/PayPay fees differ and must be taken from the contract):

| | yen |
|---|---|
| paid by the member | 88.00 |
| consumption tax (88 - 88/1.1) | -8.00 |
| payment fee 3.6% | -3.17 |
| **cash left** | **76.83** (0.873 per mana) |
| provider cost the 88 mana can buy at cost x 1.08 | 88 / 1.08 = 81.48 |
| **result if the whole gem is spent** | **-4.65 yen (-5.7% of cost)** |
| same under the OLD rule (fee inside) | 78.55 -> -1.72 yen |
| result if the gem is NOT fully spent | each unspent mana is +0.873 yen |
| the real first use: avatar cost 65.6 yen (charged 70.8 mana) | 76.83 - 65.6 = **+11.2 yen** (17.2 mana left over) |

So the first gem is profitable as long as about 5.3 mana of the 88 stays unspent or later usage is priced higher; it loses only if the member spends all 88 at cost + 8%. Break-even multiplier on cost is x1.145; for a true +8% after fee and tax it is **x1.237** (= `SETTLE_FEE_BPS` 1269: 3.6% fee + the 9.09% tax share).

Minimal fix options (NOT implemented; owner chooses):
* **A. Settlement rule only**: `SETTLE_FEE_BPS=1269` (config, no code). 1 mana then buys ¥0.81 of cost. Avatar costs about 81 mana (65.6 x 1.237), which no longer fits 80 / the 88 gift with room: set `AVATAR_MAX_MANA` 86 and `AVATAR_USER_CAP_YEN` follows (69.5). Visible to members as a bigger "+%" on the price line (the line text says じっぴ＋8% today and must change).
* **B. Price of the gem**: ¥88 stays 88 mana only if sold at about ¥101 (tax in, fee in, +8%); or keep ¥88 and give **80 mana** (1 mana = ¥1 ex-tax = ¥1.10 in tax): the result at cost x 1.08 is +2.76 yen (+3.7%) per fully spent gem. Breaks the "88" symbol.
* **C. Tax handling**: if OBOLO is a tax-exempt business (小規模事業者, no invoice registration) it does not remit the 8 yen: cash left 84.83, a fully spent gem is +3.35 yen at cost x 1.08. Needs the tax accountant (and means no qualified invoices; consumers do not need them).
* **D. Bulk purchase by the owner** by bank transfer (no card fee, still taxable): cash 80, +cost cover; operator-issued invites carry no fee at all.
Recommendation: A for Bati talk/make from the start (the rule says "cost + fee + tax share + 8%"), and keep the avatar maximum at 80 only if you accept about +0%-+3% on the avatar; check with the accountant whether C applies in the first two years.

## 5. Variables, flags, secrets (Cloud Run `obolo-core`)

| Name | Default | Meaning |
|---|---|---|
| `AVATAR_BILLING_ENABLED` | false | the avatar charge (price card, hold, settle) |
| `AVATAR_MAX_MANA` / `AVATAR_FIGURE_MAX_MANA` | 80 / 12 | maximum for everything / figure part; <= 88, must be <= `INVITE_GIFT_MANA` |
| `SETTLE_FEE_BPS` | 0 | fee share added before the 8% (see section 4) |
| `MANA_MARGIN_BPS` | 800 | the 8% |
| `FX_YEN_PER_USD` | 155 | recorded with each charge; adapters currently report yen (160 inside the Runware adapters; align both monthly) |
| `HOLD_MAX_MINUTES` | 45 | a hold nobody finished is given back |
| `INVITE_GIFT_MANA` | 88 | default mana of an operator-issued / purchased invite |
| `PAY_ENABLED` | false | payments + webhook routes |
| `PAY_PROVIDER` | komoju | `fake` only in CORE_ENV=test |
| `PAY_GEM_YEN` / `PAY_GEM_MANA` | 88 / 88 | gem price (tax in) and what it carries |
| `TAX_RATE_BPS` | 1000 | tax inside the price |
| `PAY_RETURN_BASE` | https://www.obolo.life | where the provider sends the buyer back |
| `KOMOJU_API_BASE` | https://komoju.com/api/v1 | |
| `INVOICE_REGISTRATION_NO`, `INVOICE_SELLER_NAME` | unset, OBOLO | printed on receipts; without the number a receipt is not a qualified invoice |
| **secrets (Secret Manager)** | | `KOMOJU_SECRET_KEY`, `KOMOJU_WEBHOOK_SECRET` (+ existing `AUTH_PEPPER`, `CORE_SERVICE_TOKEN`, `RUNWARE_API_KEY`) |

Webhook address to enter in KOMOJU: `https://<core address>/v1/pay/webhook`. Migration 0019 must be applied (`db:migrate`) before the flags are switched.

Order of switching on: apply 0019 -> deploy -> set `INVITE_GIFT_MANA`, mint the first invites (`POST /v1/admin/invites {count, mana: 88}` or the CLI) -> `AVATAR_BILLING_ENABLED=true` (with the figure/head flags) -> payments last, after the sandbox check.

## 6. Web (flag: core on, `?core=1` or the new-world default)

* `apps/web/lib/core/mana.ts` (new): `getMana`, `getAvatarPrice`, `manaText`, `historyLine`.
* `apps/web/components/profile/AvatarPriceCard.tsx` (new, tiny): the price line + balance, renders nothing unless the core is on and billing is open.
* `apps/web/components/profile/ManaChip.tsx` (new, tiny): the balance chip, brush plate. **Mount it where the screen has `t` tokens**, e.g. on the front door's `/me`: `import { ManaChip } from '@/components/profile/ManaChip';` then `<ManaChip t={t} />` (5A's file: not touched).
* The only edit of an existing file: `apps/web/components/profile/ProfileFlow.tsx`, 2 lines: the import `import { AvatarPriceCard } from './AvatarPriceCard';` (after the PhotoConsent import, line 9) and in `FaceStep` (line ~408) `<PhotoConsentCard .../>` becomes `<><AvatarPriceCard t={t} /><PhotoConsentCard .../></>`.
* Still to do in the web: map the photo route's `402 MANA_SHORT` and `409 avatar_already_made` to words (the price card already says マナが たりないよ before the photo), the buy-a-gem screen + return page (`/pay/return`), the printable receipt, the history list (`historyLine` is ready).

## 7. Tests (PGlite)

`test/wallet.test.ts` (11): bucket order, hold/settle/cap/fail/tiny costs/idempotency/never negative/race/stale/history. `test/giftInvites.test.ts` (7): atomic credit, single use, expiry, plain invite, rollback on failure, purchased invites, CLI. `test/avatarBilling.test.ts` (14): price card, hold, settle, cap, figure fail, partial success, 402 before photo, no remake, head retry, died worker, caps/config. `test/pay.test.ts` (20): checkout, idempotency, webhook once, signature, amount, unknown order, konbini, sync, top-up, refunds, KOMOJU adapter against a stubbed fetch, config. `test/webMana.test.ts` (3). Changed existing tests only where a balance shape gained fields (`toMatchObject`). Full core suite: all pass except the tests that need `apps/web` files that a sparse checkout does not have (web contract tests, seed manifest): those were not run here.

## 8. Decisions needed (with recommendation)

1. Margin fix A/B/C/D (section 4). Recommend A for talk/make + ask the accountant about C.
2. Robe repaint: bill, absorb, or exclude from the shared cap. Recommend absorb (about ¥3.5) and exclude from the cap.
3. Used-gem refunds and unused mana: lawyer (section 9). Default today: unused invite gems refundable, used ones not.
4. Spend order of the buckets (free first) - confirm with the lawyer.
5. Whether a failed head (cost counted against the ¥74 cap) may be retried: today a retry is allowed only while room >= ¥61.

## 9. Stage 6A-2 (2026-12-24): free per month, six-month expiry (lots), history, margin option A

**Owner decisions of 2026-12-24.** (1) The app is FREE per month: no monthly fee, no monthly grant. Only people who want to pay buy mana gems (88 yen); invited members still start with the gift (88); the operator can still grant free mana. The `monthly` bucket and `renewSubscription` stay in the code, dormant (`MONTHLY_MANA_TENTHS` default 0 = no grant; nothing calls it outside the test environment); no data is deleted. (2) Option A of section 4 is applied. (3) Every mana expires six months after it was issued. **Everything legal here is TO BE CONFIRMED by the lawyer / tax accountant (see PAY-OWNER-JA.md, LEGAL-TODO-JA.md 6a); nothing below is a legal conclusion.**

### 9.1 Lots and the exact expiry rule

Every credit (invite gift, purchase, operator grant, the dormant monthly grant, and a refund that has no lot to go back to) creates a LOT in `mana_lots` (migration 0020): bucket, kind (`free` = operator / gift / monthly, `paid` = gem), source (the ledger reason), `issued_at`, `expires_at`, amount, remaining, expired. The ledger accounts (buckets) stay the money truth; per user and bucket `accounts.balance = sum(lot.remaining)` (the nightly check `lot_mismatch` verifies it; mana inside an open hold is in neither). Code: `src/money/lots.ts` (rule, spend split), `src/money/expiry.ts` (sweep, notices, totals).

**Rule (`expiryOf`, config `EXPIRY_MONTHS`, 1..6, default 6; a value above 6 is refused at start-up).** Take the Japan calendar day D of issuance. A = the same calendar day `months` later (a day that does not exist, e.g. Aug 31 + 6 months, becomes the last day of that month); B = D + floor(months x 30.4) days (6 months = 182 days). The lot ends at 00:00 JST of min(A, B) minus one second, i.e. at 23:59:59 JST of the previous day. Because issuance is at 00:00 JST of D or later, the end is never later than six months after the issuing moment (a test checks every 7th day of two years at four hours of the day). Shown to the member as the date of the last day.

**Spend order** (replaces the old bucket order): earliest `expires_at` first across all lots; tie: free before paid, then operator < monthly < gift < gem, then earlier issue. Spending, holding and price checks look only at lots with `expires_at > now`: an expired lot is unspendable even before any sweep. The work-purchase path still pays only from monthly / gem lots (unchanged rule).

**Holds and settle with lots.** A hold takes from the earliest-expiring lots and records them (`mana_holds.taken_lots`). Settle charges `min(price, max)` from those lots earliest first; the unspent rest returns to the SAME lots with their ORIGINAL expiry (if a lot has expired meanwhile its returned part is swept at the next sweep). A failed job returns everything the same way. A spend that is refunded (`refundSpend` with `spendKey`) and a seller-leaves refund go back into the lots recorded in the spend's ledger meta. An order refund (clawback) takes from the order's own lot first, then the bucket's other lots, latest expiry first. Holds made before 0020 (no lot record) return their rest as a new lot (documented fallback; billing is off today).

**Expiry sweep.** `sweepLot` (key `expire:<lot>:<amount already expired>`, so it is idempotent and a lot that got mana back can expire again) writes ONE `expire` ledger row per lot: bucket -> sink, and closes the lot's remaining. It runs lazily on a member's `/v1/me/mana`, `/mana/history`, `/mana/expiry`, `/avatar/price` reads and the avatar billing sweep; and as an operator action: admin `POST /v1/admin/mana/sweep` and the job `dist/money/sweepCli.js` (same Cloud Run job as the purge: `gcloud run jobs execute obolo-core-admin --args=dist/money/sweepCli.js --wait`). No scheduler secret was added; the owner can add a Cloud Scheduler entry later.

**Migration of existing balances (0020).** Each user bucket account with a balance becomes ONE lot, `source = 'migration'`, `issued_at` = the time of the earliest positive ledger entry of that account (the earlier of "original credit" and "migration": the conservative one), `expires_at` by the same rule from that time. A balance whose earliest credit is already more than six months old therefore expires at the first sweep. (Real members hold no mana yet: billing and invites with mana are flag-gated.) `ledger_txs.ord` (identity) is added so the history has a true event order. A test runs the migration's INSERT on a ledger without lots.

### 9.2 Notices (all numbers come from the core's DTO)

`GET /v1/me/mana` (and `/avatar/price`) carry `expiry: { months, warnDays [14,7,3,1], now, soon (next 3 dates, each = all lots ending that Japan day: at, tenths, days, warn), dates, warnTenths, warn }`; `GET /v1/me/mana/expiry` lists every date. Web: the chip detail and the history screen show 「このぶん N マナは M がつ D にち に なくなるよ」 for the soonest three (+「ぜんぶ みる」); the chip gets a small solid dot when `warn` is set; a quiet one-line banner (profile sheet, plaza top) appears when anything ends within 14 / 7 / 3 / 1 days, dismissible once per step (stored in the browser; a closer step shows again; no animation, no colour alarm); the price card shows the soonest date only when a step is active; the standing text 「マナは かった（もらった）ひから 6かげつで なくなるよ」 (months from the DTO) is in the price card, the chip detail and the history footer; expiry rows show as 「なくなった」. Mail: the flag `MANA_EXPIRY_MAIL_ENABLED` (default false) exists; nothing sends mail (hook to design: a daily job lists lots with `days = 7` and sends once per lot; needs a mail template and an unsubscribe rule).

### 9.3 Mana history audit (what writes ledger rows)

| Event | Reason code | Purpose / who | Human reason (member screen) | Lot |
|---|---|---|---|---|
| invite claimed (operator- or member-funded) | `invite_gift` (in the sign-up transaction) | meta funding, inviter id (never shown to the member) | しょうたいで もらった | new gift lot |
| operator grant (`POST /v1/admin/mana/grant`, note REQUIRED since 6A-2) | `operator_grant` | note in the lot and the ledger meta, operator view only | うんえいから もらった | new operator lot |
| gem purchase (webhook) | `gem_purchase` | order id | かった | new gem lot |
| avatar part reserved | `hold` | purpose avatar_figure / avatar_head | not a row (the screen shows 「つくっている あいだ N とっておくよ」) | lots reduced, recorded |
| avatar part delivered | `settle` | avatar_figure / avatar_head, capped flag | アバターを つくった（絵）/（3D）, with 「N マナは もどったよ」 | rest returns to the same lots |
| avatar part failed / nothing delivered | `hold_release` | same purposes | つくれなかった（もどった）, amount 0 | all returned |
| making / storage / work purchase | `making` `storage` `work_purchase` | | つかった / ほぞんに つかった / さくひんに つかった | spent from lots |
| making / seller-leaves / order refund | `making_refund` `seller_leaves` `order_refund` | | もどった / はらいもどし | back to lots / lots reduced |
| expiry | `expire` (and the dormant `expiry_reset`) | lot id | なくなった | lot closed |

Gaps found and fixed: (a) the history row of a settle showed the SUM of the touched bucket balances and every other row showed ONE bucket's balance: now every row shows the TOTAL after the event (spendable + still held), computed from the ledger in true order; (b) a failed job had no row: now a row with 0 and what came back; (c) operator grants had an optional note: now required; (d) pagination (`limit`, `offset`, `hasMore`, `total`) for the history; (e) expiry rows. Privacy: every query is filtered by the caller's own accounts; the member DTO never carries the inviter, funding, notes or other members; nothing aggregates or ranks members; the operator sees notes and ids only through the audited admin route. **Still open: member-issued invite links are PLAIN (no mana) today (`INVITE_MEMBER_ENABLED`), so a member-issued invite gives the new member no gift; only operator-issued (and later purchased) invites do. That is the owner's product decision (the inviter pays for a gem).**

### 9.4 Operator totals and member lookup

`GET /v1/admin/stats` gains `mana`: issued by source (invite / operator / purchase / monthly), spent, expired, expiring in 30 days, held, absorbed provider cost in yen: sums only. `GET /v1/admin/accounts/:id/mana?limit&offset` (audited as `mana.view`): balances by bucket, spendable, held, lots with dates, ledger rows (with the operator note), charges (cost yen, fee, margin, capped, absorbed yen). Page: `/core-admin` 「マナ」 (see ADMIN-JA.md).

### 9.5 Margin option A applied (numbers)

`SETTLE_FEE_BPS` default 1269: price = ceil(cost / (1 - 0.1269) x 1.08) = **cost x 1.237**. Derivation: of a 88-yen gem, 8.00 tax + 3.17 card fee leave 76.83 = 87.3% of the face value; 1 - 0.873 = 12.69%. A fully spent gem then earns the 8% after tax and fee **under these assumptions (10% tax, 3.6% card fee), which are TO BE CONFIRMED with the tax accountant and the payment contract.** Avatar: `AVATAR_MAX_MANA` 86 (was 80) = figure 10 + head 76 (`AVATAR_FIGURE_MAX_MANA` 10), still under the 88 gift. Yen caps follow (max / 1.237): figure 8.08, head 61.44, whole avatar 69.5 (`AVATAR_USER_CAP_YEN` 74 is no longer the binding one). Measured costs: figure 5.2 yen -> 6.5 mana, head 60.4 yen -> 74.8 mana, total 65.6 yen -> **81.3 mana (fits 86)**. The honest edge: the owner's later estimate of 5.7 + 65.3 = 71.0 yen would be 87.8 mana, which does not fit 86: the head part's cap (76 mana = 61.44 yen) stops a head that costs more than that (the job fails with `qa`, the member is not charged, the operator absorbs the attempt) and the whole-avatar cap (69.5 yen) leaves the operator absorbing the excess. Safest fits: keep 86 and make the head cheaper / one pass, or raise `INVITE_GIFT_MANA` and the maximum together (not above 88 at the 88-yen gem). The web price line no longer shows a percent: 「アバターづくり さいだい N マナ」 and the core's note 「じっぴに もとづくよ」.

