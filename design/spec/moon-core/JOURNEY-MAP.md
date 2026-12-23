# Journey map: from "make my profile" to "my things are on my planet and in Bluena"

Status: READ-ONLY AUDIT, written after R147 (tip `50433adcd`). No code was changed, no paid API was called, no money spent.
Purpose: one page the owner can use to decide the BUILD ORDER. Plain English. Everything below was read from the branch with `git show` / `git grep`; I did not run the app, so "works" means "the code and the docs say so", not "I saw it on an iPad". Things I could not verify are marked **(unverified)**.

Legend for status: **REAL** = server-backed and used by real members today (old API); **MOCK** = works only locally (lab, `?mock`, localStorage, in-memory); **PARTIAL**; **MISSING**.

---

## 0. The big picture in 8 lines

1. **Production today = the OLD system** (`apps/api`, NestJS, login + profile + look/face pipeline + old Bati + old Jupiter/Mercury posts + old Bluena saves). It is frozen (no new work there).
2. **The new core (`apps/core`, Fastify) is OFF in production** (the web only talks to it when `NEXT_PUBLIC_CORE_URL` is set AND `?core=1`; default is off). It has: users (id copied from the old login via a token bridge), friendships, blocks, media, works, plazas, head_assets, chat (DM / group / bati thread storage), mana/making ledger, works create/post.
3. **The core has NO sign-up / profile-write route.** The only write on a user is `PUT /v1/me/friends-only`. Name, birth year come from the old API on first sight; `member_color` is a column nothing writes (seed only).
4. **Member colour has no server field in the old API at all** (zero hits in `apps/api`). It exists only as: a core column (empty), a deterministic hash helper, and URL preview flags (`?mc=<id>&robe=whitish|full`).
5. **The 3D avatar, 2D chibi, stickers are all LAB pipelines** (GitHub Actions scripts on 12-15 fictional people). The server job for the 3D head exists as a skeleton behind `HEAD3D=testers`; chibi2d is `CHIBI2D_ENABLED=false`; stickers are an experiment.
6. **Bluena/collection, placement, attachments, Bati talk/make in the NEW Moon are mock/local** (mock collection model, localStorage/in-memory placement, `ATTACH_NETWORK_UPLOAD=false`, no Bati brain in core).
7. **Chat is the furthest along**: core has real chat routes + a web adapter with the same rules as its mock (flag-gated, M1/MC done in tests; never deployed).
8. **Legal gate**: nothing with a real face photo may reach a server / external AI until L1-L12 are cleared (the lawyer list is in `SIGN-OFF.md`). The old API already sends photos to the painter today under its own consent rules (M-R247/248) - that is existing production behaviour, not something the new core may copy yet.

---

## (a) The journey as numbered stages

### Stage 1. Create account + profile (name, face, member colour, robe style)

| Part | Status | Key files | Data lives | Blocks it |
|---|---|---|---|---|
| Login (email + one-time code) | **REAL (old API)** | `apps/api/src/auth/*` (`request-code`, `verify`), `apps/web/lib/auth.tsx`, `components/RequireAuth.tsx` | Redis session `sess:<token>`; users table | Core design (DECISIONS #9) wants passkeys + step-up; not built. Core only reads the old session through `apps/core/src/auth/bridge.ts`. |
| Invite-only sign-up | **REAL (old)** | `app/invite/[code]`, `app/admin/invites` | old DB | Decided to stay invite-only for the 300-person test (Q1b). |
| Name (display name), birth year | **REAL (old)**; copied into core on first sight (`core/auth/users.ts upsertFromOld`) | `apps/api/src/users/users.controller.ts` (`PATCH /me`), `onboarding_json` | old `users` | Core cannot edit them; name changes only via old API. |
| Onboarding story screens (Bati egg, voice, look maker, seal, etc.) | **REAL (old)**, story-bound | `components/onboarding/*` (LookMaker, SealGate, StoryDay...) | `onboarding_json` | Tied to the old story ("Moon Day 2 profile step"); not designed for the new Moon. Whether it is reachable from the new Moon flow **(unverified)**. |
| Photo/age consent | **REAL (old)** | `apps/api/src/voice/media-consent.ts` (`canUseMedia`): never under 13, 13-15 only with guardian consent, 16+ own consent; "no photo" branch exists | `users.consent_*`, `guardian_consent_*`, `onboarding_json['consent.media']` | Self-declared age only (L4). Core stores only `birth_year` and computes the age band at read time. |
| Face registration | **REAL (old), flag-limited** | `apps/api/src/look/look.service.ts`, `persona7.service.ts`, `p7/*` (YuNet + SFace likeness gate); photo never stored (16-hex hash only) | painted heads in old media store | `PERSONA7=off` by default; on only after "Cosmos" story step or for testers (`persona7On`). |
| **Member colour (8 colours)** | **MISSING as data**; design + preview only | `design/spec/moon-core/MEMBER-COLOR.md`, `lib/planet/memberColor.ts`, `lib/memberColor/previewFlag.ts`, `robeRecolour*.ts`, `components/moon3d/memberTint.ts` | nowhere persisted. Core `users.member_color` column exists, never written. | No picker screen, no write route, no old-API field. Owner decided: new profiles must pick one of 8; existing users stay untinted until they pick (MEMBER-COLOR §9). |
| **Robe style (whitish / full)** | **MISSING as data**; preview only (`?robe=whitish|full`, shipped in R146 as dormant code) | `robeRecolour.ts`, `FlatFigure.tsx` | nowhere | Same as above, plus the 3D robe tint is only for sofa/rocket today (`memberTint.ts`); 3D body robe recolour is in the member3d lab only. Second cue for colour-blind users (planet icon by the name) is a REQUIREMENT for the profile screen, not built. |
| Profile screen in the new Moon | **MISSING** | none (`components/planetTemplate/Profile.tsx` is an old planet template, not this) | - | Needs design + the write route. |

### Stage 2. From the profile, the avatars are made (3D per planet, 2D chat figure, stickers)

| Part | Status | Key files | Data lives | Blocks it |
|---|---|---|---|---|
| Painted 2D head from photo / words / animal | **REAL (old), flag-limited** | `apps/api/src/look/*`, `p7/*` | old media (`users.avatar_url`, `chibi_pic_url`, `planet_figures`, `onboarding_json`) | See Stage 1 consent. |
| Per-planet 2D figures (768 px PNG per planet) | **REAL (old)** | `apps/api/src/look/figures.ts`, `figures.service.ts` | `users.planet_figures` | Old pipeline; not read by the new Moon. |
| 3D head (R/M/S tiers + head cards) | **PARTIAL**: lab proven (15 fictional people, GO with 4 fixes); server job = skeleton | `design/spec/user-head-pipeline.md`; `apps/api/src/look/head3d*` (`HEAD3D=off|testers`), `scripts/head3d/*`, `scripts/planet-mini/*`, `.github/workflows/head3d-e2e.yml` | `media_objects` kind `head3d` `head3d/<shard>/<userId>/<v>/<tier>` (old); core mirrors via `head_assets` + `GET /v1/users/:id/head` | Owner OK for real members not given; legal L7 (minors' face/head 3D data as personal data). Core stores finished files only (DECISIONS Q18). |
| 3D avatar in the Moon plaza | **MOCK/lab bodies**: `createPlayerAvatar` builds the shared planet-mini robe body + a sample head (`public/lab/planet-mini/heads/*`) | `components/moon3d/avatar.ts`, `components/lab/planetmini/scene.ts` | static sample files | No per-user head is loaded from core for the viewer; friends in the ring use colour + head version fields only. |
| "3D avatar for each planet" | **By design = nothing extra**: shared body/forms per planet (butterfly, cloud, crane, jelly...) + the user's one head | `lib/trip3d/friendKits.ts`, `components/meadow/*` | static | Only the head costs per user. Per-planet bodies are shared files (already made). |
| 2D chibi figure (4.3 heads, chat/tap card) | **PARTIAL (lab)**: `CHIBI2D_ENABLED=false`, nothing shipped reads it | `design/spec/chibi2d.md`, `scripts/chibi2d/make.mjs`, `lib/user/chibi2d.ts`, 12 samples `public/lab/chibi2d/` | planned: next to the head version folder | Not wired; "record `look.head3d.chibi2d` not stored yet". |
| Moon chat figure (FlatFigure) | **MOCK data**: uses lab chibi sheets + preview recolour | `components/moonchat/FlatFigure.tsx` | static | Same as above. |
| Stickers (3 looping motion stickers per user) | **LAB / design**: pipeline measured (~¥2 per user), format decided (WebP sprite sheet), not wired | `STICKERS-DESIGN.md`, `MOTION-STICKERS.md`, `scripts/stickers/make.mjs`, `lib/motionsticker/spec.ts`, `/lab/motion-stickers` | planned: per-user media | Needs the chibi (input) first; hood-up gate gap noted (needs a cheap vision check). |
| Member-colour recolour of 2D robe | **Preview only** (R146) | `lib/memberColor/*` | - | Needs the profile field (Stage 1). Decision pending: robe pattern R1/R2/R3 (MEMBER-COLOR §10, strength "pending"). |

### Stage 3. What the user makes flies to their planet / is saved / shows in Bluena

| Part | Status | Key files | Data lives | Blocks it |
|---|---|---|---|---|
| Making a work (art, song) with cost + mana | **PARTIAL (core, never deployed)**: `quoteMaking/startMaking/complete/fail`, `POST /v1/works`, `/v1/works/:id/post` (88 h), media upload (`/v1/media`). Placeholder model costs | `apps/core/src/money/*`, `routes/making.ts`, `routes/works-create.ts`, `works/*` | core Postgres (`works`, `work_versions`, `media`, `making_jobs`) | Core off; model costs are placeholders; only `art` and `song`. No real generator is called by core (an "internal no-charge" route is designed for old generators as black boxes). |
| Work appears on the planet (plaza read: Jupiter, Mercury) | **PARTIAL**: core read routes + web adapter, flag-gated, tested locally; **old** production planets work with old posts | `routes /v1/plazas/*`, `lib/core/corePlazaProvider.ts`, `mapping.ts` | core DB (seed data only) | Deployment of core to the test environment (M1 iPad check) not done by the owner yet (`M1-IPAD-CHECK.md`). |
| Placement of 3D items in the plaza (8 spots) | **MOCK/local**, behind `?place=1` | `lib/moon3d/itemPlacement.ts`, `placementStore.ts`, `PLACEMENT.md` | browser localStorage only (`moon3d.place.v1`; plus a fake "mock server" store, also in localStorage) | No server table; user-made models "later, not built". |
| Bluena = collection (folders, bundles, bag meter) | **MOCK**: pure model + lab UI on mock data (`?data=mock`) | `lib/moon3d/collectionModel.ts`, `components/bluena/*`, `components/moon3d/DomeBrowser.ts`, `COLLECT-FOLDERS.md` | memory only | Core has **no** `collects` / `folders` tables or routes (designed for M3). Old production has `bluena_saves` (old Bluena, different shape; not migrated by decision #17). |
| Old Bluena (production) | **REAL (old)** | `app/bluena`, `components/bluena/*`, `apps/api bluena_saves` | old DB | Frozen. The new Moon does not read it. |

### Stage 4. Glue: save/load, Bati talk, Bati + user make content, attachments, friends chat

| Part | Status | Key files | Data lives | Blocks it |
|---|---|---|---|---|
| Friends chat (DM / group) | **PARTIAL, furthest along**: core routes (threads, messages, unsend, read, mute, reports, blocks, ring), polling `changes`, web `chatClient` + `chatMock` with equal rules; not deployed | `apps/core/src/chat/*`, `lib/core/chat/*`, `components/moonchat/*` | core DB (when on) | Core off; push notifications for unread not wired to core; moderation hooks for media not built. |
| Bati conversation (talk) | **Old: REAL** (old Buddy brain, 88-day purge). **New: MISSING** the brain: core can store a `bati` thread but `appendBatiMessage` only saves a line someone else wrote | `apps/api/src/buddy/*`, `bati_rooms`; core `POST /v1/threads/bati`; design `BATI-TALK-MAKE.md` | old DB / core `messages` | LLM call, prompt, tools, quotas, moderation in core all missing (BATI-TALK-MAKE §1.2); legal L9 (external model, privacy notice). Estimated 23-31 days for the first release (design doc), 4-5 days for a look-only prototype. |
| Bati + user make content | **Old: REAL** (atelier `makers.ts`, Runware pictures, songs). **New: design only** | `components/atelier/*`, `apps/api/src/look`, `compose`; `BATI-TALK-MAKE.md` | old DB | Needs the new Bati brain + price card (server computes price, user confirms, mana charged after OK, full refund on failure). |
| Attachments (photo/video) in friend chat and Bati chat | **MOCK** (R147): tray, draft, bubble, viewer, save-to-Bluena, unsend policy A all work locally; nothing is sent | `lib/moonchat/attach.ts` (`ATTACH_NETWORK_UPLOAD=false`), `attachMsg.ts`, `AttachBubble.tsx`, `MediaViewer.tsx`, `ATTACHMENTS.md` | device only (object URLs) | **Legal gate L1-L12 (real faces)**; core media upload exists (`/v1/media`) but the "reviewed upload path" (classifier, report record with thumbnail hash, EXIF strip is done client side) is not built. |
| Save / load, persistence of "my stuff" | **PARTIAL**: core persists works/chat/plaza; **nothing persists** member colour, placement, Bluena folders, stickers in the new Moon | see above | - | Same as Stage 3 and Stage 1. |
| Unread mark, expressive chat, motion | **REAL code, local** | `moonmark/*`, `lib/talk/*` | - | independent of the server. |

---

## (b) Glue connections between stages

| # | Connection | Status | What is missing |
|---|---|---|---|
| G1 | Sign-up/profile -> `memberColor` + robe style saved on the user | **MISSING** | Profile screen + write route in core (`PUT /v1/me/profile`) + migration note: existing users untinted until they choose (decided). |
| G2 | Profile -> core user row (name, birth year, id) | **REAL (bridge)** | One-way copy from old API; fine until the old login is retired. |
| G3 | memberColor -> robe recolour in 2D chat figure | **PARTIAL** (preview flag only) | Read the saved field instead of `?mc=`; pick robe pattern. |
| G4 | memberColor -> sofa, rocket, 3D robe tint | **PARTIAL** (sofa + rocket built; strength decided; 3D robe tint in lab) | Same field; "mine" uniform from profile. |
| G5 | memberColor -> friends' robes in the ring/plaza | **PARTIAL**: ring DTO already carries `memberColor`, `friendColour()` reads it | Value is always null until G1 exists. |
| G6 | Look/face -> 3D head -> plaza hero and friends | **PARTIAL**: head pipeline (lab), core `head_assets` + `GET /v1/users/:id/head` exist | Server job for real members (flag + owner OK + L7), a loader in the Moon that fetches the viewer's own head instead of sample heads. |
| G7 | Head -> 2D chibi -> stickers | **PARTIAL (lab chain, nothing wired)** | Chibi wire-up (flag off), sticker step needs chibi + vision check; store per user. |
| G8 | Work made (Bati) -> saved to My works -> flies to planet | **PARTIAL** (core `works` + `post`; design `BATI-TALK-MAKE` P3) | New Bati brain; real generator behind the core's internal route. |
| G9 | Work -> Bluena "made by me" row | **MOCK** | Core `collects/folders` (M3). Rule decided: creation thread with 2+ works = one versions bundle. |
| G10 | Friend's attachment/work -> "しまう" -> Bluena "collected" row | **MOCK** (R147) | Server copy + idempotency + quota + unsend-removes-copy (policy A decided). |
| G11 | Chat attachment -> upload -> friend sees it | **MISSING (gated)** | `ATTACH_NETWORK_UPLOAD` stays false until legal path; media classifier. |
| G12 | Bati chat <-> Bluena history list | **MISSING** | Bluena listing of bati threads next to friend threads (BATI-TALK-MAKE P4). |
| G13 | Mana charge/refund on making | **PARTIAL (core ledger + tests, placeholder costs, test money only)** | Real unit costs; M5/legal before real money. |
| G14 | Account delete -> remove everything | **PARTIAL**: old `DELETE_PLAN` real; core delete designed (CORE-DESIGN §7) | Verify core path when core goes live **(unverified)**. |
| G15 | Placement of items -> saved per user | **MISSING server side** | Table + route; first release draws only own items. |

---

## (c) Risks

### Minors (the app targets 15-20)
* Existing rules: old API: never under 13, 13-15 only with guardian consent, 16+ own consent. Core design: under 15 forced "ダチのみ", 15-17 start with ダチのみ on, real-money buy/sell 18+ only. Age is **self-declared** (L4: no verification yet).
* If the audience really is 15+, the "under 13/under 15" branches should be rare, but nothing blocks a younger person typing a different birth year. Decide whether to keep the soft gate or add a hard one (owner question Q1).
* Attachments from minors, minors' 3D head data (L7), minors in chat with strangers (blocked by design: friends only), minors selling (18+ only).

### Real face photos (legal L1-L12 must pass first)
* A real photo may go to a painter (Runware / GPT Image), a likeness model (local SFace - local, not external), Tripo (receives the painted head views, not the photo, by design). The old API already does this in production under its consent rules. **Rule for new work: no real photo goes through any NEW server path or external AI until L1-L12 are cleared.** The relevant items are L1 (visibility by age), L4 (guardian consent / age check), L7 (minors' face/head 3D data), L9 (Bati's LLM sees chat content), and the rest for money. Attachments (`ATTACH_NETWORK_UPLOAD`) fall under the same gate.
* Mitigation already designed: photo never stored (hash only), 3D job starts from the painted head, not the photo, hats removed, flagged cases kept in 2D.

### Cost of generation per user (yen; owner's reference: ~¥10-12 per Runware image, ¥46.5 per Tripo run)
| Item | Per user | Basis |
|---|---|---|
| Painted 2D head from photo (old look pipeline, Persona v7 f/r/l + likeness retries) | **~¥13 documented if none exists; the 8 persona bodies + retries: UNKNOWN (I did not find a committed figure)** | `user-head-pipeline.md` §7 (+13 line only) |
| 3D head (chibi front + left/back + Tripo 20k + critics + CPU) | **~¥52 low / ~¥60-65 typical (measured ¥60.4 mean of 15 lab people) / cap ¥120** | `user-head-pipeline.md` §7, §12. Tripo = ¥46.5-47 of it. |
| 2D chibi picture | **~¥6 (cap ¥12)** | `chibi2d.md` |
| Motion stickers (12 klein pictures) | **~¥2** | `MOTION-STICKERS`/`STICKERS-DESIGN` (¥0.16 per klein image). Using the owner's ¥10-12/image for a premium model would be far more; klein is the cheap one. |
| Per-planet 2D figures (old pipeline, 768 px each) | **UNKNOWN** (count of planets x 2-3 tries x image price: roughly ¥10 x 8 planets = ~¥80+ if each used a ¥10 image; not verified) | `figures.ts` |
| **Total new-Moon set per user (head + chibi + stickers), photo path** | **≈ ¥70-80 typical; ≈ ¥140 worst case (caps)**; plus the painted 2D head (¥13+) if it must be made = **≈ ¥85-95** | adds up the lines above |
| **300-user test** | **≈ ¥25-30k typical, ≤ ~¥45k at caps** | x300 |
| Bati talk (LLM) | **UNKNOWN per user per month** (model + daily caps exist in the old brain; no number found) | flag |
| Storage / CDN | negligible (~0.55-0.8 MB per user for the head; ~1 MB stickers; 300 users ≈ 0.5 GB) | doc estimates, to be checked against Cloudflare |

Unknowns to put on the owner's list: LLM cost per Bati conversation; cost of the persona bodies; whether per-planet 2D figures are still needed in the new Moon.

### Other risks
* Two stores (old and new) for the same facts. Rule: do not migrate (DECISIONS #17/#22); the new profile field must have ONE owner.
* Asset generation on the shared branch: some workflows are push-triggered (`member3d-head-lab.yml` runs on a push to its jobs file) and spend money. **Never edit those job files casually.**
* Hood-up sticker gate gap (hood sometimes peeks): needs the cheap vision check.
* Colour-blind: Venus vs Saturn, coral vs wakaba confusable; the planet icon next to the name is required.
* Performance on iPad (light mode exists; keep to the PERF-NOTES budgets).

---

## (d) Idea added by the owner: the NO-FACE path (masks / animals)

Owner idea: for the youngest users, and for anyone who does not want to register a face, the profile step offers prepared **masks / animals** to choose from instead of a photo. Owner's note: the app targets 15-20, so I also checked whether an age threshold applies at all.

**Does the age threshold matter?** Today's rules (old API): under 13 never, 13-15 guardian consent, 16+ own consent. The core design uses 15 (ダチのみ forced under 15) and 18 (money). So the number the owner said, "up to 15", matches the existing under-15 line. If the app is really 15-20, the no-face path is mainly a **choice for everyone** (privacy, shy users) plus a **forced route only for anyone who enters a birth year under the line**. Recommended: offer the no-face path to everyone, force it under 16 (the old API's own own-consent line, so one rule, not two). This is question Q1 below.

**How it fits the avatar pipeline (the pipeline already supports it):**
* The old look pipeline already has a "no photo" branch: the look is drawn from **words or an animal** (no likeness) when photo consent is absent (`canUseMedia`, `onboarding_json['consent.media']='0'`).
* The 3D head spec says it plainly: "members without photo consent get a head made from their painted words/animal look, through the same job" (`user-head-pipeline.md` §2). So **3D head, chibi, stickers all work the same** from a painted animal/mask head. Nothing in the later stages needs a face.
* Cheaper variant for the new Moon: skip generation. Offer a **fixed menu of N ready-made characters**, each with all derivatives pre-made (3D head tiers, chibi, 3 motion stickers, planet figures). Then the cost per user is **¥0** and nothing is called at sign-up.

**Existing assets that could serve (counts from the branch):**
* `apps/api/assets/bati2-bases/*.jpg` - **33 files**: ~30 popular animal bases for the second Bati (`bati2-species.ts`), already painted. Strong candidates for "animals" (they are made as pets, so they may need a small human-body adaptation; **style/fit for a member avatar unverified**).
* `apps/web/public/lab/chibi2d/` - **12 fictional chibi figures** (e01.., d03..) with thumbs: usable as "pre-made people" (not animals/masks).
* `apps/web/public/lab/planet-mini/heads/e2e/*` - **19 fictional 3D heads** (R/M/S GLB each) and 7 older sample heads (beard, afro, braids, hijab...): finished 3D heads that already fit the body. These are fictional people, so no real-face issue.
* Bati / Bluena style characters, Kororin: mascots; **not recommended as member avatars** (MEMBER-COLOR keeps Bati/Bluena as brand, never tinted; using them for members blurs the mascot).
* The 8 expressions' / 3 motion sticker pipeline already runs on any chibi.

**How many new assets and what they would cost (estimate, nothing spent):**
* A "menu" of **12 animals + 8 masks = 20 characters** is a sensible first set (one per member colour is not needed; colour comes from the robe).
* If we reuse the 12 existing chibi figures + the 19 existing 3D heads as the "people" part, new work is the animals/masks: per character = painted head (¥10-13) + chibi (¥6) + 3D head (¥52-65) + 3 motion stickers (¥2) ≈ **¥70-85 each**.
  * 20 new characters ≈ **¥1,400-1,700** (typical); worst case with the ¥120 caps ≈ ¥2,400.
  * 12 animals only ≈ **¥850-1,000**.
  * Plus per-planet 2D figures if they are still wanted: **unknown**, likely a few hundred yen per character at ¥10 an image.
* Compared with ¥70-95 per real-face user, this path is cheaper after about 20 users, and each character is made once and shared by many users.
* A pure 2D-only first version (pick a character, only chibi + stickers, 3D head later) costs ~¥8 each = **~¥160 for 20**.

**Legal:** the path involves **no real photo**, so it can ship **before L1-L12** are cleared (L7 and the photo-related parts of L1/L4 do not apply). It still must obey: friends-only (ダチのみ) for under 15, no money for under 18, and the report/block rules. Honest caveat: "can ship before L1-L12" is my reading of the documents, not legal advice; the owner / lawyer should confirm for minors' data (name, birth year are still personal data).

Where it plugs in: profile step -> "face / mask / animal" choice -> (no photo) -> look drawn from the chosen character -> same 3D head / chibi / sticker pipeline (or pre-made). The member colour + robe style choice stays identical for every path.

---

## (e) Recommended build order (small, flag-guarded, independently releasable, reversible)

Rules for every step: behind its own flag (default off), mock path unchanged when off, rollback = flag off, docs/test first, owner tries on the iPad with test accounts. Efforts are rough engineer-days; they are my estimates, not measurements.

| # | Step | Flag | Effort | Why this order | Reversible by |
|---|---|---|---|---|---|
| 0 | Decide the open questions (section f) | - | 0.5 d | Unblocks everything | - |
| 1 | **Stand up core test environment** (the M1 iPad check): deploy `core-test` + DB, seed users, `?core=1` on a test viewer. No production change. | `NEXT_PUBLIC_CORE_URL` empty = off | 1-2 d (owner steps in `M1-IPAD-CHECK.md`) | Nothing else can be tested end to end until a server exists | unset the URL |
| 2 | **Profile write in core**: `PUT /v1/me/profile` `{memberColor, robeStyle}` (+ `robe_style` column), validation of the 8 ids, new profiles must choose, old users untinted; DTO + web adapter + contract tests. No UI yet. | `PROFILE_WRITE` | 1.5 d | The smallest real glue: unblocks G1/G3/G4/G5 | flag off (column stays NULL = untinted) |
| 3 | **Profile screen (new Moon)**: name view, 8 member colours with the planet icon second cue, robe style whitish/full, live preview on the 2D figure and 3D robe. Uses mock figures. Writes via step 2. | `?profile=1` -> `PROFILE_UI` | 3-4 d | The user's first step; the owner can see and tune it | flag off |
| 4 | **Read the saved colour everywhere** (replace `?mc=` preview with the saved field: 2D robe, sofa, rocket, friends' robes in ring) | `MEMBER_COLOR_LIVE` | 1.5 d | Makes step 3 visible in the plaza and chat; mostly wiring | flag off = preview/untinted |
| 5 | **No-face path (masks / animals), 2D + stickers first**: pick from a menu of ready-made characters; chibi + 3 motion stickers per character pre-made; no generation at sign-up. Needs ~12 animals first; owner picks them. | `PROFILE_NOFACE` | 4-6 d + art ≈ ¥160-1,000 | No real photo involved, **can ship before L1-L12**; gives every test user an avatar without risk | flag off |
| 6 | **Wire the 2D chibi + motion stickers** into the Moon chat and tap card (`CHIBI2D_ENABLED` behind a flag; sticker tray reads per-user pack) | `CHIBI2D`, `STICKERS_USER` | 3-4 d | Visible chat improvement; works for no-face users | flag off |
| 7 | **3D head for no-face characters**: load per-user head tiers (R/M/S) from `head_assets` for the hero/friends instead of sample heads; pre-made for the menu characters | `HEAD3D_LIVE` | 3-4 d | Completes "my planet figure"; still no real face | flag off = sample heads |
| 8 | **My works persist + show on my planet** (core works create/post with a fake/internal generator, then the Bluena "made" row from core: `collects`/`folders` M3 minimum) | `CORE_WORKS`, `BLUENA_CORE` | 6-8 d | Closes the "things I make are saved/seen" loop; the biggest unknown shape | flag off |
| 9 | **Collect from chat/plaza into Bluena** (server idempotent copy, bag quota, unsend removes copy) | `COLLECT_CORE` | 3-4 d | Needs step 8 | flag off |
| 10 | **Placement saved on server** (8 spots) | `PLACE_CORE` | 2 d | Small, independent | flag off |
| 11 | **Bati talk, text only** in core (LLM, quotas, moderation, price never from the LLM); starts after L9 notice text is drafted | `BATI_TALK` | 8-12 d (design says first release 23-31 d total incl. make) | Real conversation; costs money per chat | flag off |
| 12 | **Bati + user make** (art + still sticker first, price card, mana charge/refund, result in Bluena) | `BATI_MAKE` | 10-15 d | Needs 8 + 11 and real unit costs (replace placeholder model costs) | flag off |
| 13 | **Real-face path for photo users in core** (3D head job for real members, `HEAD3D` beyond testers) | `HEAD3D=testers` -> on | 3-5 d wiring + legal wait | **Only after L1-L12** (esp. L1, L4, L7); caps per user ¥120 | flag off |
| 14 | **Attachments upload** (`ATTACH_NETWORK_UPLOAD`, media classifier, report record, moderation) | `ATTACH_UPLOAD` | 5-8 d | **Only after the legal gate**; mock already done | flag off (button stays disabled) |
| 15 | Friends chat in real use (push for unread, retention job, moderation list) | existing core flag | 3-5 d | Chat can be turned on earlier in the test environment (parallel to 3-7) | flag off |
| 15a | **Done 12/23 (stage 4A)**: becoming ダチ by a one-time code, the ダチ screen, real flat chat with polling, pictures through R2, unsend, retry (FRIENDS.md). Left of 15: push for unread, retention job, moderation list, 3D ring on the core | `?core=1` | - | - | web behind `?core=1` |

Sensible parallel tracks: chat (15) can run alongside 2-7; art for step 5 can be made while 2-4 are built.
Cost to the owner for steps 1-7: engineering time plus ≈ ¥1,000-2,000 of image generation (only if they approve the animal set). Steps 11-12 add per-use API cost (LLM + images + songs); step 13 adds ¥60-120 per real user.

---

## (f) Questions for the owner (max 5; recommended answers)

1. **Age rule for the no-face path and for photos.** Is the app really 15-20? Recommended: **offer the no-face (mask/animal) path to everyone; require it (no photo) for anyone who enters an age under 16**, so the new rule matches the old API's "16+ own consent". Keep ダチのみ forced under 15 and real money 18+. (Photo path stays closed to everyone until L1-L12 are cleared anyway.)
2. **Which characters for the first no-face menu, and how many?** Recommended: **12 animals** (taken from the 30 already-painted pet bases, the owner picks 12) + **a few masks later**; make each once (≈ ¥70-85 each with 3D head, ~¥8 for 2D only), 2D+stickers first.
3. **Robe pattern for the member colour** (MEMBER-COLOR §10: R1 soft accent / R2 gradient hem / R3 almost white) and the robe strength. Recommended: **R1 soft accent**, shown as "whitish" and "full" in the picker; decide on the iPad.
4. **Where does the profile live while the old API is frozen?** Recommended: **core owns `memberColor` and `robeStyle` from step 2** (new field, old API untouched), while name and birth year stay with the old API until the login moves.
5. **Spending approval for step 5-7 assets and later for Bati talk.** Recommended: approve **a one-time ≤ ¥2,000 art budget** (12 animals, full set), and set a **per-user hard cap of ¥120** and a **monthly LLM budget** before step 11. I could not find the Bati LLM cost per conversation; I need the old `gen_costs` data to price it.

---

## What I could not verify
* I did not run the app, the tests, or the CI; "REAL" for old-API pieces comes from code and docs, not from a production check. Whether the new Moon is actually reachable from production `/moon` for real members (the production `/moon` page imports `MoonHome`, the old atelier-style Moon) **(unverified)**.
* The exact contents of the production env (`NEXT_PUBLIC_CORE_URL` empty is the documented default, "core server stays off" is in the R145/R146/R147 release subjects).
* Cost of persona bodies, per-planet 2D figures and Bati LLM chats: no committed figure found.
* The figures per user above use the committed logs (¥155/USD); the owner's ¥10-12 per Runware image and ¥46.5 per Tripo run are consistent with those logs for the GPT-image and Tripo lines.
* Legal text: I only read the question list (`SIGN-OFF.md`, `CORE-DESIGN.md`); I did not read any lawyer answer (none appears to exist).
