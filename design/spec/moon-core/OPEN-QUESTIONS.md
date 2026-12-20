# Moon-core: open design decisions (2026-12-20)

**Status 2026-12-20: every question below is DECIDED (the owner answered おすすめどおり to all batches); the legal items L1-L12 are for the lawyer. Next step: `SIGN-OFF.md`.**

Ordered by dependency (earlier batches unblock later ones). Answer one batch at a time; 「おすすめどおり」 accepts all three recommended answers of that batch. Nothing is built until these are answered and the design is signed (`DECISIONS.md` #5). Already decided items are in `DECISIONS.md`, not repeated.

## Batch A. Foundation

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 1 | **DECIDED 2026-12-20 (DECISIONS #9)** Login: email + one-time code by email (no passwords) + optional passkey; step-up re-verification (code or passkey) before money actions (real-money charge, payout, change of payout destination, change of email); email change needs confirmation from the old address and a 72 h notice; payout destination change has a 72 h cooling period with an email alert; session/device list with 'log out everywhere'; rate limits and lockouts; recovery never bypasses these. Reused from the old system: email code and sessions (token bridge). Missing: open sign-up (today invite-only), silent answer for unknown emails, passkeys, step-up, email change, session list, lockouts (`CORE-DESIGN.md` §14). | Yes, as described. | Money is involved: no passwords to steal, a fresh proof before any money action, and a cooling period so a stolen session cannot redirect payouts. |
| 1b | **DECIDED (DECISIONS #20)** Sign-up: invite-only (as today) or open email registration? | Invite-only for the 300-person test; decide open sign-up later with abuse and age checks in place. | Keeps the first users known while money and minors rules are unreviewed. |
| 2 | **DECIDED 2026-12-20 (DECISIONS #9)** IDs: hidden internal uuid (system made, never shown) + a public display name (duplicates allowed) + an optional unique handle chosen by the user for finding ダチ (lowercase letters, digits, underscore; changeable at most once per 30 days; reserved words blocked). | Yes, as described (the old user uuid stays as the internal id). | The user chooses only what is safe to choose; nothing important depends on a name; handles make finding friends easy. |
| 3 | **DECIDED (DECISIONS #9)** Environments and deploy | Two core environments: `core` (real) and `core-test` (fake money, own database); deploy by hand (button) at first, never from the working branch. | The old branch auto-deploys to production; test money must never touch real data. |

## Batch B. Works and media

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 4 | **DECIDED 2026-12-20 (DECISIONS #6 and #7)** Storage: no per-kind caps, NO server conversion (app export = preset; the server only validates; hidden 200 MB safety cap). **Storage is a metered fee in mana, not a quota:** about 2.5 mana per GB-month, from the first byte, NO free quota, average of daily usage, deducted at month end or first at renewal, shown in Bluena in one line, price reviewed every 3 months; short of mana: no new works, posted works stay, 30-day grace, never silent deletion. | Decided (owner: おすすめどおり). | Cost-plus-8% at every scale; R2 cost is linear in GB. |
| 5 | **DECIDED (DECISIONS #9)** Posting rules in detail: take back, capacity | A work is posted once. 「月へもどす」 hides it and it cannot be flown again (make a new one). Each My~ shows at most 88 posted works inside; beyond that the oldest unpinned one leaves the My~ view and stays in Bluena. | Matches DECISIONS #2 and keeps counts small; the old '89th publish returns the oldest' becomes 'leaves the view', nothing is lost. |
| 6 | **DECIDED (DECISIONS #9)** Priced works and the 88 h | Price (8 yen) can be set at posting time and changed only to free later, never back; sold works keep selling inside the My~ after the 88 h. | Buyers must see a stable price; selling should not end with the flight. |
| 6a | **DECIDED (DECISIONS #6)** Can users import their own videos/images/audio from the device, or only works made in the app? Today (old system): the Bluena 📎 sheet imports photo (25 MB), video (100 MB), audio (30 MB), file (20 MB) and the server re-encodes photos to WebP 1600 px and videos to 720p H.264 1.5 Mbps, 60 s max (`SH/config.ts` `MEDIA_POLICY`, `SH/clip.ts`, `S/media/transcode.ts`). Presets already existing: video 720 px / 1.5 Mbps / AAC 96k / 60 s (MV up to 180 s at 24 fps), image WebP 1600 px, audio AAC 160k up to 30 min, voice <= 3 MB; the app has no client-side video re-encoder yet (only recording via `MediaRecorder`). | App-made only at first; if imports are allowed later, imported images/audio are re-encoded on the client to the preset (video import stays off until a client encoder exists). | Camera-roll clips can be 4K and huge; with no server conversion the app must guarantee the preset, which is only certain for works made inside the app. |

## Batch C. Chat

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 7 | **DECIDED (DECISIONS #10)** Chat retention | 1-1 and group messages 400 days; Bati chat 88 days (as today). | Keeps the existing privacy promise for Bati; 400 days is long enough to feel like history, short enough to limit data. |
| 8 | **DECIDED (DECISIONS #10)** Chat moderation, reports, blocks | Chat only between mutual ダチ and group members (no strangers). Report button on every message and person; blocking hides both sides; reports go to an operator list; images pass the media check. | Friends-only keeps moderation small; this reuses the old report/block ideas. |
| 9 | **DECIDED (DECISIONS #10)** Old chat data | Do not migrate. Old chat stays read-only in the old system; the new Moon starts with empty threads. | Two chat stores with different shapes would recreate today's mess; old data has story characters mixed in. |

Legal item added with this batch: L9, Bati replies use an external model (terms and privacy notice).

## Batch D. Money

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 10 | **DECIDED (DECISIONS #12)** Fee on the 8 yen | 8% gross incl. the card fee (~3.6%): seller 7.36 yen, OBOLO ~0.35 net; `MARKET_FEE_BPS = 800`; 0.01 yen precision; payouts rounded down; min payout 3,000 yen monthly. | Never a loss; supersedes fee 0 (12/13). |
| 10a | **DECIDED (DECISIONS #13)** Fee display | Taken at sale time; seller sees 「8円が売れた / 手数料 −0.6円 / 入金 約7.4円」. | Small deduction on a small sale. |
| 10b | **DECIDED (DECISIONS #14, #15)** Mana is own-service only; creators earn cash (TikTok-style coins vs earnings) | Mana never moves between users; the buyer's mana is consumed; the creator gets a separate yen earnings balance paid out monthly. | Keeps mana a prepaid instrument and payouts a separate reward; legal items L10-L12. |
| 11 | ~~Cost of making on the Moon (mana)~~ **SUPERSEDED / DECIDED 2026-12-20 (DECISIONS #7, #8):** the new core owns the mana ledger from the start (monthly 88 yen = 88 mana, gems 88/888/8888 yen, making = cost x 1.08 in 0.1 units, storage fee, no carry-over, no migration of old balances). Mana ledger and making cost are in M2; gem purchase and subscription via the payment provider in M4. | Decided. | One ledger, nothing to bridge. |
| 11a | **DECIDED (DECISIONS #7)** How is the 8% defined? Is the payment fee (about 3.6%) part of cost? | Yes: cost = model/API cost + our compute + storage + payment fee share, then +8% (price = cost / (1 - fee) x 1.08, as the old `manaPrice.ts` does). | Otherwise the real margin on card purchases is about 4.4% and 'never a loss' would not hold. |
| 11b | **DECIDED (DECISIONS #12)** Fee on the 8-yen works market vs 'never a loss' | 8% gross including the card fee. | See Q10. |
| 11c | **DECIDED (DECISIONS #16; legal review L8/L12 before real money)** may purchased Mana Gems expire like the monthly mana? | Gems do NOT expire in the test; decide with the lawyer before M5; show reset dates. | Prepaid payment instrument (前払式支払手段) rules and consumer-law display. |
| 11d | **DECIDED (DECISIONS #14, #16)** May the monthly plan's mana (which resets) also buy 8-yen works (the seller earns real yen)? | Yes: one mana wallet, monthly mana spent first. | One simple wallet; the 88 yen paid for it. |
| 12 | **DECIDED (DECISIONS #16)** Test money vs real money | Hard separation: separate database, `test` flag on every money row, banner in the app, test accounts cannot exist in the real database; test payouts are marked TEST. | A mix-up of fake and real money is the worst failure; separation is cheap now and impossible later. |

## Batch E. Age, notifications, deletion

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 13 | **DECIDED (DECISIONS #16; legal L1/L3/L12)** Age rules | Real-money buy/sell 18+ only at launch; under 15: plaza locked to ダチのみ (decided); 15-17 after legal review and a guardian flow. Test mode has no age gate. | Safest start and easy to widen later; all of it is R-OPEN-13. |
| 14 | **DECIDED (DECISIONS #16)** Notifications | Reuse the old push for: unread chat (one per chat per hour at most) and a quiet private note when a work sells. Nothing else, no counts of keeps. | Push already exists; quiet by design (sales are private). |
| 15 | **DECIDED (DECISIONS #16)** Account deletion and privacy | One 'delete me' that removes works, files, collects, chat, plaza and heads; money records are kept for the legal period without the name; refunds on sold works follow DECISIONS #3; a data export request later. | One registry, one test that no table is forgotten; money records are required by law. |

## Batch F. Operations and migration

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 16 | **DECIDED (DECISIONS #17)** Observability | Structured logs, an events table, alerts on 5xx, slow requests and failed money checks, a nightly ledger check, backups with a restore drill before M4. | Money and chat need to be provable and recoverable. |
| 17 | **DECIDED (DECISIONS #17)** Existing test data | Do not migrate. Seed fresh test users and works in core; old Jupiter/Mercury posts stay in the old system (a read-only adapter only if the owner wants old posts to appear). | Migrating mixed old data recreates the confusion the new core is for. |
| 18 | **DECIDED (DECISIONS #17)** Heads, looks and Bati's brain | These stay in the old system for now; core only stores finished head files (`head_assets`) and the 2D chibi and reads them by user id. | Large, working, story-bound pieces; no need to move them to finish Moon<->Jupiter/Mercury. |

## Batch G. Moon screen and sign-off

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 19 | **DECIDED (DECISIONS #18)** Directions of the other planets around the Moon | Only Jupiter (lower-left) and Mercury (left) in release one; the others are decided when each planet is un-paused. | Sketch shows only three; unreleased planets do not appear anyway. |
| 20 | **DECIDED (DECISIONS #18)** Friends who never chatted, and the first screen | They appear in the far ring ordered by when you became ダチ; the ring shows 12 at a time. | Everyone is reachable without a separate list. |
| 21 | **DECIDED (DECISIONS #18)** NPC characters (parked) | No NPC in M1-M4. Test users are seeded and labelled `test`; NPCs return after the owner explains them. | Keeps story and NPC questions out of the foundation. |

## Batch H. Sign-off

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 22 | **DECIDED (DECISIONS #19)** Approve the design and start M1 | After A-G are answered: sign `CORE-DESIGN.md`, `MOON-UI.md` and `DECISIONS.md`; start M1 (plaza read for Jupiter and Mercury) first; no code before this. | DECISIONS #5. |
| 23 | **DECIDED (DECISIONS #19)** Order of the first milestones | M1 first, then chat (MC) and M2 together, then M3, M4; M5 only after legal. | Chat is the Moon's main feature and needs only M1; money comes last and is the riskiest. |
| 24 | **DECIDED (DECISIONS #19)** Who tests and how | Owner checks each milestone on the iPad with test accounts; a milestone is done when its contract tests pass and the owner has tried the flow; rollback = switch the flag off. | Small, visible steps; nothing irreversible before M5. |

Working approach (DECISIONS #11): foundations are decided on paper first; look and feel (Moon visuals, motion, friend ring, list usability, expression tuning, copy) is decided while building, on the iPad. Questions 19-20 (Moon screen details) are therefore answered during the first build, not before.
