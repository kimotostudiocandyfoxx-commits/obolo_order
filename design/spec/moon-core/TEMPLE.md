# The Temple on Earth (地球の神殿): the hall, stage T1

The secret society's HQ, the operator place: invite friends, mana, rules. Route **`/temple`** (member-only, the front door's rules: core flag on, signed in, profile complete; otherwise a calm note or the login page with `next=/temple`). Built like the Moon plaza and walked the same way. Only the INSIDE hall exists; the exterior / meadow / gate come later (structure below).

## What is built
- Hall (procedural, no downloaded assets): pale matte tile floor with the Moon's globe bend (gentler: `HALL_BEND_K` 0.16 of the Moon's), a lavender/cream medallion inlay, 6+6 rounded columns with gold bands, ivy, pink lanterns, lavender swaying banners (vertex animation), glass roof + faceted glass dome with gold ribs, daylight shafts (plain translucent cones, no glow), the pale-gold halo-ring emblem on the far wall in front of a painted arched window, stepped round dais with the pastel lathe ROCKET, flower planters, faked soft floor reflections (alpha streaks), painted sky behind the glass.
- Arrival swoop: the camera starts low and wide (dome, ring, rocket in view) and settles to the walking view in 4.6 s (a touch finishes it fast; reduced motion = none).
- MONBAN: short round hooded gatekeeper built from primitives (the concept art has no clean cut-out). Idle breath/bob, looks at the hero when near, else at the entrance. Tap = 3 soft lines (`lib/temple/monban.ts`, WORDING IS A PLACEHOLDER for the owner). Greets once per browser session after the swoop.
- Stations (low desks + icon + breathing pale-gold ring marker): **ともだちを よぶ** (heart; the existing `components/enter/InviteSheet.tsx`, shown only when the core has member links on, else a calm note), **マナ** (crystal; the existing stage 6A-2 `components/profile/ManaHistory.tsx`), **しつもん・きまり** (book; links: /terms-core /privacy-core /notice-core /account; no separate report/contact page exists yet). Tap the station or its label: the hero walks up (stuck-safe), the sheet opens on arrival.
- 「つきへ もどる」 (top left, always) -> `/enter`; the plaza menu has 「ほんぶへ」 (`lib/core/entry.ts` NAV_ITEMS, one entry).
- Rocket hook: a tap calls `window.__templeRocketHook?.()` and shows one soft line (placeholder wording). The launch wiring (components/moon3d/rocketPlay.ts / rocketLaunch.ts) plugs in there; nothing is rewired.
- No WebGL (or the scene fails to start): a still of `public/temple/hall.webp` with the same three buttons and the exit.

## Controls = the Moon plaza's
Same hold-to-steer state machine (`lib/moon3d/steerInput.ts`), thresholds (`feel.ts TAP`), two-speed walk/run (`steer.ts`), follow camera easing and the Moon body hero with the member's own head/robe (`heroRender.ts`, `loadCoreHeads`, `memberLookOf` rules as `Moon3DLab`). Not shared: the Moon's friends/sofa/dome/pad/chat. Walking step: `lib/temple/hall.ts stepWalk` (the same dynamics against the hall's own bounds/solids, pure and tested). Walkable area is the nave (|x| <= 2.75) short of the entrance; the walls and colonnade are the visual shell (`Area.hall`).

## Code map / adding the exterior later
- `lib/temple/hall.ts` (Area type: `bounds`, `hall`, `solids`, `stations`, `monban`, `rocket`; `stepWalk`, `settle`, `planStationTap`, `steerTo`), `lib/temple/areas.ts` (registry; `?area=<id>`), tests `hall.test.ts`, `monban.test.ts`.
- `components/temple/`: `templeWorld.ts` (renderer, input, camera, picking, frame), `hallBuild.ts` (geometry, `paint()` bakes soft three-step shading into vertex colours), `monban.ts`, `templeArt.ts` (canvas textures), `TempleHall.tsx` (React: sheets, labels, bubble, fallback), `TempleScene.tsx` (gate), `TempleSheets.tsx`, `TempleUi.tsx`.
- To add the exterior: write `EXTERIOR: Area` + a `buildExterior()` next to `buildHall()` (meadow ground via `components/moon3d/ground.ts` style, the building shell, the gate), register it in `areas.ts`, give both Areas a `door` to the other, and let `createTempleWorld` build by `area.id`. The hall's south wall/entrance (z 14) is where the door goes; the camera already tolerates standing outside it (walls are single sided).

## Budgets and measured numbers (swiftshader software GL, iPhone portrait 390x844; real GPU not measured here)
Target: < 150 draws, < 300k triangles, textures <= 1024 webp, no shadow maps, 60 fps on iPhone. Measured (`renderer.info`): **24 draw calls, ~53k triangles** (hall 42.5k), 22 geometries, 12 textures (canvas-painted at load: floor 512, wall 400x1024, back wall 1024, medallion 512, sky 512x256, banner/eye/tabard small), script time per frame ~0.9 ms. Software GL itself ran 18 fps (not meaningful for a phone). dpr 1 like the Moon (`?dpr=` overrides).

## Asset list
Shipped: `public/temple/hall.webp` (fallback still, 197 KB, 1024x1536). Everything else is procedural/painted at load. Hero assets are the Moon's.
## Placeholders / next
MONBAN wording; rocket line; night-theme sheets (match the front door; a pastel sheet theme is a later choice); rocket launch wiring; exterior/meadow/gate; textured upgrade (painted textures from hall.webp, or Tripo for the rocket / MONBAN / columns: dispatch-only lab workflow, dry-run estimate first, cap ¥200 for this task, none spent); a 4th station for becoming friends with an existing member (`/friends/new` exists).
## Dev hooks (stills only)
`window.__temple.world`: `teleport(x,z)`, `setIntro(k)`, `skipIntro()`, `debugCam(pos, look)`, `stats()`. Query: `?cam=pitch,dist,fov`, `?bend=k`, `?greet=0`, `?nowebgl=1`, `?reduced=1`. E2E: `scripts/e2e/temple.mjs`.
