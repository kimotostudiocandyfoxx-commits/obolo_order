# Profile creation screen (lab `/lab/profile`)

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
| junior high 13-15 | full-face masks only; WITH the guardian box: face or mask | on the eyes only | required (face) |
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
`name > birth > animal > colour > look > confirm > welcome` (6 moon dots).
* **animal** 「どうぶつを えらぼう」: the picture of the chosen animal (its own colour, look ふつう) + 8 round cards (4 x 2, face crop of the ready thumb). Dog, cat, rabbit, sheep, wolf, deer, hamster, koala. **Not selectable: fox** (story / keeper character). Under the grid, a separate small plate 「しゃしんで つくる (有料)」 (adults only, only when the core's photo path is open): it leaves the free flow for the older photo steps (consent card with the price line 「アバターづくり さいだい N マナ」, camera, ears, colour, confirm). Back from its first step returns to the animals.
* **colour** 「いろを えらぼう」: 8 plain colour discs (the member colours: sakura #F5889E, coral #F5AC6A, tamago #FBD76A, wakaba #BBCD82, mint #5CC9C6, sky #A9D9F2, fuji #D1B5F7, ruri #6591F2), 4 x 2, one caption with the colour's name, the preview recolours live. The first time an animal is picked the colour starts as that animal's OWN colour (1:1 default: dog wakaba, cat fuji, rabbit sakura, sheep coral, wolf ruri, deer mint, hamster tamago, koala sky); any colour for any animal; a colour the member chose stays when they go back and pick another animal.
* **look** 「かおを えらぼう」: ふんわり (soft) / ふつう (normal, default) / きりっと (bold); each option shows its own face once composed, the preview shows the chosen one; the other two are composed in the background so switching is instant.
* confirm 「これで いい？」 (picture, name, colour disc, a one-line 「ねこ ・ るり ・ きりっと」) > 「これで はじめる」 > 「ようこそ、<name>」.
No text beyond titles, labels and buttons; no emoji, no glow, no ranking, no "AI".
Who gets it: every tier whose core tier rule has an animal avatar (elementary, high school, adult). **Junior high keeps the older flow** (the tier table gives them masks only: `TIER_RULES.junior_high.avatarKinds = face, fullmask`); changing the tier table is the owner's call (see "decisions to confirm").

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
**Confirmed by the owner (round 5): decisions 1 (junior high human only), 2 (animal path 7 dots), 3 (marks max 3), 4 (ears follow the robe colour until picked); decision 5 changes to "a separate beard colour comes later". New: one head for everybody, no contour step.** Still open: 6.
1. Junior high stays on masks only (tier table untouched); allowing animals for them = one line in `TIER_RULES` + the web `defaultAllowed`.
2. The photo option is shown to adults only (under 18: not shown, as in the earlier rounds), labelled 「しゃしんで つくる (有料)」; the price / balance line is the existing one on its first step.
3. Old animal ids are mapped when drawn (table above; fox -> wolf, red-panda -> cat, penguin / owl / otter -> hamster ...) and never rewritten.
4. Animals in the chat / lists / profile now, plaza 3D later (see Pictures).
5. A member who already made a paid photo avatar is not offered the free flow again (the core's 409 `avatar_already_made` rule is unchanged); switching back is a separate decision.
6. The base art is cut out (transparent) for display; the cream-card originals stay in `design/`.

---

# Human maker (built 2026-12-27; owner-approved; design: PROFILE-HUMAN-PARTS.md)

A second avatar kind next to the animal: a PERSON built from parts (skin, face shape, hair, hair colour, facial hair, head covering, skin marks) who ALWAYS wears one of the 8 animal ears (ears: natural fur outside, the member colour inside) and the member-colour robe. Free for every tier, no photo, no per-user paid generation, nothing to fit (every part is drawn on one fixed base).

## Flow (iPhone portrait first; same layout as Phase D: big live preview on top, the choices under it, one button)
`name > birth > type > [animal: animal > colour > look] | [human: skin > hair > hair colour > beard > covering > marks > ears > robe colour > look] > confirm > welcome`.
* **type** 「どちらに する？」: two big cards 「どうぶつ」 / 「にんげん」 (both free). The animal path after it is exactly Phase D. Junior high has no type step (the tier table gives them no animal): they go straight to the human steps. A core without the maker (see Deploy) has no type step either: the animal flow as it was.
* **skin** 「はだの いろ」: 12 plain swatches (6 x 2), no names, light to dark. The only place with 「おまかせ」 (one small button): the first taps walk through 8 hand-made people (`HUMAN_PRESETS`), then random ones; the ears, the robe colour and the look stay the member's.
* **no contour step (round 5, owner decision)**: every human has the ONE mochi head, matched to the 3D human (`puffy-mochi`, PROFILE-HUMAN-PARTS.md ROUND 5). **hair** 「かみがた」: none + 20, a scrollable 4-column grid of face pictures. **hair colour** 「かみの いろ」: 14 swatches (skipped for a bald head). **beard** 「ひげ」: none + 8 (colour = the hair's). **covering** 「かぶりもの」: none + 8; once one is chosen a row of 13 colours (the robe's colour + 12 cloth colours). **marks** 「はだの もよう」: none + 5, several at once (up to 3). **ears** 「どうぶつの みみ」: 8, always one selected. **robe colour** 「いろを えらぼう」: the 8 member colours. **look**: ふんわり / ふつう / きりっと (the same 3 looks as the animals, drawn on the person's own cheeks / brows).
* Every option cell is a small picture of THE PERSON BEING MADE (the face window of the same compose with that one option changed), so each cell shows the member's own skin, ears and robe; the preview keeps the last picture while the next one is composed.
* Ears default: from the member colour (sakura rabbit, coral sheep, tamago hamster, wakaba dog, mint deer, sky koala, fuji cat, ruri wolf = the inverse of the animals' own-colour default). The robe step comes after the ears step, so until the member picks ears themselves they follow the robe colour; once picked they stay (`earsPicked`).
* Progress: the same moon dots, smaller (13 dots, 12 for a bald head) on the human path; the animal path has 7. Back keeps every choice (the animal pick and the human pick live side by side in the draft).
* Hidden for good: the paid 「しゃしんで つくる (有料)」 plate (`PAID_PHOTO_ENTRY_VISIBLE = false` in `lib/profile/flags.ts`; `?photoentry=1` on `/lab/profile` shows it). Code, flags, legal gates, the 409 `avatar_already_made` rule and the photo resume stay; a member who already has a photo avatar keeps it. Photo-suggest is NOT built.

## Data model
| value | field | where | new? |
|---|---|---|---|
| kind | `avatar: { kind: 'human', id: null }` | users.avatar_kind (CHECK widened) | yes |
| parts | `humanSpec` = `{ v:1, skin:0..11, contour?:'mochi'\|'round'\|'wide'\|'slim' (optional, default 'mochi'; the web always sends 'mochi' and draws every id as the mochi head), hair:{id,c:0..13}\|null, facial:{id,c:0..13\|'same'}\|null, cover:{id,c:0..11\|'robe'}\|null, marks:[<=3 distinct, catalog order], ears:<one of the 8> }`, strict, versioned | **users.avatar_human jsonb** | **yes** |
| robe colour | `memberColor` | users.member_color | no |
| look | `avatarLook` (now allowed for animal AND human) | users.avatar_look (CHECK widened) | no |
| ears | inside the spec; the answer also carries `earsId` (= spec.ears) so an older client can at least name the animal | users.ears_id (CHECK widened to human) | no |
core-types: `AVATAR_KINDS += 'human'`, `HumanSpec` (zod strict, `v: 1`), `HUMAN_*_IDS` (20 hair, 8 beards, 8 coverings, 5 marks, 8 ears, contours `round` `wide` `slim` (retired, still valid) + `mochi` (the one head, `HUMAN_CONTOUR_DEFAULT`)), `HUMAN_LIMITS`, `canonicalHumanSpec` (marks in catalog order, contour filled in), `ProfilePutBody.humanSpec`, `ProfileDto / PublicProfileDto / LookFields.humanSpec` (optional, omitted for every other kind, so every older response is byte for byte unchanged), `ProfileOptionsDto.humanParts` (the lists + limits), `TIER_RULES[*].avatarKinds += 'human'` for ALL four tiers. The ids are append-only (never rename / remove); the web ids equal the core ids (pin test `apps/core/test/avatarHuman.test.ts`).
Core validation (`profile/service.ts`): the kind needs the spec and the spec needs the kind (`BAD_REQUEST humanSpec required / not_allowed`); a separate `earsId`, glasses or consent with a human is refused; the zod schema refuses unknown ids and fields, colours out of range, a wrong `v`, repeated or more than 3 marks; marks are stored in catalog order; a repeat PUT is not a write (key-order independent compare). A look is allowed with `human` and `animal` only. Account purge and the figure delete clear `avatar_human`.
Drawing rules the compositor owns (catalog `compat`): a covering hides the hair sprite unless it is a skullcap or a headband (the stored hair choice stays, taking the covering off restores it); beard below hair below covering; marks only on skin pixels; the ear placement follows hair / covering (ear-fit table).

## Pictures: how a human is drawn
* Assets `apps/web/public/profile-human/` (derived by `scripts/profile/hparts-web-assets.mjs` from `design/concepts/moon/human-parts`, which stays untouched; ~1.7 MB in the repo after round 5; was 4 MB with three contours): ONE head `mochi/`: `base.webp` + `base.region.png` + `glasses.webp` (+ lazy tooling patterns `glasses-A..E.webp`) + `parts/*.webp` (41 parts), shared `ears/*` (8 animals), `catalog.json` (24 KB, the derived catalog). Everything is lazy: the FIRST human picture downloads about 0.35-0.45 MB (the head's base 155 KB + region 45 KB + glasses 17 KB + the chosen parts + the 4 look sprites already shipped for the animals), a part is fetched when first used.
* `lib/profile/human/`: `spec.ts` (ids, `HumanSpec`, validation, `hp:` token, presets, random), `catalog.ts` (types), `compose.ts` (the compositor: pure typed arrays; OKLab recolour of robe / skin / hair / cloth / ear inside; marks; looks; ear fit; layers ears behind < base < ears mid < beard < hair < cover < ears front < glasses), `runtime.ts` (decode with createImageBitmap, webp blob), `worker.ts` (the compose off the main thread; no OffscreenCanvas = the page composes), `client.ts` (queue, previews replace a waiting preview and go first, memory + Cache API `profile-human-v1` keyed by token + size, `useHumanFigureUrl`, `useHumanCrop` for the option cells).
* The token `hp:1.<skin>.<contour>.<hair+c>.<facial+c>.<cover+c>.<marks>.<ears>.<robe colour>.<look>` travels through the existing `figureUrl` slots like `dp:`: `lookOf` / `memberLookOf` return it, `Figure` (profile, friend card) and `FlatFigure` (chat) draw it once composed (`lib/profile/figureToken.ts` serves both token kinds). Nothing recolours it twice. A human whose spec is missing or not valid (an older core, a newer version) is drawn as the stand-in chibi, never as nothing.
* The plaza's 3D scene still draws the member-colour stand-in for a human (same as for animals; the human 3D is a separate spike).
* Measured (node, this machine under load; browsers are slower): contour setup 0.3-0.6 s once; warm compose (a part / colour seen before) 5-10 ms of blits; a new hair colour ~50 ms; a new hair style ~120-200 ms (decode + clean-up + recolour of the sprite); a new skin ~60-80 ms; a new robe colour ~250 ms (the robe is recoloured once per colour and kept); cold first picture ~1.3 s. Option cells are small crops of the same compose.
* Parity with the node compositor (`scripts/profile/hparts-compose.mjs`, sharp), five specs on the mochi head (incl. glasses pattern C): round 5 measured mean abs 0.01-0.18 of 255, 0.00-0.19 % of pixels > 24 levels; earlier four specs over all contours: mean absolute difference 0.01-0.18 of 255, 0.00-0.19 % of pixels more than 24 levels off (ear rotation resampling, webp decoder).

## Migration / deploy implications  (**read before any release**)
* **Needs Deploy core (real)**: migration `apps/core/migrations/0022_avatar_human.sql` = one nullable jsonb column `avatar_human` + CHECKs: the kind CHECK, the id CHECK, the ears CHECK and the look CHECK of 0004 / 0008 / 0021 are dropped and recreated to know `human`, and a new `users_avatar_human_chk` (`avatar_kind = 'human'` exactly when the column is not null, and an object). Additive: every row that was valid stays valid, no backfill, no cast re-seed. Nothing else to deploy on the core side. (No GitHub / env / flag change.)
* **Web before core is safe**: the web asks `GET /v1/profile/options`; only when it lists `humanParts` does the login page offer 「にんげん」 (`showHuman`); without it there is no type step and the animal flow is exactly as before, and the core adapter refuses (locally) to send a human. Tested (`humanFlow.test.ts`, "an older core").
* **Core before web is safe**: `humanSpec`, `humanParts` and the `human` kind are optional / additive everywhere; an older web (before this change) ignores `humanSpec` and would see an avatar kind it does not know, so it draws the stand-in chibi (the answer also carries `earsId`); its own saves are unaffected.
* **Round 5 needs NOTHING beyond 0022**: the contour is not enumerated in any SQL CHECK (the spec is one jsonb validated by zod), so migration 0022 is unchanged. Core change = the zod `HumanSpec` (contour optional, `mochi` added, old ids kept): it ships with Deploy core (real) together with 0022; web = the new `profile-human/mochi` assets (ship with the web deploy; the old `round` / `wide` / `slim` asset folders are gone). A web older than this change would send `contour: 'round'|'wide'|'slim'` (still accepted).
* Existing members: nothing is rewritten; photo avatars keep working; animal avatars unchanged.

## Tiers and legal notes
* The human maker is allowed for ALL tiers (elementary, junior high, high school, adult): `TIER_RULES[*].avatarKinds` gets `'human'` (core-types) and the web has no tier gate for it (junior high: no type step, human only). It needs no photo, no consent record, no guardian check mark, and creates no personal data beyond a list of ids; the face-photo gates (`FACE_PHOTO_ENABLED`, `LEGAL_GATE_L1_L12_PASSED`, the L4 guardian-permission check mark, the photo consent text) are unchanged and not involved. Purchases rules (guardian consent under 18) are untouched. A human is a stylised cartoon person with sunglasses and animal ears (no likeness input), so the age restrictions that exist for photo faces do not apply by construction; the owner may still want the lawyer to confirm this reading before elementary members get it.
* Junior high loses nothing they had: they could only pick full-face masks (or a photo face with the guardian check mark, which is hidden now); a human replaces the mask flow for NEW junior-high accounts. Masks stay in the code (an older core keeps the older flow for junior high).

## Files
New: `lib/profile/human/{spec,catalog,compose,runtime,worker,client,testAssets}.ts`, `human/{spec.test,compose.parity.test}.ts`, `lib/profile/{figureToken.ts,humanFlow.test.ts}`, `components/profile/HumanSteps.tsx`, `public/profile-human/**`, `scripts/profile/hparts-web-assets.mjs`, `e2e/profile-human.spec.ts`, core `migrations/0022_avatar_human.sql`, `test/avatarHuman.test.ts`.
Changed: core-types `profile.ts`, `chat.ts` (+ test); core `db/schema.ts`, `profile/service.ts`, `chat/{look,ring,service}.ts`, `account/delete.ts`, tests that pin `avatarKinds`; web `lib/profile/{flow,adapter,coreAdapter,look,ears,flags}.ts`, `lib/core/memberLook.ts`, `components/profile/{ProfileFlow,DefaultProfileSteps,ui,Glasses}.tsx`, `components/moonchat/FlatFigure.tsx`, `components/login/LoginFlow.tsx`, `app/lab/profile/page.tsx`, `e2e/profile-default.spec.ts` (type step), `lib/profile/{defaultFlow,profile}.test.ts`. `lib/profile/ears.ts` now lists the 8 (dog cat rabbit sheep wolf deer hamster koala; bear and tiger stay valid legacy ids; hamster / koala got their SVG ears in `Glasses.tsx` for the photo path).

## How to test
* Lib: `cd apps/web && pnpm exec vitest run lib/profile` (flow, adapters, tokens, spec, parity; the parity and the all-combination test need sharp, found through next's own dependency, and skip without it). Core: `cd apps/core && pnpm exec vitest run test/avatarHuman.test.ts test/avatarLook.test.ts test/profile.test.ts test/webProfile.contract.test.ts` (PGlite). core-types: `pnpm --filter @obolo/core-types test`.
* Screens (needs a running web app): `E2E_BASE=http://localhost:3881 SHOTS=/dir DSF=3 pnpm exec playwright test e2e/profile-human.spec.ts` (VP_W / VP_H 360x780, 430x932, 820x1180; PW_VIDEO=1 for a video). By hand: `/lab/profile?step=hpHair&birth=1995-05&name=x` (any `hp*` step; `&skin=6&hair=bob&ears=deer&beard=full&cover=hijab&marks=moles,freckles&mc=ruri`), `?type=human`, `?human=0` (an older core), `?photoentry=1`.

## Evidence (iPhone portrait first)
Round 5 (one mochi head, no contour step): `design/concepts/moon/human-parts/web-flow/r5/` = `390x844-*.webp` (dsf 3, every step), `360x780-` / `430x932-` / `820x1180-` key steps, `human-flow-390.webm` (whole flow); e2e `profile-human.spec.ts` 6 passed at 390 (dsf 3) / 360 / 430 / 820, `profile-default.spec.ts` 5 passed; sheets `human-parts/sheets/r5-*.webp`. Older (round 3 flow, with the contour step):
`design/concepts/moon/human-parts/web-flow/`: `390x844-*.webp` = every step at 390 x 844 (dsf 3), `360x780-`, `430x932-`, `820x1180-` = the key steps, `human-flow-390.webm` = the whole flow (video, ~20 s). e2e: `e2e/profile-human.spec.ts` (6 tests, passed at 390 / 360 / 430 / 820) and `e2e/profile-default.spec.ts` (5 passed). The first human picture downloads ~0.4 MB; with the 21 hair pictures of the hair step ~0.96 MB in 36 files (budget was 3 MB).

## Decisions the owner should confirm
1. Junior high gets the human maker only (no mask, no photo, no type step). Alternatively keep the mask choice next to it.
2. The type step is a new first choice for everyone else, so the animal path has 7 dots instead of 6.
3. Marks: up to 3 at once (the catalog rule); say if all 5 should be allowed.
4. Ears follow the robe colour until the member picks ears (the robe step comes after the ears step).
5. Hair-colour for a beard is always "same as the hair" (no separate beard colour step); the covering has its own colour row.
6. Cultural review of the hijab, turban, locs, twists, box braids, cornrows, afro puffs and skullcap (PROFILE-HUMAN-PARTS.md "Needed from the owner") is still open and should happen before release.
