# Performance and LOD policy (the "user-feel" budget)

Owner question (2026-12-30): should far things be cheap pictures, or not drawn at all and rise from the floor when you get close, or a balance? Decide as the player, not the engineer.
Answer: **a balance, in this order of preference: (1) count caps, (2) cheap cards in the middle distance, (3) soft appear for what comes into range, (4) automatic quality tier.** Never a hard pop, never a missing important thing.

## 1. What the player must feel
* Steady 30+ fps on a mid phone (target 55+ on a good one). A dip is worse than a lower picture quality: when in doubt, draw less, never stutter.
* The thumb is answered at once: the hero, the joystick and taps never wait for a crowd (the hero is always full quality and is never counted in a cap).
* No visible pop: anything that appears or changes level of detail fades in (it rises out of the floor with the plaza's brush APPEAR effect), and is never switched exactly at a boundary (hysteresis).
* Nothing important is missing: the tapped friend, a friend with fresh work and the nearest friends are always shown first and at the best level.

## 2. The three tools and when to use each
| Tool | Use it for | Rule |
|---|---|---|
| **LOD tiers** | people / animals | near = live 3D rider, middle = baked card (`avatarThumb`-style billboard of the same animal on the same mount, 1 draw for all), far = nothing (see culling). The card and the live rider are always the same animal, colour, look and robe. |
| **Distance culling with soft appear** | anything beyond the card radius | not drawn; when it comes into range it rises out of the floor and scales in (about 0.35 s). Boundaries have hysteresis: enter inside radius R, leave only beyond R + 3. |
| **Count caps** | everything that can multiply | max live friends, max cards, max simultaneous voices / effects, per quality tier (table below). Over the cap, the least important is dropped first. |
Priority when something must go (most important first): the **tapped / previewed** friend, then a friend with **fresh work** (just appeared), then the **nearest**. The hero is outside the ranking.
Why not "everything far as a tree/billboard"? A far card still costs fill rate and clutter and tells the player nothing; beyond the card radius (18 units on the plazas, `PLAZA_FRIEND_R`) the friend is not needed on screen. Why not "only hard culling"? Without the middle tier a crowd would pop in and out around the hero.

## 3. Quality tiers (shared module `apps/web/lib/perf/qualityTier.ts`)
One pure module for every scene, so no scene invents its own numbers:
* `startTier(medianFrameMs)`: the first guess from the first ~60 frames (<= 19 ms high, <= 28 ms mid, else low; unknown = mid).
* `createTierController()`: downgrade one step after ~2 s under 45 fps, upgrade one step after ~6 s over 57 fps, never two steps at once, windows reset after a change (a downgrade is not undone for 6 s). The meadow's own inline watcher already uses these same thresholds; Saturn and the other scenes should call this module instead of copying them.
* `capsFor(tier)`: caps table.
| tier | live friends | cards | voices/effects | pixel ratio cap |
|---|---|---|---|---|
| high | 2 (3 once the friend animal has a cheap LOD) | 24 | 4 | 2 |
| mid | 1 | 16 | 3 | 1.5 |
| low | 0 (cards only) | 10 | 1 | 1 |
Texture memory: keep each scene under ~96 MB of GPU textures on mid phones (1024 px max for props, 2048 only for the hero / the ground); dispose a scene's textures when leaving it; never keep two scenes' texture sets resident.
GL telemetry (`reportGlOk` / the frame probe in `lib/perf/lightMode.ts`) stays the way a device that cannot run WebGL well is detected; the tier controller only chooses among tiers once GL works.

## 4. Per-scene budgets (draw calls / triangles; target first, hard limit second)
| Scene | Target | Limit | Notes |
|---|---|---|---|
| Plaza (Jupiter / Mercury) | 36 / 60k | 45 / 80k | hero full; live friends by tier; the rest cards |
| My Tree / Island interior and rooms | 40 / 70k | 55 / 100k | no crowd; furniture instanced |
| Explore sky / sea | 35 / 60k | 50 / 90k | islands far = silhouettes, near = full |
| Moon | 35 / 60k | 45 / 80k | animal + sofa + rocket |
| Saturn (race) | 45 / 80k | 60 / 110k | course tiles streamed, far = flat; voice balls capped by the effects cap |
| Saturn (My Saturn) | 40 / 70k | 55 / 100k | |
Recommendation per scene: keep the hero and the thing being touched at full quality, spend the budget on what is near the thumb, and let distance, count caps and the tier absorb everything else.

## 5. What is implemented (meadow, animal plaza path behind `?animalplaza=1`; the kit path and every default are unchanged)
* `lib/meadow/friendLod.ts` `pickLod`: live / card / culled with priority (pinned, fresh, nearest) and hysteresis (live in 9 / out 11.5, card in 18 / out 21 units); tested (`friendLod.test.ts`).
* `components/meadow/animalPlaza.ts` `createFriendRiders`: decisions every 0.3 s, riders rise out of the floor / sink back, the card steps aside when the rider is half in; caps follow the tier (`setCaps`).
* `MeadowCanvas.tsx`: the tier change (`applyTier`) sets the caps; the card pass skips culled / over-cap friends; the tapped friend is pinned.
* Numbers: see RIDER.md section 13.
