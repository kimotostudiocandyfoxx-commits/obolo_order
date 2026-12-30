# CONSISTENCY-PLAN: つながりの確認 (making every flow connect, without misses)

Status: **DESIGN + AUDIT, 2026-12-29. Read-only: no code changed, no paid call, cost ¥0.** Read from branch tip `b252dacbc` with `git show` / `git grep` (I did not run the app, so "done" = "code + tests say so", never "seen on an iPad").
Companion docs: `JOURNEY-MAP.md` (older audit, R147: parts of it are now stale, this file wins where they differ), `STAGE3A-PERSISTENCE.md`, `BATI-ON-CORE.md`, `BATI-TALK-MAKE.md`, `COLLECT-FOLDERS.md`, `TEMPLE-START.md` §17, `PROFILE-FLOW.md`, `ANIMAL-RIG.md`, `ANIMAL-HAIR-3D.md`, `CHAT-3D.md`.

Legend: **done** = built + tested (core PGlite and/or web), **partial** = some pieces, **stub** = UI/mock/lab only, **missing** = nothing. "Not deployed" applies to the whole new core (`NEXT_PUBLIC_CORE_URL` unset, `NEW_WORLD` unset), so every "done" below means "done behind `?core=1` in local/e2e".

---

## 0. 日本語のまとめ（オーナー向け）

* いまの状態を一言で言うと、**「部品は個別にほぼ出来ている。でも『プロフィールで選んだ動物が、月・木星・水星・チャットで同じ姿で出てくる』ところが、まだ1か所もつながっていない」**。
  * プロフィール（動物×色×顔つき）は試着室で選べて、サーバー（core）にも保存できる。でも月の広場・木星・水星・新チャットは、まだ**借り物のキャラ（kit）**を使っている。3Dの動物（`loadAnimal3d`）を使っているのは**試着室と実験ページだけ**。
  * ブルーナ（保存・フォルダ・友達から集める）、作品を木星/水星へ飛ばす（88時間は時計で自動計算）、友達・チャットは **サーバー側はほぼ完成**。**足りないのは「画面側の最後の配線」と「バティが作る」部分**。
  * かざり（髪など）はサーバーに保存する場所がまだ無い。
* おすすめの進め方：**(1) アバターの『唯一の元データ』と、ブルーナの『中身の形』を先に固める → (2) 月・チャット・ブルーナ・友達を同じ元データにつなぐ → (3) 木星/水星（飛ばす、88時間）→ (4) マイツリーに自動で飾られる所を時計を進めて確認**。バティの「乗った姿」アイコンは **3Dの動物を使って作る（追加費用¥0、1つの元データから全部の動物×色×顔つきが出る）**。絵を8動物×色×顔つき分だけ有料で作る案はおすすめしない。
* 作業は**今すぐ始めてよい**。ただし順番がある（下の §4）。オーナーに決めてほしいことは §7 の6つだけ。

---

## 1. (a) Inventory: what ACTUALLY exists, per flow

Where things live: core = `apps/core` (Fastify, PGlite tests), web = `apps/web`, shared types = `packages/core-types`. Old API (`apps/api`) is frozen and is NOT connected to the new world.

### F1. Profile avatar used on Moon / Jupiter / Mercury

| Piece | Status | Evidence |
|---|---|---|
| Profile data (animal, colour, robe, look) in core | **done** | `users.avatar_kind/avatar_id/avatar_look/member_color/robe_style` (migrations `0004`, `0021_avatar_look.sql`); `PUT/GET /v1/me/profile`, `GET /v1/users/:id/profile`; ring + chat member DTOs carry them (`chat/look.ts`, `chat/ring.ts`); contract pin `webProfile.contract.test.ts`, `avatarLook.test.ts`. Needs `PROFILE_WRITE_ENABLED`. |
| Kazari (hair, hats) data | **missing** | only a sketch in `lib/animal3d-hair/kazari.ts` (`kazari?: {item, colour}`); no column, no DTO field, no migration. 13 styles exist as 3D assets. |
| The one function "what does this member look like" | **partial** | `lib/core/memberLook.ts` `memberLookOf()` (used by Moon plaza, /friends, dachi, profile-default lab; signature `key` printed as `data-look-*`, compared by `scripts/e2e/stage5d-look.mjs`). It only knows tiers `head3d` and `standin`; an animal profile returns a **2D token** (`dpToken`) and the comment says the plaza "keeps the member-colour stand-in until the 3D animals are wired there". |
| 3D animal loader | **done (labs only)** | `lib/animal3d/loadAnimal.ts` `loadAnimal3d(animal).setStyle(colour, look)` + skeleton `rig` (27 bones, walk/run/idle/turn/emotes), 9 GLBs (8 animals + story fox) in `public/animal3d/`. Used by `TempleStart.tsx` (fitting room) and labs only. **A second, separate loader** with its own prototype cache exists in `lib/chat3d/avatar.ts` (`animalProto`), takes `{kind, color}` only: **no look, no kazari**. |
| Moon plaza hero + friends | **stub** | `components/moon3d/avatar.ts` `createPlayerAvatar` → planet-mini body + kit head / `buildPlayerStandIn`; friends = `KIT_MEMBERS` via `lib/moon3d/friendSource.ts`. No `loadAnimal3d` anywhere in `components/moon3d`. |
| Jupiter hero + friends | **stub** | `components/meadow/MeadowCanvas.tsx` `createPlanetMini({member: kit id, planet: riderForm()})`; Jupiter form = human-era `bati-jupiter-v5.glb` rider with kit head. No animal path. |
| Mercury hero + friends | **stub** | same Meadow code in "reef" mode, rider form = `mercury-slime.glb` (jelly). |
| Chat (old 2D, `/chat` = `lab/moon-chat`) | **done (2D)** | `FlatFigure` + default 2D figure composed from painted base art (`lib/profile/defaultFigureClient.ts`, worker, cached in Cache API as `profile-default-v1`). Animal × colour × look works; **no kazari**. |
| Chat stage (new 3D, `/lab/chatstage`) | **stub (lab)** | `components/chatstage/*`, `lib/chatstage/stage3d.ts` → `lib/chat3d/avatar.ts` (skinned, emotes, mouth). Mock data, lab route, own loader. |
| Old mask / face avatars | **partial** | still stored and returned (`AVATAR_KINDS = face|mask|animal|fullmask`; legacy not offered at creation); drawn via the 2D stand-in path. |

### F2. Jupiter/Mercury content goes into Bluena, F3. Bluena icon always available, F5. Moon sofa view

| Piece | Status | Evidence |
|---|---|---|
| Core Bluena (made / collected / folders / limits / unsend policy A) | **done** | migration `0012_bluena_collect.sql` (`collects`, `collect_folders`, `collect_folder_items`, `collect_lists`); `bluena/routes.ts` + `service.ts`: `GET /v1/me/bluena`, `POST /v1/me/collects {messageId|workId}`, folder CRUD/order/items; `bluena.test.ts`, `webBluena.contract.test.ts`. Flag `COLLECT_CORE_ENABLED`. Kinds: `art|song|image`; planet derived (art→Jupiter, song→Mercury). |
| Web Bluena store on core | **done (flagged)** | `lib/bluena/coreStore.ts`, `useCoreShelf.ts`, `shelfSync.ts`; `components/moon/Bluena.tsx` uses it with `?core=1`. |
| Moon sofa / dome browser | **done on mock, wired to core only via the shelf** | `components/moon3d/DomeBrowser`, `lib/moon3d/collectionModel.ts`, `components/bluena/*`, `components/moon/Sofa.tsx`. Bundles ("まとめ") and Bati version bundles are **not in core** (local only). |
| "Keep a friend's work" from Jupiter/Mercury rooms | **partial** | `InteriorCard` visitor "keep to Bluena" exists in UI; whether it calls `POST /v1/me/collects` with the core on is **unverified** (no e2e names it). |
| Bluena icon everywhere | **partial** | present in Moon plaza (follower cloud, `moon3d/bluenaModel.ts`), chat (`moonchat/BluenaButton.tsx`, `BluenaSheet`), `MeadowLab` + `InteriorRoom` (`BluenaMark`). Not checked: a single shared "open Bluena from any screen" entry on every planet screen. Old `/bluena` page still reads the OLD API. |
| Old Bluena data (`bluena_saves`) → core | **missing** | no import path; decided "new world starts empty / test members" (verify with owner, §7 D5). |

### F4. Send Bluena items to friends in chat

| Piece | Status | Evidence |
|---|---|---|
| Friends, codes, QR, links | **done (flagged)** | `friends/routes.ts` (`/v1/me/friend-code`, `/friend-link`, `/friends/preview`, `/friends/redeem`, delete), `0016_friend_codes.sql`, web `components/friends/*`, `FriendLinkPage`; tests `friends.test.ts`, `friendLinks.test.ts`, `webFriends.contract.test.ts`, `scripts/e2e/friend-links.mjs`. |
| Chat (DM, group, unsend, read, mute, report, block, polling) | **done (flagged)** | `chat/routes.ts` (full), `lib/core/chat/chatClient.ts` + `chatMock.ts` with the same rules; `chat.test.ts`, `webChat*.contract.test.ts`, `stage1-journey.mjs`. |
| Send a work card from the Bluena shelf | **done (flagged)** | `moonchat/BluenaSheet.tsx` → `workCard.ts` → core message `kind:'work'` (`workId` + `meta.wc`). Receiver "しまう" = `POST /v1/me/collects {messageId}`; unsend removes the copy (`deleteMessage`, policy A). |
| Send a picture from the phone | **partial** | core `kind:'image'` + `/v1/media` upload works when R2 is wired (`capabilities.chatImage`); `ATTACH_NETWORK_UPLOAD=false` still gates the **Bati** chat (legal L1-L12). A sent phone picture is NOT a work and is not on the sender's shelf (STAGE3A). |

### F6. Images made in chat with Bati go into Bluena

| Piece | Status | Evidence |
|---|---|---|
| Bati thread in core | **stub** | `POST /v1/threads/bati`, `appendBatiMessage` stores one line someone else wrote. **No brain, no generator.** |
| Making (quote → start → complete/fail → work) | **partial (engine only)** | `routes/making.ts`, `money/making.ts`, `making_jobs`, `cost_events`, placeholder prices (`money/modelCosts.ts`), `making.test.ts`. A finished job should create a private `works` row (appears in the "made" row); the real generator is not connected. |
| Bati UI (talk + make) | **stub** | `/lab/bati-talk` + `lib/bati/*` on canned replies (`BATI-TALK-MAKE.md`). |
| Old system | **done but frozen** | `apps/api` buddy/atelier/Runware: works for old members only. |

### F7. Send to Jupiter (images) / Mercury (songs)

| Piece | Status | Evidence |
|---|---|---|
| Core "fly" | **done** | `POST /v1/works/:id/post` (sets `posted_at` once, no planet argument, planet = kind), `/unpost` ("take back", cannot be flown again), `POST /v1/works` with the same flag; `works.test.ts`, `worksCreate.test.ts`. Only Jupiter + Mercury released (`releasedPlanets`). |
| Web "fly this from Bluena" action | **missing** | `lib/works/coreWorks.ts` has `list/create/remove/uploadFile` only; **no caller of `/v1/works/:id/post` anywhere in `apps/web`**. Posting only happens at create time (`NewWork.post`). |
| Songs | **missing in new world** | song creation needs the Music GPU / Bati make (separate service, ACE-Step ≈ ¥2.3/song measured in BATI-ON-CORE); old Mercury ship code is in `apps/api/src/look/mercury-ship*`. |
| Own works only | **by design** | core only posts the owner's own `works`; a *collected* item cannot be flown (decision D3). |

### F8. 88 h flying around My Tree, then decorated inside

| Piece | Status | Evidence |
|---|---|---|
| The 88 h rule (server) | **done** | `packages/core-types/src/flying.ts` (`FLY_MS`, `isFlying`, `flyUntil`; tests at 87:59 / 88:00); plaza routes `GET /v1/plazas/:userId/:planet/flying` (posted < 88 h) and the inside list (posted ≥ 88 h, not taken back); the app takes an injectable `clock` for tests (`app.ts:51`). The move "flying → inside" is **automatic by time, no job needed** (computed on read). `plaza.test.ts`, `works.test.ts`. |
| Inside capacity | **done** | `MY_PLAZA_CAP` 88, oldest unpinned leaves the room view but stays in Bluena (DECISIONS). Rings (`plazas.rings`) via `PATCH /v1/plazas/me/planet` (If-Match). |
| Web: butterflies/frames around My Tree + room | **done (flagged)** | `lib/core/corePlazaProvider.ts` (list, rooms, flying), `install.ts` (host show, content providers), Meadow + `components/interior/*` (My Tree room, growth stages `lib/meadow/treeGrowth.ts`, `myTreeGrowth.ts`). Needs `?core=1`. |
| Own flying work shown around OWN tree | **partial** | friends' flying works are wired and seeded (`seed/mockAlign.ts`); the owner's own post flying around their own tree was not found named in an e2e → verify (C3 below). |
| Time-travel test | **missing** | no e2e moves the clock 88 h and checks the web room (core unit tests only). |

### F9. Jupiter "user on Bati" icon

| Piece | Status | Evidence |
|---|---|---|
| Bati 3D models (Jupiter) | **done (assets)** | `public/lab/planet-mini/bati-jupiter-v5.glb` (66 KB) + `-lite`, v2-v4, base; Moon form `public/lab/moon/bati-moon.glb`; per-planet forms (mercury, mars, neptune…) in `public/lab/planet-mini/`. Wings are flapped by code (`components/moon3d/moonBatiGlb.ts`, planet-mini `flankWings`). |
| Bati alone, no rider | **done** | `components/moon3d/avatar.ts` `createBati('jupiter')` = `createPlanetMini(..., solo:true)`; `BatiCompanion` (`tick`, wings, bob). |
| Rider on Bati | **lab prototype done 2026-12-29, see RIDER.md** (`/lab/rider`, Jupiter + Mercury, 8 animals; owner iPad check D1 pending); old planet-mini note: | old planet-mini Jupiter form lays a **kit-head robe body** on Bati (`LIE_Y`, `LIE_Z`, `HUG_Z` in `components/lab/planetmini/scene.ts`); not an animal. |
| Bati 2D art | **done (assets)** | `public/lab/bati/jupiter.webp`, `mercury.webp`, `public/talk/bati/*` (poses, talk frames); `lib/bati/looks.ts`. None shows a rider. |
| Animal ride pose | **missing** | rig clips = `idle|walk|run|turn` + additive emotes (`lib/animal3d-rig/locomotion.ts`); no seated/riding pose. |

### Others on the owner's list

| Item | Status | Where |
|---|---|---|
| Login welcome / temple start | **done (real entry, 2026-12-29)** | login → `/temple/start` (gate → MONBAN reception PUT → fitting room → avatar PUT incl. robe → rocket → Moon), resume, 「きがえる」 revisit; legacy 2D `ProfileFlow` deleted. See §9.2. `/temple` page is the hall (older). |
| Moon plaza / other planets / temple hero | see F1 | stand-in everywhere except the fitting room. |
| Notifications | **missing** | no push/mail notifications in core (only unread marks in chat, `moonmark/*`); `/notice-core` is a policy page. |
| Demo cast (アイ deer) | **done (server seed)** | `apps/core/src/cast/*`, `cast.test.ts`, `scripts/e2e/cast-local.mjs`. Must follow the same avatar spec (animal=deer). |
| Mana / avatar billing | **done (test money)** | `money/avatar.ts`, `avatar/cost.ts`, `/v1/me/avatar/price`, `avatarBilling.test.ts`. Default animal profile is FREE (PROFILE-DEFAULT); photo→3D head is the paid path. |
| Real-device performance | **unmeasured** | all numbers are software-GL (`ANIMAL-RIG`, `CHAT-3D`: "not real-device"); 10 animals ≈ 10 draws / 110k tris; chat room on iPad over memory budget without baked albedo. |

---

## 2. (b) Gap list per flow (what must be built; nothing here is built)

| ID | Flow | Gap | Size | Depends on |
|---|---|---|---|---|
| G1 | F1 | One avatar spec type shared by core + web, with kazari field (migration `0022`, DTO field in me / users/:id / ring / chat members) | M | — |
| G2 | F1 | Extend `memberLookOf` with tier `animal3d` (spec in, key out); keep `standin` for legacy kinds | S | G1 |
| G3 | F1 | ONE 3D loader (merge `loadAnimal3d` + `chat3d/avatar.animalProto`: shared geometry/textures, own skeleton per instance, look + kazari + colour) | M | G1 |
| G4 | F1 | Moon plaza hero + friends use G3 + `rig` walk (replace `createPlayerAvatar` kit body); 6 friends max live, rest = sprite | L | G2, G3, G6 |
| G5 | F1 | Chat (2D list, new stage 3D, tap card), friends list, /me use the same `key`; old 2D art renderer retired behind G6 | M | G2, G6 |
| G6 | F1 | 3D→2D thumbnail service (§3.2): cache key must include look + kazari + pose version | M | G3 |
| G7 | F1 | Jupiter / Mercury Meadow hero + friends: rider = animal on Bati (Jupiter), animal on jelly or beside it (Mercury, decision D4) | L | G3, I1 |
| G8 | F2/F3/F5 | One "Bluena item" shape (§4 W1-B) used by shelf, chat card, plaza fly, tree room; verify "keep from room" calls core; open-Bluena entry on every planet screen | M | — |
| G9 | F4 | Chat image upload gating (R2 + legal), "send from phone" not a work (decision) | S–M | owner |
| G10 | F6 | Bati brain (talk) + make (image) behind the existing making engine; fake generator for tests | XL | BATI-ON-CORE phases |
| G11 | F7 | Web "飛ばす" action (`POST /v1/works/:id/post`) from the Bluena card, with confirm, "taken back cannot be flown again" copy, error states | M | G8 |
| G12 | F7 | Song path: song creation → work → Mercury (Music GPU) | L | G10 (or a thin "upload a song" first) |
| G13 | F8 | e2e with a clock jump: post → flying around own tree → +88 h → inside room, ring order, My Tree growth stage | M | G11 |
| G14 | F9 | "User on Bati" rider (§6) | M | G3 |
| G15 | all | Account delete must call `deleteUserBluena` / `deleteUserPlacements` (STAGE3A: "not called yet") | S | — |
| G16 | all | Real login → temple start → `PUT /v1/me/profile` (replace mock adapter; delete legacy 2D ProfileFlow after) | M | G1 | **DONE 2026-12-29 (§9.2)**
| G17 | all | Notifications (decide scope: in-app only vs push) | — | owner D6 |

---

## 3. (c) Single source of avatar data + 3D → 2D thumbnails

### 3.1 Single source (proposal)

Today the same person is described in four places: DB columns (`avatar_kind/id/look`, `member_color`, `robe_style`), the 2D default-figure token (`dpToken`), the chat3d `AvatarSpec {kind,color}`, and `TempleStart`'s own avatar state. Kazari has no home. Proposal:

1. **One type** `AvatarSpec` in `packages/core-types/src/avatar.ts` (zod, versioned):
   `{ v:1, kind:'animal', animal: ProfileAnimalId, colour: MemberColorId, robe: 'whitish'|'full', look: 'soft'|'normal'|'bold', kazari: {item, colour}|null }`. Legacy kinds (`face|mask|fullmask`) stay as today and resolve to the `standin` tier. Fox is allowed only for story/cast.
2. **Server truth** stays in `users` (existing columns) + one new nullable column `avatar_kazari jsonb` (migration `0022`, additive, same style as `0021_avatar_look.sql`). `chat/look.ts` is already the single server mapper into DTOs: it emits `avatarSpec` once; every DTO (me, users/:id, ring, chat member, friends) reuses it. Old fields stay for old webs.
3. **One web function**: `memberLookOf()` (already "THE ONE LOOK", stage 5D) gains tier `animal3d` and returns `{spec, key}`; `key = hash(spec)` (already printed as `data-look-*`, already compared by e2e). Nothing else may read avatar fields from a DTO.
4. **One loader**: `lib/avatar/load.ts` = merge of `loadAnimal3d` and `chat3d/avatar.animalProto` (cached prototype per animal; per-instance skeleton clone; `setStyle(colour, look)`; `attachKazari(item, colour)` via `rig.attach(mesh,'head')`). Plaza, Jupiter, Mercury, chat stage, fitting room, thumbnails all call it.
5. **One thumbnail function**: `avatarThumb(spec, px)` (§3.2). The painted 2D "default figure" pipeline (`defaultFigureClient`, base art + region maps + worker) becomes a **legacy fallback** while 3D is not ready, then is removed (it cannot draw kazari and is a second renderer that can drift).
6. **Pin tests** (same pattern as `webProfile.contract.test.ts`): core ids == web ids == looks.json == palettes; 8 animals × 8 colours × 3 looks all load; spec → key stable.

### 3.2 3D → 2D thumbnails

| Option | What | Cost | Verdict |
|---|---|---|---|
| **T1 client bake, cache (recommended first)** | Render the 3D avatar once into a small transparent bitmap on the device; cache in memory (LRU) + Cache API. The code exists: `lib/chat3d/snapshotCache.ts` (`SnapshotCache`, key `kind|color|expr|preset|px|pose|v2`) and `chat3d/avatar.ts freeze()`. **Fix needed: the key must add `robe`, `look`, `kazari`, `rigPoseVersion`** (today it has no look/kazari, so a look change would show a stale picture). Bake queue: idle-time, max 1-2 per frame, silhouette placeholder in the member colour while waiting. | ¥0, no server | **do first** |
| T2 owner-uploaded thumb | After saving the profile the owner's own device uploads one 256 px WebP (`avatarThumb`) as media; DTO carries `avatarThumbUrl`. Lists, notifications, link previews then need no 3D. | ¥0, small server work (media + moderation of a user-made image) | only if lists are slow or push/mail needs a picture (D6) |
| T3 server render | headless GL on the server | infra + cost | no |
| T4 keep the painted 2D recolour | `defaultFigureClient` | already built | fallback only, then retire |

Budget rule from `CHAT-3D.md`: message-list avatars are cached bitmaps (1 draw each); only speakers are live; ≤ 6 live 3D friends in the plaza.

---

## 4. (d) Recommended order of work, parallelism, what waits

Principle: **fix the two shared shapes first (avatar spec, Bluena item), then hang each flow on them, then the two planets, then the 88 h lifecycle last (it needs everything before it).** Every wave ends with its cross-flow script (§5.3) green before the next starts.

| Wave | Work | Parallel? | Must wait for |
|---|---|---|---|
| **W0 decisions** | owner answers D1-D6 (§7). Nothing else blocks. | — | — |
| **W1-A Avatar single source** | G1 spec + migration `0022`, G2 `memberLookOf` tier, G3 one loader, G6 thumbnail key fix, pin tests | one owner of `memberLook.ts`/`profile.ts`/migration | — |
| **W1-B Bluena item model** | G8: one `BluenaItem` shape (id, kind art/song/image, source made/collected/bati-made, state private/flying/inside/taken-back, `postedAt`, `flyUntil`, canFly), served by `GET /v1/me/bluena`; origin (`threadId`) on works for Bati-made | parallel with W1-A (different files: `bluena/*`, `core-types/bluena`) | — |
| **W1-C Test harness** | real-core journey runner (§5), seeded profile matrix, clock-jump hook, fake Bati generator for tests | parallel | — |
| **W1-D Ride-pose prototype** | G14 in a lab page (§6), no server | parallel | uses G3 once ready, but can start with `loadAnimal3d` |
| **W2 flows on the new spec** (parallel by area: moon / chat / friends+Bluena) | G4 Moon hero+friends, G5 chat + lists + stage, G16 real login→temple→PUT, G15 delete hooks, "keep from room" verification, open-Bluena entry everywhere | yes, 3 lanes, different directories; **do not touch `memberLook.ts` in W2** | W1-A, W1-B |
| **W3 make & send** | G11 web 飛ばす action, G9 decision, G10 Bati make (images first, fake generator in tests, real model later), G12 song path (thin "upload/make a song" first) | G11 and G10 parallel | W1-B, W2 (Bluena entry) |
| **W4 planets** | G7 Meadow hero + friends rider (Jupiter), Mercury form (D4), own flying works around own tree | after W3 G11 | W2, W1-D |
| **W5 88 h lifecycle** | G13 clock-jump e2e: fly → around My Tree → +88 h → inside (+ ring, growth stage, taken-back, capacity 88) | no | W3, W4 |
| **W6 hardening** | real-device perf (iPhone + iPad), release gate (§5.5), old-avatar cleanup (remove legacy 2D flow + default-figure renderer) | no | W5 |

What can run in parallel safely: W1-A / W1-B / W1-C / W1-D (disjoint files), and the three W2 lanes. What must wait: anything that reads `avatarSpec` before W1-A; any "fly" UI before W1-B; the planets before the ride pose and before the fly action; the 88 h e2e until all of the above. What stays **off the critical path** (do not let it block): Bati's real LLM brain, photo/face avatar (legal L1-L12), real money, push notifications, old-data import, cutover (`NEW_WORLD`).

---

## 5. Test strategy

### 5.1 Layers (reuse what exists)

| Layer | Tool (exists) | New for this plan |
|---|---|---|
| Core logic | vitest + PGlite (`apps/core/test/*`, `setup.ts`, `chatKit.ts`) | `avatarSpec.test.ts`, `bluenaItem.test.ts`, `flyLifecycle.test.ts` (clock injected: 87:59 / 88:00 / taken-back / capacity 88) |
| Contract pins core ↔ web | `web*.contract.test.ts` | `webAvatar.contract.test.ts` (ids, looks, colours, kazari) |
| Web pure logic | vitest in `apps/web/lib/**` | `memberLook` tier tests, thumbnail key tests, bake queue test |
| Per-flow e2e on the REAL core | `scripts/e2e/*.mjs` + `real-core.ts` (pattern: `stage3a-persist.mjs`, 16 checks, iPhone 390×844 @3x, `flock /tmp/claude-0/heavy.lock`) | one script per flow F1-F9 (§5.2) |
| Look consistency | `stage5d-look.mjs` compares `data-look-*` keys across screens | extend to every screen listed in F1 |
| Visual | `e2e/visual.spec.ts`, before/after pages | animals on each planet, 3 sizes |

### 5.2 Per-flow e2e (each = seeded users, real core, fake generator, injected clock)

| # | Script | Asserts |
|---|---|---|
| E1 | `consistency-avatar` | profile saved (animal, colour, look, kazari) → hero key equals on Moon / Jupiter / Mercury / chat list / chat stage / friends / /me; friend sees the same key; reload keeps it |
| E2 | `consistency-bluena-collect` | friend sends a work card → しまう → in "collected" → sofa view shows it → unsend → copy gone |
| E3 | `consistency-bati-make` | (fake generator) ask Bati for a picture → mana charged once → work in "made" → opens from the Bluena icon on every screen; failure → refund |
| E4 | `consistency-send-chat` | send from Bluena sheet to a friend (work card); friend can open; blocked / not-friend refused |
| E5 | `consistency-fly-jupiter` | own picture → 飛ばす → flying around OWN tree and visible to a friend → clock +87:59 still flying → +88:00 inside the room, ring + growth stage updated; taken-back cannot be flown again |
| E6 | `consistency-fly-mercury` | song work → Mercury, same time rules |
| E7 | `consistency-rider` | Jupiter hero = animal on Bati for every animal × a colour sample; matches key from E1 |
| E8 | `consistency-delete` | delete account → works, collects, folders, placements, media, thumbs gone |

### 5.3 Cross-flow scripts (run at the end of each wave)

* **C1 identity**: new user → temple → profile → everything shows the same avatar (E1 + E7).
* **C2 make→keep→send→fly**: Bati makes → Bluena → send to friend → friend keeps → I fly mine → friend sees it flying (E3 + E4 + E5).
* **C3 clock**: same as C2 then jump +88 h and +400 d (chat retention) and check nothing else changed.
* **C4 chaos**: two devices, slow network (`?delay=`), duplicate taps (idempotency keys), offline send then retry.

### 5.4 Checklist matrix (flow × avatar kind × age tier)

Fill each cell with **OK / expected-blocked (with the exact message) / N-A**. Tiers from `core-types/profile.ts`: elementary 8-12 has `planets:false`; under 15 forced ダチのみ; purchases need guardian consent under 18; photo faces only 18+ or with guardian.

| Flow | animal (8 × 8 colours × 3 looks, sample ≥ 1 per animal, ALL animals on F1/F9) | legacy face / mask / fullmask | fox / deer cast | none yet (pending) |
|---|---|---|---|---|
| F1 hero + friends (Moon / Jupiter / Mercury / chat) | OK ×4 tiers | stand-in, same on every screen | story only | hidden silhouette, never a default colour |
| F2 Jupiter/Mercury → Bluena | OK adult/HS/JH; **blocked elementary** (`planets:false`) | OK | N-A | N-A |
| F3 Bluena icon | OK all tiers | OK | N-A | OK |
| F4 send to friend | OK; under-15 only to ダチ | OK | cast receives | blocked |
| F5 sofa view | OK all | OK | N-A | OK (empty) |
| F6 Bati make | OK; purchases under 18 need guardian consent | OK | N-A | blocked |
| F7 fly | OK adult/HS/JH; elementary blocked | OK | N-A | blocked |
| F8 88 h | OK (clock) | OK | cast seeded | N-A |
| F9 rider | OK for all 8 animals | N-A (fallback = Bati alone with stand-in rider) | fox optional | N-A |

### 5.5 Release gate (all must be true)

1. Core vitest + web vitest + `tsc` green; migrations apply on an empty and on a copy of the previous DB.
2. E1-E8 and C1-C4 green on the real core (PGlite and one run against the real-flag build).
3. Matrix fully filled; every "blocked" shows the intended Japanese message, no raw error.
4. `data-look-*` keys identical across all screens for 10 sample members (spec hash equals).
5. Real-device pass (owner's iPad + one iPhone): frame time, memory, battery 10 min; budgets from `PERF-NOTES.md`; `M1-IPAD-CHECK.md` list.
6. Rollback tested: unset `NEXT_PUBLIC_NEW_WORLD`, old app comes back (`ENTRY.md`).
7. Cost check: zero paid generation per member for the default (animal) path.

---

## 6. (e) Jupiter "user on Bati" icon: when and how

**What exists:** Bati 3D for Jupiter (`bati-jupiter-v5.glb` 66 KB, lite version, code-driven wings, `createBati('jupiter')` solo mode), Bati 2D stills (`lab/bati/jupiter.webp`, `talk/bati/*`), animal 3D with a 27-bone rig, `rig.attach(obj, bone)`, additive emote framework (`emoteAt` returns bone rotation offsets + hipsY), a sprite-baking path already used by Meadow for friends (`bakeFriends` over `createPlanetMini`), `SnapshotCache`. **What does not exist:** any seated/riding pose and any rider that is an animal.

| | (1) 3D rider on 3D Bati | (2) new 2D pictures per animal |
|---|---|---|
| Source of truth | the same avatar spec as everywhere (animal × colour × look × kazari) | a new image set |
| Combinations | all of them automatically (`setStyle`, `attach` kazari): 8 × 8 × 3 = 192 (+ robe 2× + kazari) | cannot be pre-generated; even 8 × 8 × 3 at ~¥10 each ≈ ¥1,900 once, but every new look/kazari/colour = more paid images and re-checks, and style drifts per image |
| Cost | ¥0 (one pose + code) | paid, per change |
| Motion | wings, bob, banking, head turn, emotes | static |
| Consistency with chat/plaza | identical (same loader) | two renderers → drift |
| Risk | pose fit per animal (hips/legs/ears/tail clip through Bati; hamster/koala/sheep wool, deer antlers); perf with many riders | art quality, cost, no recolour |
| 2D use (lists, tap card) | free: `avatarThumb` of the riding pose via `SnapshotCache` | n/a |

**Recommendation: option (1), 3D, and use its bake for any 2D need.** Cheapest robust path:
1. Add a `ride` pose to the rig as an additive static pose (hips lowered, thighs forward and out, arms forward/down on Bati, optional lean with Bati's bank) using the same bone-offset mechanism as emotes; one tuning table per animal (like `fits.json`), tested by the existing skinning/foot-IK-free QA sheets (`scripts/profileart/rig/qa`).
2. Compose in code: `createBati('jupiter')` root + `animal.root` parented at a "saddle" point on Bati's back (per-animal height offset), wings/bob from Bati's `tick`, animal `update(dt)` for blink/breath.
3. For crowds on Jupiter (friends), reuse Meadow's existing sprite bake (rider frames baked once per spec into the atlas); only the hero and tapped friend are live.
4. 2D icon = bake of the riding pose (cache key includes `pose: 'ride1'`).

**When:** start the **pose + compose lab now, in parallel with W1** (it needs only `loadAnimal3d` and Bati GLB; no server). **Integrate in W4** (Jupiter hero) after the single loader (G3) exists, so it is built once. Do **not** wait for Bati make, 88 h, or the Bluena item model. Owner check needed once: the rider pose/size (taste, iPad only).
Mercury: owner has not asked for an icon; the jelly form exists (`mercury-slime.glb`), same method applies if wanted (D4).

---

## 7. Risks and what needs the owner's decision

### Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| Two avatar renderers (2D painted recolour vs 3D) can disagree (kazari, look) | "same person on every screen" is the owner's core promise | one spec + one key; 2D art path retired; e2e on `data-look-*` |
| Two 3D loaders already exist | duplicate memory / bugs | merge in W1-A |
| Thumbnail cache key lacks look/kazari | stale pictures after a change | fix key (§3.2) |
| Everything "done" is behind flags and never deployed | surprises at the first real deploy (CORS, R2, env flags) | one real-flag dress rehearsal in W6 gate |
| Bati brain is the biggest unknown (cost, safety, legal fail-closed) | blocks images/songs from chat | fake generator so flows are testable; ship real brain separately |
| Elementary tier cannot visit planets | a cell of the matrix that looks like a bug | explicit blocked message tested |
| Old Bluena/old API data not imported | testers may expect old items | decide D5 |
| Real-device performance unknown | many skinned animals, chat room over iPad memory budget | ≤ 6 live, baked sprites, measure early on a device (W1-D can include a 10-minute iPad test) |
| Agents' build disk is almost full (554 MB free during this audit; a full worktree checkout failed) | CI-like local runs fail confusingly | sparse worktrees, clean `/tmp/claude-0` leftovers before W1 |
| Age rules self-declared (L4) | minors in flows | unchanged; keep tier tests |

### Owner decisions (money / taste / iPad only)

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Taste/iPad:** approve the rider pose and its size on Jupiter (one iPad check after W1-D, again after W4) | check early |
| D2 | **Taste:** kazari at launch: all 13 styles for all 8 animals or the allowed list per animal (`KAZARI_ALLOWED`)? | allowed list |
| D3 | Can a **collected** (friend's) item be flown to Jupiter/Mercury, or only your own made works? (core today: own only) | own only |
| D4 | Mercury: animal riding the jelly (like Jupiter) or just beside it / jelly alone? | same method as Jupiter, after Jupiter is approved |
| D5 | Old Bluena (`bluena_saves`) items: import or start empty for the 300 testers? | start empty |
| D6 | Notifications: in-app only for the first test, or push/mail (then T2 thumbnail upload is needed) | in-app only |
| Money | none new: ¥0 for the default avatar path, thumbnails and the rider. Bati picture/song costs stay as in `BATI-ON-CORE.md` (picture ≈ ¥0.2–8 each, song ≈ ¥2–25) and are only spent when the real generator is connected. | — |

---

## 8. One-page order (copy for the task list)

1. W0 owner answers D1-D6 (or accepts the recommendations).
2. W1 in parallel: **A** avatar spec + `memberLookOf` animal3d tier + one loader + thumbnail key; **B** Bluena item shape; **C** real-core journey harness + clock hook + fake generator; **D** rider-pose lab.
3. W2 in parallel (3 lanes): Moon hero+friends / chat+lists+stage+real login→temple / Bluena entry everywhere + keep-from-room + delete hooks.
4. W3: 飛ばす action; Bati make (images, fake generator first); thin song path.
5. W4: Jupiter (then Mercury) hero + friends with the rider.
6. W5: 88 h lifecycle e2e with clock jump.
7. W6: real devices, release gate, remove legacy 2D flow and painted-figure renderer, rollback test.

---

## 9. Status: W1-a avatar single source (done, Cost ¥0)

Owner decisions applied: **D2 no kazari for now** (no column, no migration, nothing drawn), D3 only own works, D5 Bluena starts empty, D6 in-app only. The type is ready for kazari later (additive, below).

**What exists now**

| Piece | Where | Notes |
|---|---|---|
| ONE `AvatarSpec` (zod, v1) | `packages/core-types/src/avatar.ts` (+ `avatar.test.ts`) | `{ v:1, kind:'animal', animal, colour, look, robe?, kazari? }`. `avatarSpecOf()` (loose input → spec, unknown look = normal, bad robe dropped, fox refused), `avatarSpecKey()` = `v1|animal|colour|look|robe|kazari` (`-` = absent). Exported from the package index. |
| Web copy + pin test | `apps/web/lib/avatar/spec.ts`, `spec.test.ts` | The web does not depend on core-types, so the shape is declared once more and the pin test feeds both the same 8×8×3×3 inputs (plain, robe, kazari) and compares spec and key. |
| `memberLookOf()` | `apps/web/lib/core/memberLook.ts` | New tier `animal3d` for a default animal profile + new field `spec: AvatarSpec \| null` (`robePattern?` on the input is passed through). Legacy mask / face / fullmask avatars: `spec = null`, tiers `head3d` / `standin` unchanged. `key` now embeds `avatarSpecKey` so a look / robe change changes the key. The old painted `dp:` token is still in `figureUrl` / `profileFigureUrl` as the legacy fallback. |
| ONE 3D loader | `apps/web/lib/avatar/load.ts` | `loadAnimalProto(animal)` (cached, shared geometry / weights / textures / look overlays), `instantiateAvatar(proto)` (own skeleton clone + own material), `loadAvatarModel(animal, {style})`, `setStyle(colour, look, robe?)`. `robe` (classic | whitish | ombre, unknown / absent = classic) uses the robe lane's `lib/profile/robePattern` (`tintsOf(..., robe)` + `material.setRobeHem`), nothing duplicated; the applied style is in `model.style`. Kazari: only the existing `attach(obj,'head')`. |
| Thin wrappers | `lib/animal3d/loadAnimal.ts` (`loadAnimal3d`, `Animal3d`, `ANIMAL3D_BASE`), `lib/chat3d/avatar.ts` (`loadAvatar`, `Avatar`, `AvatarSpec`) | Same exports as before. chat3d keeps the head-bone nod, emotes, mouth, `freeze`; its `AvatarSpec {kind,color}` gained optional `look` / `robe`. Its private `animalProto` is gone. |
| `avatarThumb(spec, px)` | `apps/web/lib/avatar/thumb.ts`, `thumbKey.ts`, `thumbQueue.ts` | Device bake (idle pose, closed mouth, transparent) through the shared renderer; memory LRU + Cache API (`SnapshotCache`); one bake at a time with a yield between jobs; same key shares one job. **Key = animal, colour, look, robe, kazari, framing, px, pose (`idle1`), `v3`.** `snapKey()` (chat) got the same fields (v2 entries are never answered). |
| Legacy marked | `lib/profile/defaultFigure.ts`, `defaultFigureClient.ts` | Header comment: painted 2D renderer = fallback only, to be removed (W6). |
| Lab | `/lab/avatarspec?animal=cat&color=sky&robe=<id>` (`components/avatar/AvatarSpecLab.tsx`) | One spec, 3 looks × 3 routes: live loader / `avatarThumb` / chat-stage snapshot. `window.__avatarspec` = read-out (keys, bake ms, cache hit after the 2nd call). |

**Evidence (iPhone portrait 390×780 @2x, software GL)**: `design/spec/moon-core/avatar-spec/iphone-cat-sky.png` + `.readout.json`, and `iphone-dog-coral-ombre.png` (robe pattern passes through all three routes). The three rows show the same cat in soft / normal / bold; the second `avatarThumb` call per look is a memory hit (puts+1, hit+1), bake ≈ 0.3–0.4 s in software GL.

**Adding kazari later (additive, no break)**: fill `spec.kazari = { item, colour }` (type and key already carry it) → add the nullable `avatar_kazari jsonb` column + DTO field (migration `0022`, then) → in `memberLookOf` pass it to `avatarSpecOf` → in the loader mount the hair with `model.attach(mesh,'head')` (`lib/animal3d-hair/kazari.ts`). Cache keys already differ, nothing stale can be served.

**Not done here (later lanes)**: (Moon: done, see 9.1) Jupiter / Mercury scenes still use their old figures; callers of `memberLookOf` do not yet read `tier === 'animal3d'`; a real-device bake time measurement (the 0.3 s is software GL).

### 9.1 Moon hero lane (done, Cost ¥0; owner decision 2026-12-29)

The Moon plaza hero and the animal members shown on it are the unified 3D animal. No new art, no paid generation, MONBAN untouched.

| Piece | Where | Notes |
|---|---|---|
| Hero = `loadAvatarModel(animal,{style})` | `components/moon3d/animalHero.ts` (`createAnimalFig`, `createAnimalHero`), `moonWorld.ts` (`heroKind 'animal'`, option `heroAnimal`) | animal x colour x look x robe (no kazari). Drawn unbent in the `player` group, 1.15 scene units tall (= the Moon hero's 1.2; the arrival used the same number), 1 skinned draw, ~11.5k tris. A 0.4 s scale-in when the model arrives; the page veil (`Moon3DPlaza`) also waits for it (6 s at most). |
| Skeleton gait | `animalHero.ts` + `lib/temple/walkRig.ts WalkDriver` (imported, not edited) | The rig gets the ground the hero REALLY covers (`min(1.15 P.speed, dP/dt)`: a hero pressing into the sofa / rim stands, it does not walk on the spot) in figure heights/s (Moon walk 1.74 u/s = 1.51 h/s, run 2.67 = 2.33 h/s: the clips' natural range, gait scale 1) and the yaw rate as turn rate; `loco.v` set directly = no second easing. Idle while lying on the sofa. |
| Emote | tap on the hero (standing still) = `rig.emote('wave')`; `world.emote(n)` | The rig's own sleeve-safe emote limits; not stacked while one plays. |
| Arrival swap deleted | `arrivalFigure.ts` removed; `rocketPlay.ts` (no hand-off puff), `moonWorld.ts` (`animalOn` false) | The animal that walks out of the door IS the controlled hero. If the animal fails to load the old no-figure path (the kit body walks out) still works. |
| Friends | `components/moon3d/animalFriends.ts`, option `friendAnimals(userId) -> AvatarSpec\|null` (from `memberLookOf(..).spec`, tier `animal3d`) | Crowd rule: the nearest 2 risen friends (light mode 1; a chat / summoned friend counts as nearest) are LIVE skinned animals (shared geometry per animal via the unified loader, own skeleton + material per member); every other risen friend is ONE billboard of its `avatarThumb` (device-baked idle pose of the same avatar; feet placed from the picture's alpha box). A near friend still loading shows its billboard, then the live animal takes over. At most live + 2 spare skeletons are kept. Legacy mask / face / fullmask members (`spec` null) keep the kit's Moon body with their head. Wander speed drives the rig; held / chatting = idle. |
| Anchors | `world.heroAnchor()`, friend `proj` entries | Head-bone world position + 0.2 figure heights (same point as `rig.attach(obj,'head')` gives), on screen. |
| Fallback | `moonWorld.ts` | Unknown spec / failed load -> `heroKind` becomes `moonBody` (the kit stand-in), the plaza is never left without a hero (e2e: aborted `rabbit.glb`). `?hero=moon|moonBody|avatar` keeps the old figures (lab). |
| Boarding / launch | unchanged machine (`lib/moon3d/rocket.ts`) | The animal walks to the door, goes in under the hull's lift / shrink profile, tap-out walks it back (stages walkTo, opening, goIn, closing, inside, openingOut, goOut, closingOut, idle, filmed). |
| Lab | `/lab/moon3d?animal=&colour=&look=&robe=` (hero), `&animals=1` (every friend an animal, spread over 8 animals x 8 colours x 3 looks x 5 robes), `&live=N` | With core on and a profile with a spec, the hero is the member's own animal. |

**Budget** (390x844, software GL, `world.stats()`): plaza + hero 13 draws / 29.5k tris; hero + 2 live friends + 6 billboards 23 draws / 49.6k tris (dsf 3 run); the whole arrival incl. rocket peaked at 19 draws / 33.7k tris; with 3 live friends (tried first) 21 draws / 63.6k, so the default is 2 (every live animal is ~11.5k; the world's own plaza budget is 65k, the owner's limit 80k). The step cost in software GL is not a device number (real frame rate NOT measured here).

**Foot slide**: rig speed x drawn height vs ground speed differ by 0.06 % (walk) / 0.08 % (run); stance feet at steady speed move 2.0 % of the distance travelled (mean 0.0017 u/frame, max 0.009); the planted foot is constant to 4 decimals in the frame series. Larger numbers appear only in the frames where the speed ramps up / down.

**QA without `next dev`** (disk was full): `apps/web/scripts/e2e/moon-hero3d-serve.mjs` bundles the REAL `createMoonWorld` with esbuild (`moon-hero3d-harness.ts`) and serves it with `public/`; `moon-hero3d-film.mjs` (idle, walk, run, turn, wave + measurements), `-arrival.mjs` (arrival -> controls -> tap-in / tap-out), `-crowd.mjs`, `-sofa.mjs`. Specs: `e2e/moonhero3d.spec.ts` (4 tests) and `e2e/moonarrive.spec.ts` (hand-off now asserts NO swap), both run with `MH_PATH=/` / `MA_PATH=/` against the harness (all pass); vitest `animalHero.test.ts`, `animalFriends.test.ts`.
Evidence: `design/concepts/moon/hero3d/` (iPhone 390x844 dsf 3 first: walk film + arrival/boarding film; then dog, cat, rabbit, sheep, wolf, deer (hamster / koala films were queued behind other agents and are not included) with different colours / looks / robes; 360x780 dog, 430x932 cat, iPad 820 wolf; crowd; sofa; `readout.json` + `contact.jpg` + `film.webm` per folder). Every size: 13 draws / ~29.5k tris (no friends), steady foot slide 2.0 % of travel.

**Open / not done**: real-device frame rate and thumbnail bake time; the sofa: the animal walks up and sits on the rim with the dome camera taking over (see the sofa contact sheet), the lying basis itself was not exercised separately; the flat chat still shows the painted chibi (W6); name labels / bubbles read `proj` / `heroAnchor` (the page's own overlay for the hero is not added here).

### 9.2 W2 real login → temple start → profile save (G16, done, Cost ¥0; owner decision A 2026-12-29)

The temple start is the real entry. New member: login → gate → MONBAN reception (name + birth, same for every age, ONE PUT) → hall → fitting room (animal, colour, look, robe) → 「きる」 (second PUT) → overhead → rocket → Moon arrival. Existing member: straight to the app; 「きがえる」 (profile sheet, `/temple/start?revisit=1`) reopens the fitting room. Details, routing table, adapter rules and the removed files: **TEMPLE-START.md section 21**.

| Piece | Where |
|---|---|
| Real adapter (two PUTs, validation reuse, retry, no double save, name from the core after a reload) | `apps/web/lib/temple/fp/coreApi.ts` (+ `coreApi.test.ts`) |
| New / existing decision, per-member progress + launch marker | `lib/temple/fp/entry.ts` (+ `entry.test.ts`); `lib/core/entry.ts` route `start` |
| Host + routes | `components/temple/StartEntry.tsx`, `app/temple/start/page.tsx`; `LoginFlow` (profile phase removed), `EnterApp`, `TempleScene`, `ProfileSheet` (「きがえる」) |
| Robe on the core | migration `apps/core/migrations/0022_avatar_robe.sql`; core-types `AvatarRobePattern`; `profile/service.ts`, `chat/look.ts`, `ring.ts`, `chat/service.ts`, `account/delete.ts`, `db/schema.ts`; web `coreAdapter` (capability check + device fallback), `memberLookOf` (`avatarRobe` → spec.robe) |
| Legacy 2D flow | deleted (TEMPLE-START §21.5); kept: legacy avatar display, `lookOf`, painted fallback |
| GL telemetry | `reportGlOk('templestart')` |
| Tests | web vitest (entry, coreApi), core `templeStartEntry.test.ts` (PGlite, real server, web adapter), e2e `start-entry.spec.ts` (stubbed core) |

**Deploy core (real) before the web release**: migrations `0020_mana_lots`, `0021_avatar_look`, `0022_avatar_robe` (+ the Saturn lane's `0023_works_genre`, `0024_saturn_feed`). Order is safe either way (the web checks `GET /v1/profile/options`).

## 10. Status: B1 Bluena on every screen (code done, Cost ¥0; furniture UX NOT built)

Owner requirements (2026-12-29): (a) tap Bluena any time, (b) Jupiter / Mercury (later Saturn) collects land in Bluena, (c) items can be sent to friends in chat, (d) pictures made with Bati go into Bluena, (e) "fly to a planet" will be started from the furniture around the Moon sofa (**not built here**; this lane only prepares `lib/bluena/api.ts`). Decisions applied: D3 own works only can fly, D5 Bluena starts empty, D6 in-app only.

| Gap | Now | Where |
|---|---|---|
| G8 "Bluena entry on every screen" | **superseded 2026-12-29 (owner correction, see §12)**: there is NO Bluena icon / button. The old shared icon (`BluenaDock`, `lib/bluena/dock.ts`, the root-layout mount, the "steps aside" logic) is removed; the Bluena that FOLLOWS you is the entry. | see §11 |
| keep from a Jupiter / Mercury room calls the core | **was missing, now done**: the rooms' keep (`InteriorRoom`, `OshiTreeRoom`) wrote only to the local inbox; it now also calls `POST /v1/me/collects {workId}` when the core is on and the id is a core work id (the room's mock ids request nothing). The shelf reloads on the `bluenaChanged` event. | `lib/bluena/keep.ts`, `useCoreShelf.ts` |
| G10 part: Bati "make image" saves to Bluena | **done with a FAKE generator**: every new result card in the Bati chat is generated by `fakeImageGenerator` (seeded canvas JPEG, cost ¥0), uploaded (`/v1/media`) and saved as a PRIVATE `art` work via `POST /v1/works` (Idempotency-Key per result: a retry never makes two). The chat shows one quiet line 「ブルーナに入れました」 (failure: 「ブルーナに いれられなかった」). It shows in the 'made' row and opens from Bluena. Not done: mana charge through the making engine (`/v1/making`), the real generator, Bati's brain; the lab's scripted autoplay does not save. | `lib/bati/makeToBluena.ts`, `app/lab/bati-talk/BatiTalk.tsx` |
| Item model for flying | **done**: `BluenaItemDto.fly?: 'ready' \| 'posted' \| 'back'` (own works only; additive, optional). With `id` (= work id for own works), `kind`, `authorId` (owner), `at` (created_at) this is all the furniture lane needs. | `packages/core-types/src/bluena.ts`, `bluena/service.ts` |
| G11 thin client API | **done (flight itself NOT included)**: `listBluena`, `openItem`, `canFly` / `flyVerdict` / `flyTarget` (D3), `sendToFriend` / `sendToFriendId` (one work card), `openBluena()`. Calling `POST /v1/works/:id/post` is left to the furniture lane. | `lib/bluena/api.ts` (+ `api.test.ts`) |
| G15 account delete cleans Bluena / placements | **already done in `purgeUser`** (inline SQL: collects, folders, list, placements, copies of the leaver's works); this section's older note ("not called yet") was stale. Now pinned by a test. | `test/bluenaFlow.test.ts` |
| F4 send to a friend | works (work card, receiver keeps by messageId, unsend removes the copy); pinned in the new integration test. | `test/bluenaFlow.test.ts` |

Tests: web `lib/bluena/api.test.ts`, `keep.test.ts`, `lib/bati/makeToBluena.test.ts`; core `test/bluenaFlow.test.ts` (PGlite: starts empty, made + fly state, keep from a planet, own work refused, work card to a friend and keep, unsend, account purge).

## 11. Status: furniture launch (the "とばす" action through the Moon's furniture) (done in lab + plaza, Cost ¥0; owner decision 2026-12-29)

Closes the web half of **F7** ("fly this from Bluena") and gives it its owner-approved form: one piece of furniture = one planet; the item's kind picks the piece; the hero auto-walks to it; a small fly-away plays; the core call `POST /v1/works/:id/post` is made from `apps/web` for the first time (`lib/works/post.ts`). Full design: `FURNITURE-LAUNCH.md`.

| Piece | Where | Notes |
|---|---|---|
| 8 default pieces, fixed planet link, 2 awake / 6 sleeping | `lib/moon3d/furniture.ts`, `components/moon3d/furnitureModel.ts` (procedural, one merged draw), `furnitureWorld.ts` | Ring = the 8 placement spots; Jupiter and Mercury at the two front spots; state = `PLANETS[p].available`. Off with `?furn=0` or while `?place=1`. |
| Launch state machine | `lib/moon3d/furnitureLaunch.ts` | idle -> walking -> posting -> flying -> done; errors: offline, kind not accepted, not own, already posted (88 h flight), sleeping, full, auth. |
| Auto-walk | `moonWorld.ts` (`world.furniture.goTo`) | Planner round solids / friends, solids push out, stall guard, turns to face the piece. Cancelled by any steering. |
| Core call | `lib/works/post.ts` | Core on: `POST /v1/works/:id/post`; off: in-memory mock with the same answers. |
| Entrances | tap a piece (picker of own, unposted works of that kind, from B1's `listBluena`); "とばす" in the opened Bluena item (`OpenedView.onFly`); chat gets only a hint (specified, not mounted: B1's lane) | |
| Lab | `/lab/moonfurniture` | `?furnstate=all|none`, `?postfail=NETWORK|ALREADY_POSTED|PLAZA_FULL`, `?reduced=1`. |

**Budget** (390x844 dsf 3, software GL): furniture 4,064 triangles and 1 draw (all 8 awake: 2,766 / 1; +about 130 triangles and +1-2 draws while the card flies); plaza 39.7k triangles / 21-22 draws (budget 80k / 45).
**Tests**: `furniture`, `furnitureLaunch`, `furnitureFly`, `furnitureSource`, `furnitureModel`, `tapLogic` (openFurniture), `lib/works/post` (core answers via a fake fetch). Still **missing**: an e2e with the real core (F8's clock-jump script C3 now has its UI step: pick the piece, "とんでいった", +88 h).
**Evidence** (`design/concepts/moon/furniture-launch/`, iPhone 390x844 dsf 3 first): first view, the 8 pieces (debug overview camera: all awake, real states, ring zoom), sleeping piece tapped (first view and overview), picker, the auto-walk and the fly-away (sequence sheet), the done line, the offline error, reduced motion; 360x780, 430x932 and iPad 820x1180 first view + picker + overview. Swiftshader only, not seen on a real iPad.
**Open**: the card shows a flat colour (the work's own thumbnail later); real models ¥46.5 x 9 not spent (FURNITURE-LAUNCH §9); `?place=1` and the furniture share the 8 spots (owner decision later); the Bluena `BrowseItem` has no "posted" field (the core's `ALREADY_POSTED` answer covers it).
Not verified (old icon, now removed, see §12): the icon was never looked at on a real screen.


## 12. Status: Bluena and Bati follow you on every planet (owner correction 2026-12-29, Cost ¥0)

Rule: Bluena is a companion that always floats behind the user and follows (like Bati). **No Bluena button anywhere.** Tap Bluena = Bluena opens (the existing shelf UI, `components/moon/Bluena.tsx` / `BluenaShelf`, unchanged); tap Bati = the Bati talk (`app/lab/bati-talk`, the Moon's chat). On the Moon this already existed in 3D (`bluenaModel.ts`, `batiFollow.ts`); it is untouched.

| What | Now | Where |
|---|---|---|
| Shared follower module | **done**: pure placement (`spots`, `stepSpot`, `clampSafe`, sizes, scene table, gate) + one DOM layer `PlanetFollowers` that also mounts the shelf and the Bati talk. Same lag maths as the Moon. Shown only with the core on + signed in, or `?followers=1` (lab). | `lib/follower/placement.ts`, `components/follower/PlanetFollowers.tsx` |
| Jupiter + Mercury meadow | **done**: anchor = the hero's screen point (`view.anchor()`). Their hero already RIDES Bati (Jupiter wings / Mercury jelly), so Bati is the ride (`mount`): a smaller Bati chip at the flank; Bluena over the shoulder. | `MeadowLab.tsx` |
| Planet rooms (Interior, Oshi tree) | **done**: no figure to follow, the pair rests low near the thumb. Their pouch counters are DISPLAY-ONLY again (counter + fly-in target), not a button. | `InteriorRoom.tsx`, `OshiTreeRoom.tsx` |
| Temple hall | **done** (rest position). | `TempleScene.tsx` |
| Saturn (trike scene, other lane) | **one line to add**: `<PlanetFollowers scene="saturn" anchor={() => ({ x, y, h })} />` with the rider's screen point; `saturn` = `mount` (Bati is the trike; Bati chip at its flank, Bluena over the rider's shoulder). Not mounted here because the scene is not on this branch yet. | |
| Sofa dome = Bluena shelf | **was a mismatch, fixed**: the Moon sofa dome kept its own in-memory mock even with the core on. Now (core on) it loads and edits the SAME store as the shelf (`bluenaStore()`), reloads when you sit down and on `bluenaChanged` (keep on a planet, picture made in Bati chat). | `lib/bluena/sofaLink.ts`, `DomeBrowser.setSource/onLibrary`, `Moon3DLab.tsx` |

Kept from B1: Bati-chat image to Bluena, `keep()` in rooms to the core, `lib/bluena/api.ts` (API unchanged; `openBluena()` is what the follower sends), tests.
Tests: `lib/follower/placement.test.ts` (on screen / apart / lag / sizes at 360, 390, 430, iPad), `lib/bluena/sofaLink.test.ts` (the sofa and the shelf show the same data; a planet keep and a Bati-made picture reach the sofa; edits go to the same store, one at a time). Pictures: `design/spec/moon-core/bluena-follower/` (Jupiter and Mercury 390x844, taps, 360 / 430 / iPad).
Not verified on screen: Moon plaza with the new sofa link (needs the GLB assets and a core), rooms and temple (same layer, rest position). The Bati talk in the pictures lacks its Bati figure (assets not checked out in the lane).

**Update 2026-12-29 (owner): decoration placement == furniture, now ONE system.** Furniture is always on (`?place=1` no longer disables it), pieces turn in 45 degree steps and swap designs of the same planet, and a piece can only stand on its own planet's spot (`lib/moon3d/furnitureLayout.ts`, persisted). See `FURNITURE-LAUNCH.md` §11.

**Update 2026-12-29 (owner): the Moon furniture also stands left of each planet's My ~ entrance** (Jupiter My Tree, Mercury My Island; Saturn slot defined, provisional) in the design chosen on the Moon, synced live; `FURNITURE-LAUNCH.md` §12.

### 9.3 Seeded cast and "around my tree" (stage 1, core-test only, 2026-12-29)
A 28-member fictional cast with the NEW avatar, `GET /v1/me/around`, the test-row leak guard and the visit-data tests are described in `SEED-PLAN.md` (stage 2 = production, NOT done, needs the owner's OK).

### 9.4 Person oshi (core done, 2026-12-29)
Oshi includes people (ported from the old API's `follows`, comparison table in SEED-PLAN §9.2): migration `0025_member_oshi`, `/v1/me/oshi*`, `members[].relation` in `/v1/me/around`, Saturn home feed. Release list now 0020-0025. See `SEED-PLAN.md` section 9; the staging plan is section 10, the carry-over answer and the production smoke test are section 11.
Decided 2026-12-29: scan cutoff day = today, Saturn keeps the recent-strangers lane, no oshi mark on the rider (SEED-PLAN.md, Decisions after section 11).
Person oshi cap is 8888 (owner 2026-12-29), paged and single-query feeds: SEED-PLAN.md section 9.3.
Uniform plaza rule (owner 2026-12-30): friend or oshi appears around only while a work flies (< 88 h); friends stay visitable elsewhere: SEED-PLAN.md, last decision.
Friend visit button 「たずねる」 (friends list + profile): SEED-PLAN.md, end.
