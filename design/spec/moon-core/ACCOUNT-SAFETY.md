# Stage 5C: account lifecycle, safety and admin (core)

Code: `apps/core/src/account/*`, `apps/core/src/admin/*`, migration `0018_account_safety.sql`. Web: `/account` (member; `/me` is the front door agent's profile sheet), `/core-admin` (owner), `/terms-core`, `/privacy-core`, `/notice-core` (paths in `apps/web/lib/core/paths.ts`, one place to move them at the front-door cutover). Tests: `apps/core/test/account.test.ts`, `admin.test.ts`; web `lib/legal/render.test.ts`, `lib/core/account.test.ts`.

## Member routes (login required)
| Route | What |
|---|---|
| GET /v1/me/account | masked e-mail hint (`t***@e***.com`), created, hasFigure. The address itself is never stored (hash only) |
| GET /v1/me/sessions, DELETE /v1/me/sessions/:id, POST /v1/me/sessions/revoke-others, POST /v1/me/logout-all | device list (coarse label, never the raw User-Agent), end one / the others / all |
| POST /v1/me/reauth/request {email}, /verify {email,code} | "confirm it is me": type my own address, code by mail; fresh for 10 min. Same answer for a wrong address. A wrong code is a 400 (a 401 would log the web out) |
| POST /v1/me/email/change/request {newEmail}, /verify | change the login address; code goes to the NEW address; needs fresh; other devices end. An address already in use gets no mail and the same answer |
| POST /v1/me/figure/delete | removes figure, robe variants, 3D head (files + fields + head_assets); account stays; a face avatar choice is reset; consent record kept; 409 `job_running` while a job runs |
| POST /v1/me/delete {confirm:true} | needs fresh (login or reauth within 10 min). Closes the account at once, then purges |
| POST /v1/reports/work | report a work (messages and people: existing POST /v1/reports) |
Fresh = session created or re-confirmed in the last 10 minutes. 5 re-confirm requests / hour, 20 tries / hour, 5 address-change requests / hour (counted in `events`).

## Deletion policy (defaults, owner decisions marked D)
1. closeAccount: status `deleted`, every session revoked. Idempotent.
2. purgeUser (immediately, and again by the sweep if anything failed): figure + robe + 3D head files; every uploaded file (media); chat messages authored become tombstones for everybody (D3: alternative is to keep them anonymously); copies others kept of them go (UNSEND policy A); leave all chats; friendships, blocks, friend codes; works (soft-deleted, title/payload cleared), collects/folders/placements/plazas; login identity, login codes, sessions, member codes, recovery requests; own reports lose the reporter link; events of the person. The `users` row stays as an anonymous tombstone (name 退会したメンバー, no handle/birth/avatar/files) because other tables point to it.
3. Kept on purpose, no name attached (D1, lawyer): face consent records (version, time, boxes), figure/head job counters and yen, mana ledger, reports naming the person, the used invite row. A "purge everything incl. consent records" option is a one-line change if the lawyer says so.
4. Sweep: `POST /v1/admin/purge` or the job `dist/account/purgeCli.js` (needs R2 settings). Purge reports `purged:false` when a file removal failed; the sweep retries. A figure/head job finishing after closing stores nothing (guard in `store()` of figure and head3d services).
5. No grace period (D2): deletion is immediate and not reversible. A grace period (soft-delete for N days, restore by admin) needs only a delay before `purgeUser`.

## Reports and block
Reasons (fixed): spam, harassment, sexual, violence, self_harm, other (+ optional 500 chars). 20 per day. Same work reported twice in a day returns the first report. The reporter is stored only for the daily limit and removed on deletion; the admin list, the owner and every response omit it. Blocks: existing `/v1/blocks`.

## Admin API (`/v1/admin/*`)
Credential: header `x-admin-token`, compared in constant time with `ADMIN_TOKEN` (Secret Manager `obolo-core-admin-token`, 32+ random chars). Absent = every route 404. 10 wrong tries per address per 10 min lock that address (read from `admin_audit`, so it holds across instances). Every action and every failed try is a row in `admin_audit` (ids and counts only, no address, no code, no text).
Routes: GET stats | GET audit | POST/GET invites, POST invites/:id/revoke | GET reports, POST reports/:id {state}, POST messages/:id/hide, POST works/:id/hide|unhide | POST accounts/lookup {email}, accounts/:id/suspend|unsuspend|delete | POST purge | GET recoveries, POST recoveries/:id/approve|reject.
Suspended: sessions revoked, cannot log in (same invalid-code answer), invisible to others. Hidden work = `check_state='held'` (existing). Hidden message = tombstone for everybody.
The Cloud Run job `obolo-core-admin` still mints invites; it is no longer needed for day-to-day.

## Lost e-mail recovery (implemented)
Member (not logged in) POST /v1/auth/recovery/request {oldEmail,newEmail} -> code to the NEW address -> /verify -> state `verified` -> the admin sees masked old / new address and the display name, checks the person by another channel, approves -> address swapped, all sessions end, member logs in with the new address. Identical answers for unknown addresses; 5 requests / hour / address; 3 / day / account; 5 wrong codes cancel; an unapproved request lapses after 7 days. Needs `AUTH_NATIVE_ENABLED`.

## Not done / decisions
- No notice mail to the OLD address on a change (the address is not stored; only possible at the moment of the change if we kept it).
- Passkeys are not part of this stage.
- Legal: see `LEGAL-TODO-JA.md`.
