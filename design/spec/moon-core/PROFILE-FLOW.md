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
