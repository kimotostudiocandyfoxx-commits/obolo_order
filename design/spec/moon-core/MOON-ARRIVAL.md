# MOON-ARRIVAL: the rocket from the Earth Temple lands on the Moon (owner 2026-12-29)

Owner request: after the rocket launches from the Earth Temple (TEMPLE.md Stage T9) the FIRST destination is the Moon (planet chooser -> Moon). The Moon needs the same kind of motion the other way round: the rocket lands on the plaza's landing spot, the back door opens, the player's animal walks out, the door closes, then the plaza's controls are given to the player.

## 1. What is built (cost 0 JPY, no new art, no paid generation)

| piece | where |
|---|---|
| pure timeline + state machine + hand-off flag (tested) | `apps/web/lib/moon3d/arrival.ts`, `arrival.test.ts` (19 tests) |
| the play (descent, touchdown, then the existing entrance machine's openingOut -> goOut -> closingOut), camera | `apps/web/components/moon3d/rocketPlay.ts` (`arrive()`, `camera()`), `lib/moon3d/rocket.ts` (`enterCam` got an optional wide view, `ARRIVAL_DOOR_VIEW`) |
| the animal that walks out = the plaza hero (the ONE avatar loader, skeleton walk clips) | `apps/web/components/moon3d/animalHero.ts` (`lib/avatar/load.ts loadAvatarModel`, `lib/temple/walkRig.ts WalkDriver`: imported, not edited); `arrivalFigure.ts` deleted |
| world glue (option `arrival`, the animal placed on the hero's pose, `world.arrival()` read-out, QA manual time `__moonManual` / `world.step(dt)`) | `apps/web/components/moon3d/moonWorld.ts`, `Moon3DLab.tsx`, `Moon3DPlaza.tsx` (the veil waits for the rocket model, 6 s at most) |
| temple -> Moon hand-off | `apps/web/components/temple/TempleHall.tsx` `goPlanet` (two lines: `arrivalArm(sessionStorage, 'earth')` when the picked planet is the Moon) |
| QA page | `/lab/moonarrive?animal=&colour=&look=&robe=` (default dog / sakura; `arrival=0` = off) |
| e2e | `apps/web/e2e/moonarrive.spec.ts` (7 tests, manual time) and the recorder `apps/web/scripts/e2e/moonarrive-video.mjs` |

## 2. The hand-off (Earth Temple -> Moon)

1. Temple launch (T9) -> the brush cover -> the existing `PlanetPicker` -> the player picks the Moon.
2. `TempleHall.goPlanet('moon')` leaves `sessionStorage['moon.arrival'] = {from:'earth', at}` and the existing planet warp plays (0.65 s), then `/moon` (-> `/enter`, the Moon plaza).
3. `Moon3DLab` reads the flag ONCE (`arrivalTakeOnce`, removed at read, stale after 60 s ignored). The animal is the member's own avatar (`memberLookOf(...).spec`: animal x colour x look x robe) or, in the lab, `?animal= ?colour= ?look= ?robe=`. No spec (no core profile): the plaza's own hero walks out of the door instead (still the whole sequence).
4. The plaza's page veil (`Moon3DPlaza`) stays up until the rocket model is in, then fades; the descent is already running under it (it has a 1.0 s hang).
`?arrival=1` forces it, `?arrival=0` forbids it, `?rocket=0` has no rocket and so no arrival (the Moon opens as always).

## 3. State machine (`lib/moon3d/arrival.ts`)

```
descend (0 .. 5.2 s)  --touch--> land (1.0 s) --out--> out (entrance machine) --give--> give (0.45 s) --done--> done
```
| phase | time (s) | what |
|---|---|---|
| descend: hang | 0 - 1.0 | the rocket hangs high above its pad (flame low), camera looks up, pulled back |
| descend: fall | 1.0 - 5.2 | tail first along the launch's own path (`launchPath`), `u = U0 * (1-s)^2.3`: fast, then slowing all the way (soft landing), flame burns, a little stretch while it falls, braced at the end |
| touch | 5.2 | flame out, squash + a quick settle (1.0 s), three cloud puffs at the base (5.2 / 5.34 / 5.54), nothing glows (no bloom, no light) |
| out | 6.2 -> about 8.3 | `enterStep` stages `openingOut` (door 0.75 s) -> `goOut` (the animal walks from the hull through the doorway to the stand spot, the Moon's own door-lift and shrink profile) -> `closingOut` (door 0.6 s); ends when the machine is idle. Never longer than 25 s (then it hands over anyway) |
| give | 0.45 | a cloud puff at the stand spot and the plaza's hero takes the animal's place; the controls are free (`busy()` false) |
Reduced motion: no descent (the rocket is on its pad), the door and the walk are the same.
All input is ignored while it plays (`rocket.busy()`), the arrival cannot be cancelled by a tap; a hidden tab simply pauses it (dt clamp).

## 4. Camera
- descent: the plaza camera, pulled back (0.32 of the view distance, easing to 0 at touchdown) and turned up to follow the rocket (92 % to the rocket until 60 % of the fall, then released), a touch of sky; the picture is slid sideways so the rocket is centred (the portrait plaza camera is panned toward the summon pad and would put it on the edge); eased out 1.2 s after the hand-off.
- door: the Moon's own entrance arc (`arcCamera`, kept outside every collider) to a wide door view (`ARRIVAL_DOOR_VIEW`: 1.1 farther, lower than the tap-in view) so the door AND the animal's feet are in the picture; after the hand-off the arc runs back to the plaza camera in 1.5 s.

## 5. Budgets (390x844, software GL, `world.stats()` peak over the whole arrival with the animal showing)
24 draws / 39k triangles (limits 45 / 80k). The animal is ONE skinned draw (~12k triangles) only while it shows; nothing is drawn while it is hidden. No new textures (the avatar's own), no new files in `public`.

## 6. The hand-off has no swap any more (Moon hero lane, done)
The plaza's controlled hero is now the unified animal itself (`loadAvatarModel`, CONSISTENCY-PLAN §9.1): the animal that walks out of the door is the hero, so `arrivalFigure.ts` and the cloud puff that covered the swap are deleted and `give` only returns the controls. The hero is hidden during the descent / landing (the entrance machine's own hide), walks out under the door's lift / shrink profile, and its rig is driven by `WalkDriver` from the ground it covers (figure height 1.15 scene units = `world.heroHeight()` 1.2 within the model's proportions). With no spec / a failed load the kit body walks out as before. `world.arrival().fig` is now the hero read-out (`shown`, `kind`, `clip`, `tris`, pose); `ok` = the hero is the animal.

## 7. QA
`/lab/moonarrive?animal=wolf&colour=mint&look=soft` in manual time:
```
window.__moonManual = true  (before load)   world.step(1/24)   world.arrival()   world.stats()   world.heroHeight()
```
Check rounds (frames in the evidence folder): popping (the animal is not drawn until the door starts; hero hidden until the puff), door clipping (the animal is hidden by the hull's back wall until it is through; the open leaf is clear of the body), facing (the animal faces its walking direction, toward the camera at the door; the hero after the swap has the same yaw), timing (above), camera (centred rocket, door view with the feet in the picture, return to the plaza).
Evidence: `design/concepts/moon/arrival/`: iPhone 390x844 dsf 3 FIRST (`p390-arrival.webm` the whole arrival, `p390-walkout.webm` door -> walk-out -> hand-off -> camera back, 20 fps fixed step), then 360x780 / 430x932 (dsf 2) and iPad 820x1180 (dsf 1) `*-arrival.webm` / `*-walkout.webm`, and contact sheets (`contact-p390-arrival.jpg`, `contact-p390-walkout.jpg`, `contact-extras-360-430-ipad.jpg`). Fixed step = the world is in manual time, so the videos play at the designed speed whatever the software-GL speed (the real frame rate is NOT measured here).

## 8. A bug found on the way (existing code, fixed)
`lib/moon3d/rocket.ts enterStep`: the stages `opening` and `openingOut` only commanded the door open when `t < 0.05`, i.e. in the machine's first step. At a frame step of 0.05 s or longer (a phone running below 20 fps) that moment was skipped and the door NEVER opened: the Moon's tap-in / tap-out would hang until its 40 s timeout, and the arrival until its 25 s guard. Now the command is given whenever the door is not yet open (`doorK < 0.95`; `door.open()` is idempotent). `arrival.test.ts` runs the machine at 5 frame steps (1/60 .. 0.1 s).

## 9. Where the first-time start flow (TempleStart) ends
DONE 2026-12-29 (TEMPLE-START.md section 21.3): the real host `components/temple/StartEntry.tsx` passes `onLaunched`: `markLaunched` (the member's story is finished), `arrivalArm(window.sessionStorage, 'earth')`, then `location.assign('/moon')` once the cutover is on (`NEW_WORLD`; `/moon` redirects to the plaza), `/enter` before it (only the plaza plays the arrival). The Moon plays the arrival. The planet chooser path (`TempleHall`, `/temple`) is separate and wired as before.

## 10. The Moon -> planets by ROCKET, and the JUPITER LANDING (owner 2026-12-29, cost 0 JPY)
Owner: 「月から惑星もロケットに乗っていく形にしたい。今は木星と地球に行ける。木星に着陸する動画も必要。マイツリーの前にロケットが着陸し、乗り終わったら、木星の島の出入りと同じ筆のエフェクトでロケットが地面に吸い込まれて消える。」

### 10.1 Built
| piece | where |
|---|---|
| destinations (data-driven: the released planets of `planets.ts` + the Earth Temple; not-ready planets are hidden; tested) | `apps/web/lib/moon3d/destinations.ts`, `destinations.test.ts` |
| boarding for a destination: a tap on the rocket (or a sky planet -> 「のる」) walks the hero round to the back door, the door opens, the hero goes in, the door shuts; with no destination chosen the host is asked (`onInside`), with one the launch flies there after 0.7 s | `components/moon3d/rocketPlay.ts` (`board(dest)`, `onInside`, `cancelBoard`), `moonWorld.ts` (`rocket.board`, the Earth has a fixed sky direction and no painted disc) |
| the card (flat cream, minimal text, no glow, no emoji, no ranking): a row of destination icons, the centred one biggest, 「のる」 and a back button (「おりる」 when the hero is already inside: the door opens and the hero walks out) | `components/moon3d/PlanetJump.tsx` (prop `rocket`), `Moon3DLab.tsx` |
| the seam: `onLaunchComplete` -> brush cover stays up -> route of the destination (+ the Jupiter landing flag with the member's avatar spec) | `Moon3DLab.tsx`; the Earth page lifts the cover with `BrushArrival planet="earth"` (`app/temple/page.tsx`, one line) |
| Jupiter landing (the Moon's own arrival glued to the meadow: `createRocketPlay` with a context without bend / planet disc / cover) | `components/meadow/rocketLanding.ts`, hooks in `MeadowCanvas.tsx` |
| the rocket's exit (sinks into the ground + the plaza's vanish strokes) | `lib/moon3d/landing.ts` (pure, tested), `plazaFx.playVanish` |
| flag + lab | `sessionStorage['jupiter.arrival']` (`arrivalArm(..., ARRIVE_JUPITER_KEY, spec)`), `?rocketarrive=1` (lab, default dog/sakura or `?animal= ?colour= ?look= ?robe=`), `?rocketarrive=0` never |
| e2e + recorder | `apps/web/e2e/jupland.spec.ts` (3 tests), `apps/web/scripts/e2e/moonjourney-video.mjs` |
`?rocketjump=0` = the old 「いく」 jump (no rocket), kept for QA. The old `?rocketlaunch=1` auto launch to Jupiter is unchanged.

### 10.2 Jupiter landing (timeline, same machine as the Moon: `lib/moon3d/arrival.ts`)
descend 0 - 5.2 s (hang 1.0 s, fall 4.2 s, soft) -> touch 5.2 (squash, base puffs) -> out 6.2 - about 8.5 (door 0.75 s, the animal walks out, door 0.6 s) -> give: the rider (Jupiter hero) appears with the plaza's APPEAR strokes at the stand spot -> the rocket sinks (1.5 s: `vanishPose`, 1.05 rocket heights down, 35 % shrink; the ground hides it) while four `playVanish` stroke bursts peel it from the base up (0 / 0.18 / 0.36 / 0.54 s, Jupiter palette, one small cloud puff) -> hidden (`rocketVisible` false) and the plaza's controls are free (the plaza input is locked from the start until then).
- Site: `LANDING_AT = (-6.5, 14)`, height 7.2 (My Tree stands at 0,0 and is 9 tall; the hero starts at z 28; the path runs along x 0), door toward the camera and a little right (`LANDING_YAW`), so the stand spot (-5.7, 16.6) is in the open front yard.
- Camera: the meadow's own arrival swoop (high over the island looking down, then behind the hero, 0.3 - 3.4 s) is on while a landing plays; the follow camera then looks at the stand spot where the rocket's door faces.
- The animal: `createAnimalFig` (the Moon hero lane's unified animal), drawn 2.7 units tall (the rider hero is 2.9), skeleton walk clips driven by `WalkDriver`. It is hidden until the door has started to open (depth-hidden by the hull's back wall until it is through, the Moon's door-lift and shrink profile).
- Budget: one skinned animal draw (~12k triangles) + the rocket's 5 draws + the brush fx's one instanced draw while they show; the meadow's own budget is unchanged without the flag (nothing is built).

### 10.3 Not built / next (data stays data-driven)
- **/jupiter in production is the common planet HOME (`NewPlanetScreen` -> `LivePlanetHome`), not the 3D meadow.** The landing lives in the meadow (`/lab/planet/jupiter`, `/lab/trip-jupiter`). The Moon's seam navigates to the destination's `route` from `planets.ts` ('/jupiter'); until the meadow is the real Jupiter, the Jupiter page keeps its usual look and the flag simply expires (60 s). To see the whole journey now: Moon -> 「のる」 with `?jump=1`-style navigation is not needed, open `/lab/planet/jupiter?rocketarrive=1`. To switch: point the Jupiter entry at the meadow (or change `route`) and nothing else.
- Earth: the card draws a plain disc (no painted Earth icon exists); the rocket arrives at `/temple` under the brush cover (`BrushArrival planet="earth"`), the hall's own arrival sequence (the temple agent's lane: rocket lands, door, the animal steps out) is not wired to the flag yet: the hand-over is `sessionStorage['moon.arrival']`'s mirror, ready when the temple reads it.
- **Return trips** (Jupiter -> Moon / Earth by rocket): not built. The rocket that sank is gone; a return needs a rocket that appears (the same strokes, `playAppear`) at the stand spot, the boarding reused, and a destination card there. The card and `destinations()` are already planet-agnostic (`PlanetJump` `rocket` prop): add the departure planet and filter it out.
- Other planets: when `released` becomes true in `planets.ts` they appear in the card by themselves; each needs its own landing (the Jupiter landing's site constants and the scene hook).
- Evidence: `design/concepts/moon/jupiter-landing/` (iPhone 390x844 dsf 3 first: `p390-journey.mp4` Moon boarding -> card -> flight -> Jupiter landing -> door -> walk out -> the rocket sinks with the strokes; parts `p390-moon.mp4`, `p390-jupiter.mp4`; stills 360 / 430, iPad).
