# Profile creation screen (lab `/lab/profile`)

> **DELETED 2026-12-29.** The 2D profile flow described below (`/lab/profile`, `ProfileFlow`, `DefaultProfileSteps`, the figure job screens) no longer exists. Creation is the temple start (TEMPLE-START.md section 21): MONBAN's reception (name + birth) then the fitting room (animal, colour, look, robe); the core contract (PUT / GET `/v1/me/profile`, tiers, birth lock, `avatarLook`, `avatarRobe`) and the display of legacy mask / fullmask / face avatars are unchanged. The text below stays as the record of the old flow and of the rules the core still applies.

Built 2026-12-22 against `PROFILE-CONTRACT.md` plus the owner's later decisions (below). Lab only (not in the app nav). Mock adapter, no network, no photo upload.

## Flow (one decision per screen, swipe carousels, moon-phase dots)
name > birth year+month > face > member colour + robe style (one screen) > [結社のしるし (glasses) > ears, faces only] > confirm > welcome.
* Every choice is ONE big round item in the centre of a snap carousel (neighbours smaller, arrows 44 px): animals, full-face masks, planet-disc colours, glasses, ears. Menus are data-driven (`components/profile/lists.ts`, `pickLists`): the UI renders whatever the list holds.
* Colour step: the chibi in the robe, both styles (whitish R3, full F2) visible side by side, tap to pick style, swipe the planet discs to change colour; both recolour live (`useRecoloured`).
* Background: outer space + a strip of the Moon plaza's own quilted floor (`public/lab/profile/moon-floor.webp`, cropped from `public/lab/moonchat/sky/moon-chat-ipad.webp`).
* Names: step title 「結社のしるし」, copy 「みんなが つける けっしゃの しるし」 (adults: 「…おでこに あげても いいよ」); ears 「みみを えらぼう / どうぶつの みみを つけるよ」; guardian box 「おうちの人に ゆるしを もらっています」.

## Age rules (owner, latest)
| tier | face choices | glasses | ears |
|---|---|---|---|
| elementary 8-12 | animal or full-face mask, never a face | - | - |
| junior high 13-15 | animal (2026-12-28; before: full-face masks only); WITH the guardian box: face too | on the eyes only | required (face) |
| high school 16-17 | animal / mask; WITH the guardian box: face too | on the eyes only | required (face) |
| adult 18+ | face / animal / mask | everyone must pick a pair; eyes or forehead | required (face) |
Purchases under 18 need guardian consent (note on confirm). Photo: memory only (object URL), never uploaded; the PUT body carries `avatar:{kind:'face'}` + `faceConsent`.

## Fields used (contract + PROPOSED, to reconcile with core)
Contract: `avatar`, `faceConsent{version,guardianPermissionChecked}`, `glassesId` (8 ids), `guardianPermissionChecked`, tiers, min age 8.
Proposed: `glassesWear 'eyes'|'forehead'` (forehead 18+), `earsId` (an animal id, required with a face), avatar kind `fullmask` (+ ids: kitsune oni smile cat moon star rabbit plain). Junior-high face is NOT moon-only (planetAvatar not used).

## Files
`lib/profile/{tier,flow,animals,masks,glasses,flags,adapter}.ts` (+ `profile.test.ts`), `components/profile/*` (ProfileFlow, Carousel, Glasses (glasses / ears / masks as inline SVG), lists, ui, theme), `app/lab/profile/page.tsx`, assets `public/lab/profile/`.
Rules mirrored from `packages/core-types/src/profile.ts` (the web app does not depend on it; tests pin the borders). Swap to the core = one adapter with `get()` / `put()`.
Login hook (not built): after `POST /v1/auth/code/verify` answers `isNewAccount: true`, mount `<ProfileFlow adapter={coreAdapter} onDone={...} showPhoto={profile.permissions.facePhoto} />`.
Lab params: `?look=night|paper &step=name|birth|face|colour|glasses|ears|confirm &name= &birth=2008-05 &animal= &mask= &photo=1 &guardian=1 &mc= &robe= &glasses= &wear=forehead &ears= &now= &photoui=0 &chrome=0`.

## Round 3 (adult flow only, owner 2026-12-22)
Adult path first; under-18 code is kept but not shown until approved (high school, then junior high, then elementary).
* Text cut to titles, buttons, the name label, the consent line (and the guardian box for under 18).
* 結社のしるし / みみ / おめん / どうぶつ: the figure (transparent body, no circle, no crop) large on top, a dense snap row below (centre item bigger, ~6 items visible).
* Art: masks restyled (ivory / indigo / gold / vermilion), glasses with gold rim line + glint, ears refined. SVG is the stand-in; a painted set needs the paid batch below (not approved, nothing spent).
* Storyboard for the staged intro (round mirror > pasha > sucked into the summon shell > shell closes (working loop) > reopens, 2D hologram > pick colour / glasses / ears ON the hologram; failure = closed shell + one retry): `profile-flow/storyboard-intro-mirror-shell-hologram.jpg`. NOT built yet (waiting for approval); build plan: `?gen=fast|slow|fail`, reduced-motion = simple fade, photo object URL revoked when the mirror is absorbed.

## Round 4 (adult flow, owner 2026-12-22): simplified
Adult path: name > birth > face PHOTO (only; no animal / mask choice) > ANIMAL (ears) > member colour + two robe styles > confirm > welcome.
* Ears: exactly 8: dog, cat, bear, rabbit, squirrel, sheep (with curly horns), wolf, fox (`earsId`, lib/profile/ears.ts). Row of 8; the chosen ears show live on the figure.
* A standard ROUND sunglasses pair is the default for every face (`glassesId: 'round'`), drawn as an overlay for now (a stand-in for the pair that will be painted into the generated figure; pending the quality test).
* The しるし step (glasses / oversized glasses / masks / half masks, exclusive `glassesId` XOR `maskId`) is HIDDEN, not deleted: `GlassesStep` + art + data model stay (masks and other glasses become goods later). Under-18 paths still need mask / animal avatars and will be built one by one.
* Fields now sent for an adult face: `avatar:{kind:'face'}`, `faceConsent`, `glassesId:'round'`, `glassesWear:'eyes'`, `earsId`. Proposed extras kept in the model: `maskId` (exclusive with glassesId), `glassesWear`, glasses ids `xl-*`, avatar kind `fullmask`.

## Round 5 (adult flow): titles, colour depth carousel, STAGE / CONTROLS split
* Photo step: no title, no 「選ぶ」, no consent line / check box (18+ flow; consent is implied for adults). A floating mirror SLOT (`MIRROR_ART` in `Stage2D.tsx`: drop the painted transparent PNG there; a placeholder frame today) + a small shutter mark; tap either to take the photo (camera input only).
* Titles: animal step 「なりたい動物」, colour step 「結社の色」 (UI wording; internal field names unchanged: `memberColor`). No other text on those screens.
* Animal step: NO character (not generated yet at that point): the chosen animal BIG on top, a dense swipe row below. 8 ears: dog, cat, bear, rabbit, sheep, wolf, deer (the fawn: large soft leaf-shaped ears with pink insides, tiny antler nubs optional; replaced the panda 2026-12-24, mirror art mirror-ears/deer.webp), tiger. Squirrel and fox are out of the adult list but `isEarId` keeps accepting them (core-types compatibility). Art = `public/lab/profile/animals/<id>.webp` (`earArt(id)`): placeholders are the painted cut-outs (sheep = my quick drawing); replacing a file swaps the art, nothing else.
* Colour step: ONE figure big in front, the neighbours' figures behind (smaller, offset, dimmed); swipe / drag rotates them (smooth turn), tap a back figure to jump. The planet discs below are a snap carousel too (centre disc big ~92 px, neighbours smaller on both sides, overlapping a little so 5 stay visible at 360-430); swiping the discs rotates the figure in front and dragging the figures moves the discs (one `colour` value, both follow). The robe style is a small two-way switch (two tiny thumbnails). Live recolour.
* **Stage interface** (`lib/profile/stage.ts`): the visual top area is a separate component from the controls and the flow state. `StageProps` = `{ step: photo|animal|colour|confirm|done, animal, colour, robe, glasses, colours, photo:{state: idle|captured|generating|ready|failed, url}, onShutter, onRotate(±1), onRetry }`. The controls (swipe rows, buttons, shutter mark) and `lib/profile/flow` know nothing about rendering. Default = `components/profile/Stage2D.tsx` (2D art, incl. the closed shell for generating / failed). A 3D scene (figure standing on the summon-pad shell) swaps in with `<ProfileFlow Stage={Stage3D} />`. Layout rule: stage on top, controls at the bottom. No 3D is built.
* core-types sync note: `earsId` ids = dog cat bear rabbit sheep wolf deer tiger (+ legacy squirrel, fox, panda accepted: panda is dormant since 2026-12-24); proposed extras unchanged (`glassesWear`, `maskId`, `xl-*` glasses, avatar `fullmask`).

## Animal step compare patterns (lab flag `?animalstage=`)
* **DEFAULT (owner decision): `mirrors` carousel**: a swipeable carousel of whole pre-made mirrors, one per animal; the mirrors THEMSELVES are the selector (snap, momentum; the centre mirror is big, neighbours peek smaller from behind). No icon row, no animal name, title 「なりたい動物」 only. The photo stays in every glass (the ear mirrors' glass: centre x=512, y=620, radius 225 of 1024 -> `GLASS_EARS`). The photo step's cloud mirror stays in place (same size / position, the step skips its entrance animation) and dissolves into the first ear mirror. Stage events: `animals`, `onPickAnimal`.
* `?animalstage=big`: the chosen animal big, no mirror (old).
* `holo`: the cloud mirror stays, only the EARS (SVG, pastel tint + scan lines, slightly transparent) change; old ears flicker out, new materialise with a tiny sparkle (~340 ms; reduced motion = crossfade). `components/profile/AnimalMirror.tsx` `HoloMirror`.
* (superseded by the carousel above) a whole pre-made mirror per animal (`public/lab/profile/mirror-ears/<id>.webp`, copied from `design/concepts/moon/profile-art/mirror-ears-<id>.webp`; cloud1 fallback if a file is missing); swiping slides / scales the mirror with a brief shimmer. The glass in these files is NOT at the same place as cloud1 (centre 0.499/0.605, diameter ~0.45 vs 0.4995/0.4897/0.534), so the photo mask uses its own constants (`GLASS_EARS`). `MirrorsSwap`.
* Both keep the member's photo in the glass; the swipe row stays; the stage prop is `StageProps.animalStage`.

## Stage 2C: mirror -> shell -> hologram waiting animation (adult flow, built 2026-12-22/23)
* Order: consent card > photo (cloud mirror shows the LIVE front camera; tap = pasha: one white frame + squash; denied camera = file input) > animal (ear-mirror carousel) > `つぎへ` starts the generation (ears are baked in) > the photo mirror (wearing the ears) is drawn into the 2D summon shell, the shell closes and pulses while colour is picked > shell opens once, hologram figure rises > confirm > done.
* Waiting loop (no text, no spinner, 30-100 s): breathing glow tinted by the chosen colour (small hue drift), star sparkles drifting up, an occasional gentle tilt, after 40 s a slow second ring. Failed: shell stays closed with shake marks + one `もういちど` button (the only retry). Reduced motion: plain fades.
* **No redo (owner)**: once the generation starts the photo and the animal can no longer be changed: the back arrow is hidden on the colour step (`canGoBack(d, started)`, `FROZEN_AFTER_GENERATION`); before the start going back is free; colour and robe stay free (applied in code); confirm can go back to colour. The failure retry is the only redo.
* Driven only by `StageProps.photo.state` + `photo.startedAt` (+ optional `onCapture`, `onRetake`, `shutterTick`, `figureUrl`). Files: `components/profile/{ShellStage,useCamera,Stage2D}.tsx`, `lib/profile/gen.ts` (mock generator `?gen=fast|slow|fail` when no `figureApi`).

## Generation wait UX (owner iPad report 2026-12-23; `lib/profile/figureFlow.ts`, tests `figureFlow.test.ts`, `e2e/profile-generation.spec.ts`)
Why it was confusing: the colour step stays open while the figure is made (Stage 2C), but its 「つぎへ」 was only gated on the colour, and the confirm gate treated "no picture in memory" as "no photo, nothing to wait for". A job that failed at once therefore showed the colour step with a shell + 「もういちど」, a live 「つぎへ」, and then the confirm step with a dimmed button and no reason.
Rules now (one pure function, `figurePhaseOf`; phases none / idle / pending / ready / failed):
* **Waiting (pending)** = the shell stage + the colour controls (colour is chosen during the wait, as designed) and ONE disabled foot button reading 「つくっているよ」. No 「もういちど」, no 「つぎへ」, no confirm button, no back arrow (the reducer also refuses `next` while the figure is not ready: `figureOk`).
* **Failed** (any job error: upstream, quality, timeout, budget, bad_photo, internal, profile, no connection, or past the client deadline 200 s) = ONE screen: the closed shell with shake marks, a sentence by cause (`bad_photo` / unreadable picture: 「しゃしんが うまく よめなかったよ」; everything else 「うまく つくれなかったよ」) and exactly one button 「もういちど」. No colour controls, no foot button, no back. 「もういちど」 starts a NEW job: the picture is still in memory -> POST again with a FRESH Idempotency-Key (the core answers a repeated key with the old job and starts nothing; only a request that got no answer at all repeats its key); the core answering `job_running` (409) = keep waiting for that job. After a reload the picture is gone: the one button starts over at the photo step (consent card asked again).
* **Confirm** is reachable only with `none` (animal / mask avatar: the explicit fallback chosen on the face step, nothing is generated) or `ready`. 「これで はじめる」 is disabled only while saving.
* **Reload during generation** (`/lab/login` and `/lab/profile?figureapi=1`): the early save made the profile `complete`, so the login page now asks `GET /v1/me/profile/face-photo` first: `generating` resumes the waiting screen at the colour step (draft rebuilt from the profile; the birth stays in the core and is left out of the PUT), `failed` with no figure resumes the failure screen; a member with a figure, or a non-photo avatar, is not resumed.
* **Polling**: every 1.5 s; 6 failed status requests in a row, 401/403, a job the core no longer knows, or no result after 200 s (core job timeout 180 s) = the failure screen.
* Mock modes: `?gen=fast|slow|fail|failphoto|failever` (+ `&figureapi=1&genms=` for the core-style job double with a sessionStorage job).

---

# Phase D: the DEFAULT profile = 1 of 8 animals x 1 of 8 colours x 1 of 3 looks (free); the photo profile is the paid option

Owner-approved 2026-12 (PROFILE-DEFAULT.md = recolour + looks, PROFILE-3D.md = the 3D animals). This section supersedes the "Round 4 / 5" adult order above for NEW profiles; everything above about the photo path (consent card, generation wait, failure screen, price card) is unchanged and now sits behind one optional button.

## Flow (iPhone portrait first; one decision per screen; same layout on every step: big preview on top, choices under it, one button)
`name > birth > animal > colour > confirm > welcome` (5 moon dots). **LEGACY 2D flow** (owner 2026-12-28 later: no 2D entry; the real creation is the temple start's fitting room, animal + colour + look, TEMPLE-START.md section 17; this 2D flow is not deleted only because the temple start is not the real entry yet, see "Legacy" below). The look is NOT asked in THIS flow; it is ふつう (`DEFAULT_LOOK = 'normal'`) and is changed later in the fitting-room revisit (tab かお, TEMPLE-START.md) or the profile edit; `avatarLook` stays in the data model and the PUT body (sent as `normal`).
* **animal** 「どうぶつを えらぼう」: the picture of the chosen animal (its own colour, look ふつう) + 8 round cards (4 x 2, face crop of the ready thumb). Dog, cat, rabbit, sheep, wolf, deer, hamster, koala. **Not selectable: fox** (story / keeper character). Under the grid, a separate small plate 「しゃしんで つくる (有料)」 (adults only, only when the core's photo path is open): it leaves the free flow for the older photo steps (consent card with the price line 「アバターづくり さいだい N マナ」, camera, ears, colour, confirm). Back from its first step returns to the animals.
* **colour** 「いろを えらぼう」: 8 plain colour discs (the member colours: sakura #F5889E, coral #F5AC6A, tamago #FBD76A, wakaba #BBCD82, mint #5CC9C6, sky #A9D9F2, fuji #D1B5F7, ruri #6591F2), 4 x 2, one caption with the colour's name, the preview recolours live. The first time an animal is picked the colour starts as that animal's OWN colour (1:1 default: dog wakaba, cat fuji, rabbit sakura, sheep coral, wolf ruri, deer mint, hamster tamago, koala sky); any colour for any animal; a colour the member chose stays when they go back and pick another animal.
* ~~**look** 「かおを えらぼう」~~ (removed from creation; `DpLookStep` stays in `DefaultProfileSteps.tsx` for the later look edit): ふんわり (soft) / ふつう (normal, default) / きりっと (bold); each option shows its own face once composed, the preview shows the chosen one; the other two are composed in the background so switching is instant.
* confirm 「これで いい？」 (picture, name, colour disc, a one-line 「ねこ ・ るり」) > 「これで はじめる」 > 「ようこそ、<name>」.
No text beyond titles, labels and buttons; no emoji, no glow, no ranking, no "AI".
Who gets it: **EVERY age tier** (owner 2026-12-28, see "Same flow for every age" below).

> Update 2026-12-28 (owner: only animal and colour at creation): the flow below that says `... colour > look > confirm` is now `name > birth > animal > colour > confirm`; `stepsFor` no longer lists `dpLook`, tests (`defaultFlow.test.ts`, `e2e/profile-default.spec.ts`) check it, the confirm line has no look. The step id `dpLook` and the `look` reducer action are kept for the later edit.

## Data model (what is stored where)
| value | field | where | new? |
|---|---|---|---|
| animal | `avatar: { kind: 'animal', id }` (id = one of the 8; the core's `ANIMAL_IDS` already holds them) | users.avatar_kind / avatar_id | no |
| colour | `memberColor` (the member colour that already drove the plaza robe) | users.member_color | no |
| look | `avatarLook: 'soft' \| 'normal' \| 'bold'` (omitted / null = ふつう) | **users.avatar_look** | **yes** |
| robe | `robeStyle: 'full'` (required field; the animal art is the full robe) | users.robe_style | no |
`avatarLook` exists only on an `animal` avatar: the body is refused otherwise (`BAD_REQUEST avatarLook not_allowed`), a face / mask save clears it, the DB has `CHECK users_avatar_look_chk` (look IS NULL OR (avatar_kind = 'animal' AND look IN (...))). Responses omit the field when none is stored, so every older response is byte-for-byte unchanged.
core-types: `AVATAR_LOOK_IDS`, `AvatarLookId`, `ProfilePutBody.avatarLook`, `ProfileDto / PublicProfileDto / LookFields(chat, ring).avatarLook`, `ProfileOptionsDto.avatarLooks`. core: schema + migration `0021_avatar_look.sql`, profile service (put, dto, public), `chat/look.ts`, ring, chat members, account purge / figure delete clear it. Web: `Draft.mode / animal / look`, `ProfileInput.avatarLook`, `Profile.avatarLook`.

* Round 5 compositor port (from the round 4 node twin): catalog `contours.<id>.earScale` multiplies the ear sprites, the fit table is chosen by head key `ears.fit['puffy-<contour>']` (else `puffy`), a fit entry may carry `mode` (behind | mid | front), `HumanRender.glasses` ('A'..'E') draws a pattern sprite (tooling only; not in the stored spec). A spec with the retired contour ids (`round` / `wide` / `slim`) or without a contour is read as `mochi` (`checkHumanSpec`); the cache key `HP_VERSION` is '2'.

## Migration / deploy implications  (**read before any release**)
* **Needs Deploy core (real)**: migration `apps/core/migrations/0021_avatar_look.sql` (one nullable column + one CHECK; additive, no backfill, no cast re-seed). Nothing else to deploy on the core side.
* **Web before core is safe**: the core's PUT body is strict, so the web asks `GET /v1/profile/options`; only when it lists `avatarLooks` does it send `avatarLook`. Against the old core the member's animal and colour are saved as before and the look is kept on this device only (localStorage `obolo.profile.look.v1`, filled back into `Profile.avatarLook`); friends see ふつう until the core is deployed and the member saves again (no automatic upload of the device's value). Tested (`webProfile.contract.test.ts`, "an older core").
* **Core before web is safe**: the new field is optional everywhere.
* **Entry flow, 2026-12-29: migration `0022_avatar_robe.sql`** (`avatar_robe`, CHECK classic / whitish / ombre / deep / midnight for an animal avatar only; `avatarRobe` in PUT body / ProfileDto / PublicProfileDto / ring / chat member / `profile/options.avatarRobes`) is deployed the same way as 0021: the web only sends `avatarRobe` when the options list `avatarRobes`, else the robe stays on the device. Release order: 0020, 0021, 0022 (then the Saturn lane's 0023, 0024).
* **Existing members keep working, nothing is rewritten.** An old animal avatar is mapped when it is DRAWN (`LEGACY_ANIMAL` in `lib/profile/defaultFigure.ts`): panda -> deer, mouse -> hamster, fox -> wolf, bear / polar-bear -> koala, red-panda / tiger / lion -> cat, penguin / owl / otter / hedgehog / squirrel / capybara / beetle -> hamster, unicorn / dolphin / whale -> sheep, dragon / shark / snake -> wolf, frog / turtle -> deer, phoenix / octopus / axolotl -> rabbit, elephant / gorilla -> koala; an id nobody knows is picked by hash of member id + id (stable). Colour = their `memberColor` (a legacy row without one: the id's deterministic colour, as before), look ふつう. Face avatars (photo profile, the demo cast: `earsId` dog / tiger / deer / rabbit / sheep / wolf / bear / cat) are untouched. The cast seeds have no mouse (the core never listed one) and use `deer`, not `panda`; no re-seed needed.
* mouse -> hamster / panda -> deer consistency: core-types `ANIMAL_IDS` has hamster and deer (panda stays only as an accepted legacy id, mouse was never in it); web `defaultProfile.ts` has the 8; `ears.ts` (photo path) lists deer and keeps panda as legacy; the pin test in `webProfile.contract.test.ts` checks the 8 against the core list.

## Pictures: how a default profile is drawn (2D baseline; 3D only where a 3D slot exists)
* Assets (shipped, `apps/web/public/profile-default/`, ~1.9 MB for all, an animal's own files ~190 KB when used): `<animal>.webp` 1024 x 1536 **with a transparent background** (the design art is on a cream card; `scripts/profile/matte-base.py` cuts it out: flood from the border + a second tolerant pass for the faint halo + edge un-mixing; checked at 2x on a dark ground for all 8), `<animal>.region.png` (region ids, 8-bit grey, id = (R - 20) / 26), `looks/*.png` (5 sprites), `<animal>.thumb.webp` 256 x 384 (own colour, ふつう, made with the same maths) for the cards.
* `lib/profile/defaultFigure.ts` (pure: spec, `dp:animal:colour:look` token, legacy mapping, `composeDefault` = recolour with the look's tints, then `applyLook`) and `defaultFigureClient.ts` (browser: decode art, compose in a **worker** (`defaultFigure.worker.ts`; page fallback), shrink to 768 x 1152, webp blob, **cached once per device**: memory + Cache API key `animal-colour-look-v1`; a waiting preview job is dropped when a newer one arrives; only the last two animals' art stays decoded, ~8 MB each).
* The token travels through the existing `figureUrl` slots: `lookOf` / `memberLookOf` give `figureUrl = dp:...` with `mc: null` (nothing recolours it again); `Figure` (profile page, friend card) and `FlatFigure` (chat) draw it once composed and stay hidden until then. Lists use the same url cropped to the face (`FaceChip`).
* Not wired: the plaza's 3D scene still draws the member-colour stand-in 3D kit head for an animal member (its slot is the generated 3D head). Wiring `loadAnimal3d(animal).setStyle(colour, look)` there is the next step (PROFILE-3D.md); chat / lists / profile / friend cards already show the animal, so a member can look different in the plaza than in the chat until then (the old rule "no flip" is broken on purpose for animals, owner to confirm).

## Cost / perf (measured on this machine, headless Chromium under load)
First compose per profile 1.0-3.3 s (cat the slowest), the main thread stays alive (longest frame gap 67-97 ms during compose; the rest is canvas copy), repeat 0 ms (memory) and a reload reads the Cache API. A picker colour tap is one compose (the previous picture stays until it is ready). Payload: one animal's base + region ~190 KB, the 5 sprites ~70 KB, a finished picture ~60-100 KB. Nothing is generated or paid (0 yen).

## Files
New: `lib/profile/defaultFigure.ts`, `defaultFigureClient.ts`, `defaultFigure.worker.ts`, `defaultFlow.test.ts`, `components/profile/DefaultProfileSteps.tsx`, `app/lab/profile-default/page.tsx` (QA page), `e2e/profile-default.spec.ts`, `public/profile-default/**`, `scripts/profile/matte-base.py`, core `migrations/0021_avatar_look.sql`, `test/avatarLook.test.ts`.
Changed: `lib/profile/{flow,adapter,coreAdapter,look}.ts`, `lib/core/memberLook.ts`, `components/profile/{ProfileFlow,ui}.tsx`, `components/moonchat/FlatFigure.tsx`, `app/lab/profile/page.tsx`, `e2e/profile-generation.spec.ts` (`?mode=photo`), core `db/schema.ts`, `profile/service.ts`, `chat/{look,ring,service}.ts`, `account/delete.ts`, `test/webProfile.contract.test.ts`, core-types `profile.ts`, `chat.ts`.
The login page needs no change: `LoginFlow` mounts the same `ProfileFlow` (default start); its `showPhoto` (core photo + figure flags) decides whether the paid button appears; a resumed photo job continues in photo mode.

## How to test
* Lib: `cd apps/web && pnpm exec vitest run lib/profile lib/core/memberLook.test.ts` (flow, mapping, token, adapters, look/looks maths). Core: `cd apps/core && pnpm exec vitest run test/avatarLook.test.ts test/webProfile.contract.test.ts test/profile.test.ts` (PGlite: 192 combinations stored and read back, own / public / ring / chat, refusals, DB CHECK, older core). core-types: `pnpm --filter @obolo/core-types test`.
* Screens (needs a running web app): `E2E_BASE=http://localhost:3873 SHOTS=/dir DSF=3 pnpm exec playwright test e2e/profile-default.spec.ts` (VP_W / VP_H = 360x780, 430x932, 820x1180; PW_VIDEO=1 for a video).
* By hand: `/lab/profile` (the flow; `?step=dpLook&birth=1995-05&animal=cat&colour=ruri&look=bold` jumps in, `?mode=photo` = the paid photo steps), `/lab/profile-default?view=grid|list|chat|all|colours|time` (how it is drawn everywhere, compose timing).

## Decisions the owner should confirm
**Superseded 2026-12-28: the human maker was scrapped and junior high now gets the animal flow like everyone (decision 1 below is closed).** Earlier note: round 5 decisions 1 (junior high human only), 2 (animal path 7 dots), 3 (marks max 3), 4 (ears follow the robe colour until picked); decision 5 changes to "a separate beard colour comes later". New: one head for everybody, no contour step.** Still open: 6.
1. ~~Junior high stays on masks only~~ CLOSED: junior high takes the animal (`TIER_RULES.junior_high.avatarKinds = face, animal, fullmask`; web `defaultAllowed` is always true).
2. The photo option is shown to adults only (under 18: not shown, as in the earlier rounds), labelled 「しゃしんで つくる (有料)」; the price / balance line is the existing one on its first step.
3. Old animal ids are mapped when drawn (table above; fox -> wolf, red-panda -> cat, penguin / owl / otter -> hamster ...) and never rewritten.
4. Animals in the chat / lists / profile now, plaza 3D later (see Pictures).
5. A member who already made a paid photo avatar is not offered the free flow again (the core's 409 `avatar_already_made` rule is unchanged); switching back is a separate decision.
6. The base art is cut out (transparent) for display; the cream-card originals stay in `design/`.

---

# Same flow for every age (owner decision 2026-12-28)

Everyone is an animal with free customisation (animal x colour x look; later kazari / hair accessories). So the profile creation screen does **not depend on the age tier**: elementary, junior high, high school and adults all see `name > birth > animal > colour > confirm > welcome` (5 moon dots). **LEGACY 2D flow** (owner 2026-12-28 later: no 2D entry; the real creation is the temple start's fitting room, animal + colour + look, TEMPLE-START.md section 17; this 2D flow is not deleted only because the temple start is not the real entry yet, see "Legacy" below). The look is NOT asked in THIS flow; it is ふつう (`DEFAULT_LOOK = 'normal'`) and is changed later in the fitting-room revisit (tab かお, TEMPLE-START.md) or the profile edit; `avatarLook` stays in the data model and the PUT body (sent as `normal`). The birth step stays (the tier is still needed for chat limits, planets (elementary = Moon only), purchases and the legal gates) but it never changes the creation UI.
* Web: `defaultAllowed` is always true; the junior-high fallback to the older mask flow (and its reducer branches, the `fullmask_only` refusal of the mock adapter) is gone. `mask` / `fullmask` / `face` stay readable for existing members (they still load and draw) but creation only offers animals; the paid photo path stays hidden (`PAID_PHOTO_ENTRY_VISIBLE = false`; adults only when opened).
* Core: `TIER_RULES.*.avatarKinds` now has `animal` for all four tiers (junior high was the only one without it). No migration: no DB CHECK enumerates tier / kind combinations (0021's CHECKs are about the kind / look values only), so 0021 is unchanged.
* Tests: core-types / core PGlite (all four tiers create an animal avatar with a look), web `defaultFlow.test.ts` (identical steps for the four tiers), Playwright `profile-default.spec.ts` "same flow for <tier>" x 4.
* Legal / age-gate items to confirm with the owner: the face-photo gates are unaffected (no photo is involved in the animal flow; guardian check mark and consent rules are unchanged); the age-tier table as a whole still has a pending legal confirmation (LEGAL-TODO-JA.md); junior high members can now choose an animal where they could previously choose only masks, which loosens nothing legally (no face, no personal image).

# Human maker: SCRAPPED (2026-12-28)

The human avatar (parts-based 2D maker, avatar kind `human`, `humanSpec`, migration 0022, the `hp:` token, the 3D human) was **scrapped by the owner** before any release; none of it ever shipped. It was removed from the product (code, assets, migration 0022 which was never deployed, tier table entries, chat / ring / purge fields). Design notes and research stay in `PROFILE-HUMAN-PARTS.md`, `PROFILE-HUMAN-3D.md`, `PROFILE-HUMAN-EXPERIMENT.md` and `design/concepts/moon/human-parts/`; the code stays in git history (commits `a46d4335d` data model, `9156baadd` compositor, `ce5b7eb0c` / `a05502794` UI, `50765292e` round 5, 3D rounds up to `783d75899`; remove-commit: see git log). The animal flow is exactly the Phase D flow above (no type step, 6 dots).

## Legacy: the 2D creation flow (owner 2026-12-28) - DELETED 2026-12-29
The delete list of this section was carried out with the real entry (TEMPLE-START.md section 21.5). What is below is the history.

Creation is now the temple start (TEMPLE-START.md section 17): in the fitting room the member chooses **animal, colour and look (ふんわり / ふつう / きりっと)**; there is no 2D entry and no 「2Dで すすむ」 (a device without 3D gets one kind notice, `components/common/Unsupported3d.tsx`). `ProfileFlow.tsx`, `DefaultProfileSteps.tsx` and the LoginFlow usage are **legacy**: still in the tree only because login -> temple start is not wired. Delete list for the follow-up task once it is: `components/profile/ProfileFlow.tsx`, `DefaultProfileSteps.tsx` (and `DpLookStep`), `lib/profile` pieces only they use (`stepsFor`, `defaultFlow.test.ts`), `e2e/profile-default.spec.ts`, the `/lab/profile` and `/lab/profile-default` pages, the LoginFlow profile step wiring. Keep `defaultFigure`, `looksOverlay`, `defaultProfile`, `memberColor`, `checkName` and the core `avatarLook` PUT (the temple flow uses them).

