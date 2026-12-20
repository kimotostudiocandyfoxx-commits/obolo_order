# Moon-core: open design decisions (2026-12-20)

Ordered by dependency (earlier batches unblock later ones). Answer one batch at a time; 「おすすめどおり」 accepts all three recommended answers of that batch. Nothing is built until these are answered and the design is signed (`DECISIONS.md` #5). Already decided items are in `DECISIONS.md`, not repeated.

## Batch A. Foundation

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 1 | **PENDING OWNER** Login: email + one-time code by email (no passwords) + optional passkey; step-up re-verification (code or passkey) before money actions (real-money charge, payout, change of payout destination, change of email); email change needs confirmation from the old address and a 72 h notice; payout destination change has a 72 h cooling period with an email alert; session/device list with 'log out everywhere'; rate limits and lockouts; recovery never bypasses these. Reused from the old system: email code and sessions (token bridge). Missing: open sign-up (today invite-only), silent answer for unknown emails, passkeys, step-up, email change, session list, lockouts (`CORE-DESIGN.md` §14). | Yes, as described. | Money is involved: no passwords to steal, a fresh proof before any money action, and a cooling period so a stolen session cannot redirect payouts. |
| 2 | **PENDING OWNER** IDs: hidden internal uuid (system made, never shown) + a public display name (duplicates allowed) + an optional unique handle chosen by the user for finding ダチ (lowercase letters, digits, underscore; changeable at most once per 30 days; reserved words blocked). | Yes, as described (the old user uuid stays as the internal id). | The user chooses only what is safe to choose; nothing important depends on a name; handles make finding friends easy. |
| 3 | Environments and deploy | Two core environments: `core` (real) and `core-test` (fake money, own database); deploy by hand (button) at first, never from the working branch. | The old branch auto-deploys to production; test money must never touch real data. |

## Batch B. Works and media

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 4 | **DECIDED 2026-12-20 (DECISIONS #6, corrected)** Storage: no per-kind size caps; ONE total quota per user (starts at 1 GB, paid add-on later); NO server-side conversion: the app's export produces a fixed preset (video 720p, capped bitrate and duration, mp4 H.264/AAC; fixed image and audio presets); the server only validates at upload (probe, reject otherwise) and keeps a hidden safety cap (200 MB); head/chibi/plaza-generated files not counted. Full quota: no new works until deleting or buying more; posted works stay. Unpaid add-on: later (suggest 30-day grace, then the owner chooses, never silent deletion). | Decided. Add-on price and units: later, by the owner. | R2 has no egress fee and cost is linear in stored GB, so a per-user quota bounds cost; no conversion means no compute cost and nothing heavy can be produced in the app. |
| 5 | Posting rules in detail: take back, capacity | A work is posted once. 「月へもどす」 hides it and it cannot be flown again (make a new one). Each My~ shows at most 88 posted works inside; beyond that the oldest unpinned one leaves the My~ view and stays in Bluena. | Matches DECISIONS #2 and keeps counts small; the old '89th publish returns the oldest' becomes 'leaves the view', nothing is lost. |
| 6 | Priced works and the 88 h | Price (8 yen) can be set at posting time and changed only to free later, never back; sold works keep selling inside the My~ after the 88 h. | Buyers must see a stable price; selling should not end with the flight. |
| 6a | Can users import their own videos/images/audio from the device, or only works made in the app? Today (old system): the Bluena 📎 sheet imports photo (25 MB), video (100 MB), audio (30 MB), file (20 MB) and the server re-encodes photos to WebP 1600 px and videos to 720p H.264 1.5 Mbps, 60 s max (`SH/config.ts` `MEDIA_POLICY`, `SH/clip.ts`, `S/media/transcode.ts`). Presets already existing: video 720 px / 1.5 Mbps / AAC 96k / 60 s (MV up to 180 s at 24 fps), image WebP 1600 px, audio AAC 160k up to 30 min, voice <= 3 MB; the app has no client-side video re-encoder yet (only recording via `MediaRecorder`). | App-made only at first; if imports are allowed later, imported images/audio are re-encoded on the client to the preset (video import stays off until a client encoder exists). | Camera-roll clips can be 4K and huge; with no server conversion the app must guarantee the preset, which is only certain for works made inside the app. |

## Batch C. Chat

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 7 | Chat retention | 1-1 and group messages 400 days; Bati chat 88 days (as today). | Keeps the existing privacy promise for Bati; 400 days is long enough to feel like history, short enough to limit data. |
| 8 | Chat moderation, reports, blocks | Chat only between mutual ダチ and group members (no strangers). Report button on every message and person; blocking hides both sides; reports go to an operator list; images pass the media check. | Friends-only keeps moderation small; this reuses the old report/block ideas. |
| 9 | Old chat data | Do not migrate. Old chat stays read-only in the old system; the new Moon starts with empty threads. | Two chat stores with different shapes would recreate today's mess; old data has story characters mixed in. |

## Batch D. Money

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 10 | Fee on the 8 yen | 0 yen for OBOLO at launch (as decided 12/13); re-check once before real money. | Already decided; processing cost falls on the charge side, payout fee is covered by the minimum payout. |
| 11 | Cost of making on the Moon (mana) | Unchanged for M1-M4: the old system keeps charging for AI making; core does not charge for making. Unify at M5. | Keeps the first scope small; money work stays about buying and selling. |
| 12 | Test money vs real money | Hard separation: separate database, `test` flag on every money row, banner in the app, test accounts cannot exist in the real database; test payouts are marked TEST. | A mix-up of fake and real money is the worst failure; separation is cheap now and impossible later. |

## Batch E. Age, notifications, deletion

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 13 | Age rules (legal review) | Real-money buy/sell 18+ only at launch; under 15: plaza locked to ダチのみ (decided); 15-17 after legal review and a guardian flow. Test mode has no age gate. | Safest start and easy to widen later; all of it is R-OPEN-13. |
| 14 | Notifications | Reuse the old push for: unread chat (one per chat per hour at most) and a quiet private note when a work sells. Nothing else, no counts of keeps. | Push already exists; quiet by design (sales are private). |
| 15 | Account deletion and privacy | One 'delete me' that removes works, files, collects, chat, plaza and heads; money records are kept for the legal period without the name; refunds on sold works follow DECISIONS #3; a data export request later. | One registry, one test that no table is forgotten; money records are required by law. |

## Batch F. Operations and migration

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 16 | Observability | Structured logs, an events table, alerts on 5xx, slow requests and failed money checks, a nightly ledger check, backups with a restore drill before M4. | Money and chat need to be provable and recoverable. |
| 17 | Existing test data | Do not migrate. Seed fresh test users and works in core; old Jupiter/Mercury posts stay in the old system (a read-only adapter only if the owner wants old posts to appear). | Migrating mixed old data recreates the confusion the new core is for. |
| 18 | Heads, looks and Bati's brain | These stay in the old system for now; core only stores finished head files (`head_assets`) and the 2D chibi and reads them by user id. | Large, working, story-bound pieces; no need to move them to finish Moon<->Jupiter/Mercury. |

## Batch G. Moon screen and sign-off

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 19 | Directions of the other planets around the Moon | Only Jupiter (lower-left) and Mercury (left) in release one; the others are decided when each planet is un-paused. | Sketch shows only three; unreleased planets do not appear anyway. |
| 20 | Friends who never chatted, and the first screen | They appear in the far ring ordered by when you became ダチ; the ring shows 12 at a time. | Everyone is reachable without a separate list. |
| 21 | NPC characters (parked) | No NPC in M1-M4. Test users are seeded and labelled `test`; NPCs return after the owner explains them. | Keeps story and NPC questions out of the foundation. |

## Batch H. Sign-off

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 22 | Approve the design and start M1 | After A-G are answered: sign `CORE-DESIGN.md`, `MOON-UI.md` and `DECISIONS.md`; start M1 (plaza read for Jupiter and Mercury) first; no code before this. | DECISIONS #5. |
| 23 | Order of the first milestones | M1 first, then chat (MC) and M2 together, then M3, M4; M5 only after legal. | Chat is the Moon's main feature and needs only M1; money comes last and is the riskiest. |
| 24 | Who tests and how | Owner checks each milestone on the iPad with test accounts; a milestone is done when its contract tests pass and the owner has tried the flow; rollback = switch the flag off. | Small, visible steps; nothing irreversible before M5. |
