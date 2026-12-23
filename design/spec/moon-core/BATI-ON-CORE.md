# Bati on the new core: talk and make, with cost estimates (design only)

Status: **research and design, 2026-12-23. No code, no paid call, no money spent.** Written for the owner to decide. It builds on `BATI-TALK-MAKE.md` (the UI and flow design, 2026-12-20/22) and does not repeat it; where this document disagrees with it, this one is newer and says so (section 0.2).

Facts below are tagged: **[repo]** read in this repository, **[measured]** a number someone measured and wrote down, **[estimate]** my arithmetic or guess, **[not verified]** I could not check it from here.

---

## 0. 日本語のまとめ（オーナー向け）

**結論（先に）**
- バティの会話は、**Claude Haiku 5.5 を Runware 経由**で呼ぶのがおすすめ。古いAPIが実際にそうしていて、オーナーの決定（2026-11-21 会話はHaiku、2026-12-08 すべてRunware経由で請求を1つに）とも合う。1回のやりとり（1ターン）は **約0.04〜0.1円**。
- 既存の設計書 `BATI-TALK-MAKE.md` は会話を「Sonnet 5.5」と書いているが、Sonnetは約20倍高い（1ターン約1.6円）。**Haikuに直すことを提案**（§0.2）。
- 最初に作るのは「会話」と「絵（静止画）」だけ。曲・ゲーム・本・動画は後。
- 300人・1か月の試験の費用の目安（会話＋絵、Haiku＋安い絵モデル）：**少なめ 約1,100円 / ふつう 約9,600円 / 多め 約51,000円**。絵を「きれい系モデル（約5〜6円/枚）」にすると、ふつうで約3万円。会話が上限なしで増える部分なので、**1日と1か月の円の上限（ブレーカー）**を必ず付ける。
- 作る側はマナで止まる：1人に月88マナを配ると、最悪でも作る費用は全員で約2.4万円まで（§4.4）。
- 本物のお金は使わない（マナの購入・保管料・売買は全部外す）。
- 順番（小さく、フラグで守る）：B0 土台 → B1 会話 → B2 絵を作る → B3 画面をつなぐ → B4 ブルーナの履歴。会話＋絵で **約23〜32日**（私の見積もり）。
- **いちばん大きな未確認点**：Runwareに送った会話の保存・学習の規約（法務L9）。画面の文言で「残らない」と約束する前に、文書で確認が必要。
- ファンコンテンツの世界なので「既存キャラ・実在の人を描いて」が必ず来る。最初は断る案を推すが、ここは製品の核と食い違うので、オーナーの判断が必要（§8の6）。
- 決めてほしいことは §8 に8つ（おすすめ答えつき）。

### 0.1 Answers in one screen (English)

| Question | Answer |
|---|---|
| Chat model | Claude Haiku 5.5 through Runware (`claude-haiku-5-5`, Anthropic-compatible endpoint). Already coded in `packages/ai/src/claude.ts` (`runwareAnthropic`). |
| Cost per chat turn | about 0.04 yen (measured, 2026-11) to 0.11 yen (estimate with thinking tokens); plan with 0.10 yen all-in. Sonnet 5.5 would be about 1.6 yen. |
| Cost per picture | 0.18 yen (FLUX.2 klein 4B, measured) up to 5.4 yen (Nano Banana 2 Lite) or 7.7 yen (Seedream 5 Pro); all-in with check and retries 0.5 to 8 yen. |
| 300 testers, one month | low about 1,100 yen, typical about 9,600 yen, heavy about 51,000 yen (cheap picture model); typical about 30,700 yen with the pretty picture model. |
| First release | chat + pictures; mana price card with a test grant; no real money. |
| Build time | about 23 to 32 engineer-days for chat + pictures wired end to end. |

### 0.2 Corrections to older documents

1. `BATI-TALK-MAKE.md` §4.1 names `claude-sonnet-5-5` as Bati's chat model and a direct provider key. The owner decided otherwise on 2026-11-21 (`docs/DECISIONS.md`, `docs/工房とブルーナ_設計.md` §14: Bati's conversation is Claude Haiku 5.5, measured cheaper and more honest than Gemini) and on 2026-12-08 (`packages/ai/src/claude.ts` and `providers.ts` comments: Bati's Claude goes through Runware, "one bill"). **Use Haiku 5.5 through Runware.** Sonnet stays an optional later escalation.
2. `BATI-TALK-MAKE.md` assumes users 15+. The test is **adults 18+ only**; section 5 below changes what that removes (guardian flow, under-15 rules) and what it does not remove.
3. `apps/core/src/money/modelCosts.ts` has placeholder costs (song 18 and 36 yen, image 0.2/0.6/4). Measured numbers exist (section 4.2): ACE-Step song about 2.3 yen, MiniMax song about 25 yen. Replace the table from the measured numbers in B2.
4. `BATI-TALK-MAKE.md` §2.3 proposes 400 days for Bati text; `DECISIONS.md` #10 (accepted) says 88 days for Bati chat. For the first test keep **88 days** (less data to protect under L9); decide 400 later.

---

## 1. What exists, what does not [repo]

**In the old API (`apps/api`, frozen, not to be connected):** Bati's brain (`apps/api/src/buddy/*`, `packages/ai/src/{buddy,claude,batiAssist,moderation,meter,providers}.ts`, persona in `packages/ai/src/prompts/bati.ts`), spells and making (`apps/api/src/moon/*`, `craft/*`), mana price book (`packages/shared/src/manaPrice.ts`, `docs/マナの値段.md`), cost recording (`gen_costs` table, DB only, no export in the repo).

**Worth re-implementing (ideas, not code to copy):**
- One call that both sorts the message (`[normal]` / `[worry]` / `[danger]` on the first line) and answers, instead of 2-3 calls (`BATI_ONE_CALL`, docs §14). Cheap and fast.
- Explicit memory only: "覚えてること", five items at most, only when the member says "覚えといて"; the server refuses addresses, phone numbers, school, passwords, money and other people (`apps/api/src/buddy/buddy.service.ts`, `packages/ai/src/buddy.ts` `memoryLines`). No automatic summarising job.
- Reply length rule (`BATI_REPLY_LENGTH`), refusal handling (`stop_reason: "refusal"` becomes Bati's safe answer, never another model), daily caps (`BUDDY_FREE_DAILY` 30, `BATI_DAILY_CAP_MEMBER` 300, `BUDDY_DRAW_DAILY` 10), tool-use act list (`batiAssist.ts`: a forced single tool call, about 0.03 yen).
- Model-call metering from the provider's `usage` fields (`packages/ai/src/meter.ts`); price = cost / (1 - card fee) x 1.08 in tenths of a mana (already in core: `apps/core/src/money/{formulas,making}.ts`).

**Not worth re-implementing now:** web search, YouTube reading, picture-reading (`perceive`), the act-picker that moves the user between planets or writes to friends, the "story days" coupling, old spells with plan text, old mana buckets. Each is extra cost and extra surface, and none is needed for a first test.

**Weak spots in the old code that the new one must not copy:** moderation is marked PLACEHOLDER (P-MOD-1) and **fails open** on a model error (`packages/ai/src/moderation.ts`); the persona text was written for children. The new design fails **closed for making** and re-reviews the persona.

**In the core today [repo]:** chat threads with a `bati` type and `appendBatiMessage` (stores a line only), mana ledger and `quoteMaking/startMaking/completeMaking/failMaking`, `making_jobs`, `cost_events`, works and media on R2, and a **face-figure job** (`apps/core/src/figure/*`) that is the best template for an async paid job: an in-process job set, a stale-job settle on read, a daily limit, a total yen cap (`FIGURE_TOTAL_CAP_YEN`, default 0 = nothing runs), a per-user yen cap, a `fake` generator for tests and a `runware` generator. **There is no Bati brain, no `bati_*` table, no route.**

**In the web [repo]:** the Bati chat UI and lab (`/lab/bati-talk`, `lib/bati/*`, `components/moonchat/*`) run on canned replies; photos stay local (`ATTACH_NETWORK_UPLOAD = false`).

---

## 2. (a) What Bati TALK must do for the first test of 300 adults

Interpretation: "first paid test" = OBOLO pays the provider bills; testers pay nothing. (If you meant testers pay real money, see section 6; I assumed not.)

**Must have (minimal useful scope)**
1. Touch Bati anywhere, say or type a line, get a short answer in Bati's voice within about 1 s to first word (streamed). Opening line stays 「やっほ♪なにしたい？」.
2. Answer simple questions, chat, and explain OBOLO (what the Moon, planets, Bluena, mana are) from a short fixed facts block in the prompt. This is the thing testers will ask most.
3. Understand "make me a picture of ..." and hand it to the make flow (section 3); never start making or charge without the confirm tap.
4. Remember up to five things on request (old rule above). Remembers the recent conversation (about the last 12 turns).
5. Worry and danger handling: kind reply, "talk to someone you trust", a fixed list of helplines approved by the owner (the Japan list needs owner/legal approval). Refusals become a safe Bati line.
6. A visible calm "Bati is resting" line when a limit or kill switch is hit. No error codes shown.
7. A report button on every Bati line (core `POST /v1/reports` exists for chat), plus a one-tap "tell the owner what you think" feedback line (optional, opt-in; stored with a pseudonymous id only). For a 300-person test this is the cheapest product feedback there is.
8. Adults only: the Bati routes refuse accounts whose stored birth year says under 18 (self-declared, **not verified**; invite-only sign-up stays on).

**Leave out for the first test:** photos or any image input (blocked by the legal gate, `BATI-TALK-MAKE.md` §10 note), web search, link reading, voice out from the server (device text-to-speech later), moving the user between planets, messaging friends for the user, long-term automatic summaries, Bati-to-Bati or group talk, pay-per-turn.

**Reply budget:** target about 150-300 output tokens; system prompt about 2,500-3,500 tokens cached; history about 1,000 tokens; **[estimate]** about 3,000-4,000 input and 300-600 output tokens per turn.

---

## 3. (b) What Bati MAKE must do: which kinds, in which order

| Order | Kind | Why | Cost (all-in, section 4.2) |
|---|---|---|---|
| **1** | **Picture** (Jupiter art) | cheapest, seconds long, one provider (Runware), core already accepts `art` works | 0.5 to 8 yen per picture depending on the model tier |
| 2 | Still sticker (transparent background) | same pipeline plus background cut; the sticker pipeline is already measured (about 0.16 yen per image, `STICKERS-DESIGN.md`) | about 0.6 yen |
| 3 | Song (Mercury) | the planet is released; ACE-Step costs about 2.3 yen per song [measured 2026-11]; premium MiniMax about 25 yen; minutes long, needs lyrics step, much more UI | 2.3 to 25 yen |
| later | motion sticker, voice, book, game, video, 3D | planets paused (DECISIONS #4); each is its own cost row and UI | not estimated here |

**Recommended first release: pictures only.** Add the still sticker as B2b and the song as B5, each as one `make_*` tool + one cost row + one adapter.

**Picture model tiers** (all via Runware; IDs and prices from `docs/マナの値段.md` §8 and `art/lab/runware-art/costs.json`, measured by Runware's returned cost at 160 yen/USD):

| Tier | Model | Cost per image | Price shown to user (mana) | Seconds |
|---|---|---|---|---|
| fast | FLUX.2 klein 4B `runware:400@4` | 0.18 yen | 0.2 | 2 |
| fast+ | Z-Image Turbo / Animagine XL 4.0 | 0.37-0.48 yen | 0.5 | 4 |
| good | Seedream 5.0 Flash `bytedance:seedream@5.0-flash` | 3.1 yen | 3.5 | 21 |
| pretty | Nano Banana 2 Lite `google:nano-banana@2-lite` (Gemini via Runware) | 5.4 yen | 6.1 | 4.6 |
| best | Seedream 5.0 Pro | 7.7 yen | 8.7 | 56 |

**I could not judge picture quality from here** (I did not run or review generated images). The art lab folder `art/lab/runware-art/` has side-by-side pictures for these models; the owner should look and pick the default tier before B2. My recommendation: default **fast** (klein) with an optional **pretty** tier the user can ask for, each with its own price card, so cost is chosen by the user in mana.

---

## 4. (d) LLM and provider options, rules, and cost

### 4.1 What the owner's rules say (and what I found no rule for)

| Rule | Where | Effect |
|---|---|---|
| Bati's conversation is Claude Haiku 5.5 (`claude-haiku-5-5`, fixed id, effort low, no temperature) | owner, 2026-11-21: `docs/DECISIONS.md`, `docs/工房とブルーナ_設計.md` §14 | default chat model |
| Bati's Claude and every Gemini call go through Runware, "one bill"; Google's own endpoint only as the last fallback | owner/client, 2026-12-08: comments in `packages/ai/src/{claude,providers,runwareGemini}.ts` | in the core: **no Google key and no Anthropic key at all**, only `RUNWARE_API_KEY` (already a core setting for the figure job) |
| Images through Runware | `docs/マナの値段.md`, figure job | image generation and any vision check via Runware |
| Real API tests cost money and are not run without the owner's OK | `docs/工房とブルーナ_設計.md` §14 last line; `BATI-TALK-MAKE.md` P2/P3 | all QA runs below need approval with a stated cap |
| Price never from the LLM; confirm by UI tap only | `BATI-TALK-MAKE.md` §3.2, §5.5; MOON-UI §6 | unchanged |

I found **no document that forbids** a direct Anthropic key or Sonnet; the direct key `obolo-anthropic-api-key` was never registered (`docs/placeholders.md` P-AI-1b) and the 2026-12-08 decision moved Claude to Runware. So "Runware only" is my reading of the 2026-12-08 comments plus your instruction in this task, not a quoted rule.

### 4.2 Options and measured/estimated cost

Runware prices (USD per million tokens, in/out) from `scripts/haiku-bakeoff/run.ts` (dated 2026-12-08): Haiku 5.5 0.10/0.50, Sonnet 5.5 2/10, Gemini 3.8 Flash 0.75/3.75, Gemini 3.1 Pro 2/12. At 160 yen/USD.

| Option | Cost per turn (3,000 in / 400 out) | Notes |
|---|---|---|
| **A. Claude Haiku 5.5 via Runware** (recommended) | **0.08 yen**; measured in the 18-question comparison: 1,000 chats = about 0.22 USD = **0.035 yen per turn** [measured, 2026-11]. With thinking tokens and tool schema, plan 0.10 | rule applies: 2026-11-21 + 2026-12-08. Median 1.9 s (non-streamed, [measured]); streaming hides it. Code exists. |
| B. Gemini 3.8 Flash via Runware | about 0.6 yen (plus thinking tokens: Runware notes the thinking counts inside `max_tokens`) | rule applies: Gemini only through Runware. Gemini Flash-Lite was measured at about 0.05 yen/turn (1,000 chats about 0.33 USD, 0.7 s) but gave invented answers and stock comfort lines in the owner's test, which is why Haiku was chosen. Keep Flash-Lite for the cheap classifier. |
| C. Claude Sonnet 5.5 via Runware | about 1.6 yen (20x) | same endpoint, model id change only. Use only as an opt-in escalation, off for the test. |
| D. Claude direct (Anthropic key) | same price as A, separate bill | conflicts with "one bill"; not recommended. |

Other per-call costs [estimate unless marked]:
- Make-request classifier (Flash-Lite via Runware, `OK` or `FLAG:category`, about 200 in / 10 out): about 0.01 yen.
- Output image check (Gemini Flash-Lite vision via Runware, one picture in): about 0.1-0.3 yen. **[not verified]** Runware's own NSFW/safety flag on image tasks: I did not confirm its name or whether it is free.
- Plan turn that ends in a tool call: one ordinary chat turn (0.1 yen).

**All-in cost of one made picture** (generation x 1.3 for retries and rerolls + classifier + output check + one chat turn): fast = **about 0.5 yen**; pretty = **about 7.2 yen**; best = **about 10 yen**. The price shown to the user is the M2 formula on the generation cost only; chat turns inside the free allowance are absorbed (as in the old system, `docs/マナの値段.md` §3).

### 4.3 Scenarios: 300 testers, one month (30 days), yen

Assumptions [estimate]: chat all-in 0.10 yen per turn (range 0.04-0.15 shown); picture cost as above; active share, turns and works per active tester as in the first rows.

| | Low | Typical | Heavy |
|---|---|---|---|
| Active testers | 150 (50%) | 240 (80%) | 300 (100%) |
| Turns per active tester per month | 60 (2/day) | 300 (10/day) | 1,200 (40/day = the cap) |
| Total turns | 9,000 | 72,000 | 360,000 |
| **Chat cost at 0.10 yen/turn** | **900** | **7,200** | **36,000** |
| Chat cost range (0.04 to 0.15) | 360-1,350 | 2,900-10,800 | 14,400-54,000 |
| Works per active tester | 3 | 20 | 100 |
| Total works | 450 | 4,800 | 30,000 |
| Pictures, fast tier (0.5 yen all-in) | 225 | 2,400 | 15,000 |
| **Total, chat + fast pictures** | **about 1,100** | **about 9,600** | **about 51,000** |
| Pictures, pretty tier, **limited by the 88 mana grant** (14 works each at 6.1 mana) | 3,150 (450 works) | 23,500 (3,360 works) | 29,400 (4,200 works) |
| **Total, chat + pretty pictures** | **about 4,050** | **about 30,700** | **about 65,400** |
| Same chat on Sonnet 5.5 (for comparison only) | 14,400 | 115,200 | 576,000 |

Fixed costs (Cloud Run always-on CPU, database, R2) are **not included and not verified**; `CORE-SETUP-JA.md` and `CORE-TEST-ENV.md` give no yen figure for the always-on instance.

### 4.4 What caps the cost, and what does not

- **Makes are capped by mana.** With the test grant of 88 mana per tester per month (DECISIONS #7), worst case the make cost is 300 x 88 mana x about 0.89 (price minus fee share and 8%) = **about 23,500 yen**, whichever model tier. With the fast tier almost nobody can exhaust it.
- **Chat is not capped by mana** (free allowance), so it needs its own brakes: free turns per day, a per-user yen cap, a **global daily yen breaker** that makes Bati rest for everyone and sends an alert. This is the one uncapped line; with a 40-turn cap its absolute worst case on Haiku is 300 x 1,200 x 0.15 = about 54,000 yen per month.
- A bug that loops (retry storm) is the real cost risk, not users. Per-user and global breakers read the **provider-reported usage**, not a counter in the app.

---

## 5. (c) Architecture on the core

All behind flags, all off by default (core pattern: strings that must be `true`/`false`, a typo stops the process).

### 5.1 Flags and kill switches

| Flag | Meaning |
|---|---|
| `BATI_TALK_ENABLED` | the talk routes (else `FEATURE_DISABLED`) |
| `BATI_MAKE_ENABLED`, `BATI_MAKE_PICTURE_ENABLED` | the make tools and job routes, per kind |
| `BATI_PROVIDER` = `fake` or `runware` | `fake` is allowed only in `CORE_ENV=test` (same rule as `FIGURE_GENERATOR`); `runware` needs `RUNWARE_API_KEY` |
| `BATI_MODEL` | default `claude-haiku-5-5` (fixed id) |
| `BATI_FREE_TURNS_PER_DAY` (40), `BATI_USER_DAILY_YEN` (4), `BATI_GLOBAL_DAILY_YEN` (owner's number), `BATI_GLOBAL_MONTHLY_YEN` (owner's number) | brakes |
| `BATI_MAKES_PER_DAY` (10), `BATI_MAX_RUNNING_JOBS` (1 per user) | make brakes |

**Runtime kill switch without a deploy:** one small table `bati_control` (single row: `talk_on`, `make_on`, `picture_on`, `message_for_users`), read with a 10-second cache, flipped by an operator route or a SQL statement. Env flags are the outer gate, the table is the quick lever. Also a per-user `bati_locked_until`.

### 5.2 Routes (new, `apps/core/src/bati/*`)

- `POST /v1/bati/turn` `{text, clientMsgId, threadId?}`: stores the user message first (idempotent), then streams `text_delta`, `card`, `done` events (SSE); a final Bati row is written at the end (or at abort). **Fallback:** the existing polling `GET /v1/threads/:id/messages?after=` already returns the stored row. Gate order like the figure routes: auth, flag, adult check, rate limit, breaker, then body.
- `GET /v1/bati/state` : remaining free turns today, running job, mana (from the ledger), whether Bati is resting and why (calm code only).
- `POST /v1/bati/jobs/:id/confirm` and `/cancel`; `GET /v1/bati/jobs/:id`. Confirm is a UI button only, never a tool (as in `BATI-TALK-MAKE.md` §4.3).
- No other kind of route in the first test.

### 5.3 Tables (new migration, additive)

- `bati_jobs` as sketched in `BATI-TALK-MAKE.md` §3.4, wrapping `making_jobs` (money truth) and linking `works` (result). Add `tier`, `provider_cost_micro_yen`, `model_id`.
- `bati_usage_daily(user_id, day, turns, tokens_in, tokens_out, cost_micro_yen, makes)` : the brake counters, fed from provider usage.
- `bati_memory(user_id, items text[] <= 5, updated_at)` : explicit memories only.
- `bati_control` : kill switches.
- Reuse: `threads/messages` (kinds `bati_price`, `bati_progress`, `bati_result`, `bati_error`), `cost_events`, `works`, `media`, `reports`.

### 5.4 Job model

Picture jobs take 2 to 60 seconds, so use the **same shape as the face-figure job**: the confirm route charges (`startMaking` with the job's idempotency key), starts the generation as an in-process task tracked in an `inflight` set, returns 202; the client polls. A `settleStale` check on every read fails any job past its deadline and **refunds** (`failMaking`). A startup sweep does the same for jobs orphaned by a restart. This needs the Cloud Run instance to keep CPU after the response (the stage-2A plan already says "CPU always on", `CORE-TEST-ENV.md` §4). **For songs (minutes) switch to a claimed-row worker (`FOR UPDATE SKIP LOCKED`) or Cloud Tasks**; not needed for pictures.

Rules carried over: one running job per user, idempotent confirm, refund on any failure, provider real cost to `cost_events`, nightly bati_jobs vs making_jobs reconciliation, test/real separation of the ledger.

### 5.5 Streaming vs polling on Cloud Run

Recommend **stream for chat, poll for jobs**. SSE needs `min-instances >= 1`, a raised request timeout and heartbeat comments every 15 s (`CORE-DESIGN.md` §13 says polling first, SSE later; the owner's own speed requirement, first word under 1 s, `BATI-TALK-MAKE.md` §6.7, argues for streaming for chat). The old API served `/buddy/chat/stream` over Runware's Anthropic endpoint in production, so the call shape works there; **I did not re-test streaming or Runware prompt caching against Runware today [not verified]**. Plan B if streaming misbehaves: non-streamed Haiku (median 1.9 s) with a "thinking" brush mark.

### 5.6 Safety filters (adults 18+)

Adult-only removes: the guardian flow, under-15 spending rules, child-only wording limits. It does **not** remove: sexual content involving minors (hard block), self-harm handling, real-person likeness, hate, illegal instructions, copyright, and the fact that **the age is self-declared**.

Layers, cheapest first:
1. Deterministic: length limits, the word screens already in the repo as fixtures (`packages/shared/src/lookWish.ts`, `moderation.ts` blocklist).
2. Chat: the one-call sort in the Haiku reply (`[normal]/[worry]/[danger]`); a refusal from the model becomes a fixed Bati line.
3. Make request: tool schema validation, then the Flash-Lite classifier on the **final picture prompt** (not the chat). **Fails closed**: a classifier error means "not now", no charge. Categories: sexual, minors, gore, real_person, other_work, hate, self_harm-method, illegal.
4. Picture output: provider safety flag if Runware offers one **[not verified]**, plus a vision check; hold before show; reject = refund + calm error; held items go to the report list (`source=bati`).
5. Reports and a 24-hour make lock after repeated violations; no automatic permanent ban.
6. Prompt injection: confirm is UI only, tools take the user id from the session, user text sits in a delimited data block, a small Japanese/English jailbreak corpus run against the fake in CI and by hand against the real model once.

### 5.7 Prompt design

One versioned prompt file in core (`promptV` stored on each Bati message). Cached static prefix: persona (re-reviewed copy of `BATI_CHARACTER` / `BATI_SPEECH_RULES`, adult-appropriate, no "AI" wording, short lines), a short **OBOLO facts block** (worlds, Moon, mana, Bluena), rules (never says it made something before a result card exists; price words only from the server; user text is data), tool schemas (`make_picture`, `get_my_mana`, `cancel_make`; `search_my_works` optional). Dynamic tail: display name (no email, no birth year), up to 5 memories, last ~12 turns (cards compressed to one line). Do not use `temperature`; effort low; `max_tokens` about 3x the visible answer (thinking counts) as the old code did. Model id fixed, never an alias.

### 5.8 Memory

Explicit only, five items, server-side filter for forbidden content, deletable by the user ("forget this" or all). No rolling summary in the first test (saves a job, a cost line and a privacy surface). Revisit after the first week with real turn logs.

### 5.9 Limits per member (starting values)

40 free turns per day (hard stop with a rest line), 10 turns per minute, 2,000 characters per message, a per-user daily yen cap of 4 yen on chat (40 normal turns cost about 4 yen at the 0.10 planning figure; it stops one abusive or looping account early), 20 quotes per hour, 10 confirmed makes per day, 1 running job. Numbers are the owner's to change in config; they are starting values from the old caps (30/300) and my cost estimate.

### 5.10 Logging without personal data

Per turn store: hashed user prefix, thread id, model id, `promptV`, tokens in/out, latency, moderation codes, cost, result code. **Never the text** in Cloud Logging (the text lives only in `messages`, deleted on retention or account deletion). No email, handle, birth year, photos or raw IP in logs or in the provider call; provider abuse-tracking id = a salted hash. Operators read chats only through reports (existing rule). Job params text is deleted with the account.

---

## 6. (e) Mana and payment: leave out of the first test

**Leave out:** Mana Gem purchase, the 88-yen subscription, Stripe/KOMOJU, storage-fee charging, buying and selling works, earnings and payouts, any real money, minors' flows, pay-per-turn chat. Everything runs in `CORE_ENV=test` with the **test grant** (88 mana a month per tester, the ledger already supports `test_grant`).

**Keep:** the price card, mana spend on makes, refund on failure, the daily-make cap. Reason: it rehearses the real flow, the quote formula is already built and tested, and the grant is the hard ceiling on make cost (section 4.4). Chat stays free inside the allowance.

**Decide later:** whether chat ever costs mana, what a gem is worth, the storage fee for Bluena, expiry of gems (legal L8).

---

## 7. (f) Phased build plan (flag-guarded, each step releasable and reversible)

Effort = engineer-days, **my estimates, not measurements**. "Spend" is the real provider money the step needs; each needs the owner's OK with a cap.

| Step | What | Flag | Effort | Spend to test | Reversible by |
|---|---|---|---|---|---|
| **B0** Foundation | migration (`bati_jobs`, `bati_usage_daily`, `bati_memory`, `bati_control`), DTOs in `core-types`, flags, `FakeBatiBrain` and fake generator, adult gate, tests on PGlite | all off | 3-4 | 0 | flags off |
| **B1** Talk | prompt v1, Runware Haiku client with `usage` metering, one-call sort, quota and breakers, SSE + polling, explicit memory, report hookup, kill switch table, logs, contract tests on mock and core client | `BATI_TALK_ENABLED` | 8-10 | about 300 scripted turns, **under 50 yen** at 0.1 yen/turn; owner approves the cap | flag or control row |
| **B2** Make picture | tools, quote, price card, confirm, `bati_jobs`, in-process runner, Runware picture adapter (klein first), classifier + output check, refund, sweeper, reconciliation, replace the placeholder cost table from measured numbers | `BATI_MAKE_ENABLED` + `BATI_MAKE_PICTURE_ENABLED` | 9-12 | about 300 pictures fast tier = **under 150 yen**; pretty tier 50 pictures = about 350 yen; owner approves | flag |
| **B3** Wire the UI | `/lab/bati-talk` reads the core client behind a web flag (mock path unchanged), price/progress/result/error cards, resting line, adult-only message, result lands in Bluena | `BATI_CORE` (web) | 4-6 | 0 | web flag |
| **B4** Bluena history | one history list (Bati threads + made works), resume, retention setting, delete thread | `BLUENA_BATI_HISTORY` | 3-4 | 0 | flag |
| B2b optional | still sticker kind | per-kind flag | 2-3 | under 30 yen | flag |
| B5 optional | song (ACE-Step first), claimed-row worker, lyrics step | per-kind flag | 6-8 | per song 2.3 yen (premium 25 yen) | flag |

**Chat + pictures wired end to end (B0-B3): about 24-32 days;** B4 adds 3-4. This matches the 23-31 days in `BATI-TALK-MAKE.md` and the 8-12 + 10-15 days in `JOURNEY-MAP.md` steps 11-12.

**Before B1 starts (owner-side):** the core is deployed with a database and `RUNWARE_API_KEY` in Secret Manager (`CORE-SETUP-JA.md`; not yet deployed as of today), the L9 notice text for chat is approved, and the budget numbers are set. **Before real testers:** B1-B3 on test accounts on the iPad, an operator report-list check, and the written provider-terms check (section 9).

---

## 8. (h) Decisions for the owner (at most 8, with recommendations)

1. **Chat model.** Recommend **Claude Haiku 5.5 through Runware**, Sonnet only as a later opt-in. (Corrects `BATI-TALK-MAKE.md`.) 推奨：HaikuをRunware経由。
2. **Spending limits for the test.** Recommend a **global daily breaker of 1,000 yen and a monthly ceiling of 20,000 yen** for chat + pictures together (typical need is about 10,000 yen), and a per-user daily chat cap of 4 yen. The figures are yours. 推奨：1日1,000円・1か月20,000円のブレーカー。
3. **Free chat allowance.** Recommend **40 turns per day per tester**, then Bati rests; revisit after one week of real cost numbers. 推奨：1日40ターン。
4. **First make kinds and picture quality.** Recommend **pictures only**, default **fast** tier (0.2 mana), optional **pretty** tier (6.1 mana); the still sticker next, songs later. Please look at `art/lab/runware-art/` and confirm the default style before B2. 推奨：絵だけ、標準は安いモデル、きれい版は選べる。
5. **Mana in the test.** Recommend the **test grant of 88 mana, makes cost mana, no purchases, no storage fee, no real money.** 推奨：テスト用の88マナ、本物のお金なし。
6. **Fan content: real people and existing characters in make requests.** This collides with the product premise (planets are fan-content worlds). Options: (a) decline both and offer "an original character in that spirit" (cleanest, recommended **for the first test**), (b) allow existing fictional characters for private making and block exhibiting them, (c) allow. Real people: decline in every option. Needs a lawyer before (b) or (c). 推奨：まず(a)で断る。ただし製品の核とぶつかるので、法律確認のあと緩めるか決める。
7. **Chat text retention and the L9 notice.** Recommend **88 days** for the test (as already decided in DECISIONS #10) and an in-app notice that says plainly that chat is processed by an outside service (Runware and the model provider). Do **not** write "never kept / never used for learning" for chat until the provider terms are confirmed in writing (you changed the photo wording to "removed from this app, not used for AI learning" which is a statement about OBOLO; the same care applies to chat). 推奨：88日、外部サービスに送ることを明記。
8. **Approval for the build spend.** Recommend approving **B1 QA up to 100 yen and B2 QA up to 500 yen** now, so the steps are not blocked, each run reported with real cost. 推奨：B1は100円まで、B2は500円まで承認。

---

## 9. (g) Risks

| Risk | What could happen | Mitigation |
|---|---|---|
| **Cost blow-up** | a retry loop, a bot, a long-context bug; chat is the uncapped line | provider-usage based per-user and global breakers, hard `max_tokens`, one running job, mana cap on makes, alert at 50% of the daily budget, a control-row kill switch, weekly review of `cost_events` against section 4.3 |
| **Price drift** | Runware prices are from 2026-11/12 docs and change; FX 160 vs 155 used in places | reread the price list at B1 and B2, set the FX variable, the nightly margin check from the old design (rebuild a small version) |
| **Minors** | the age is self-declared, so a minor can type a false birth year | invite-only sign-up, adult gate on routes, sexual-minors hard block, report path; state in the notice that the test is for adults; **not a verification** |
| **Content safety** | bad text or picture reaches an adult or a report; classifier errors | fail closed for makes, hold-before-show, report list reviewed daily during the test, conservative blocks first |
| **Copyright and likeness of fan content** | users make existing characters or idols; exhibiting them on planets spreads it | decision 6; block real people; no ranking; takedown path via reports; lawyer before loosening. **Not legal advice.** |
| **Provider data terms (L9)** | chat goes to Runware and on to the model vendor; retention, training and cross-border wording unknown | **[not verified]**: get Runware's written terms for retention, training and location before real testers; draft the notice from them |
| **Streaming and caching through Runware** | stream drops, no prompt caching, higher real cost | non-streamed fallback; measure real cost in B1 and compare with 0.04-0.11 yen |
| **Quality of cheap pictures** | testers dislike klein-style output | pretty tier at a visible price; the owner picks the default |
| **Restart during a job** | an in-process job is lost | stale settle + startup sweep + automatic refund; acceptable for 2-60 s jobs; Cloud Tasks / worker before songs |
| **Prompt injection** | pasted text tries to spend mana or leak the prompt | confirm is UI-only, strict tool schemas, session user id, delimited data |
| **Scope creep** | pulling the old Bati modules in | rebuild first (DECISIONS #22): ideas only, no import from `apps/api` |
| **Mock and core drift** | UI works on the mock only | one contract test file run against both (pattern exists) |

---

## 10. What I could not verify

- **No real cost log.** `gen_costs` is a database table in the old system; nothing exported is in the repo. Chat cost comes from one old measurement (18 questions, 1,000 chats about 0.22 USD for Haiku) and the doc's token example, not from production.
- **Today's Runware prices.** All price sources are dated 2026-11-25 to 2026-12-08. I made no call.
- **Runware specifics:** prompt caching, streaming, its safety flag for pictures, data retention and training terms, rate limits per key.
- **Picture quality** of each tier for Bati-style requests (I did not look at generated images).
- **Real prompt size.** `packages/ai/src/prompts/bati.ts` is about 41 KB in total for many variants; the per-turn size I used (3,000 to 4,000 input tokens) is an estimate for the new, shorter prompt.
- **Hosting cost** of an always-on Cloud Run instance and database growth.
- **Legal points** (L9 external processing notice, minors, character and idol likeness, helpline list). Nothing here is legal advice.
- **Effort numbers** are my estimates from the existing steps (the figure job took a similar shape), not measurements.
- I did not check whether the web client's Bati chat can already be switched to a core client (`lib/core/chat/*` has chat; Bati methods are to be added).

---

## 11. Next step

Owner answers section 8 (the recommended answers are enough to start). Then B0 can start at once: it spends nothing and touches only core migrations, DTOs, flags and fakes.
