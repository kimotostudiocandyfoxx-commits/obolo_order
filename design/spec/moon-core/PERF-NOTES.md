# Moon plaza: load-time audit (2026-12-22)

Question from the owner: the sky planets once took 21 s to appear; can the 3D (the Moon plaza) appear much faster? The 21 s was a dev build under 4x CPU and software GL and is already ~0.3 s (baked textures). This note is about the whole experience: opening `/lab/moon3d` until the 3D is on screen and the hero can be moved.

Short answer: **polygons are not the problem** (the whole scene is ~44k triangles, 23 draws, the biggest model is 8k). The time goes to **bytes before the first frame** (the app-wide layout's JavaScript and the Google Fonts stylesheet are 2/3 of them) and, on a phone, to CPU work that is the same for every page of the app.

## How it was measured

- `next build` + `next start` (Next 16.3.8, Turbopack, production), headless Chromium, iPhone 390x844 @3x, touch, cold cache.
- CPU throttle 4x (a mid-range Android; a recent iPhone is close to 1x-1.5x). Network: **fast 4G** 9 Mbps / 60 ms, **slow 4G** 1.6 Mbps / 150 ms, no throttle for reference.
- Headless uses **software GL (SwiftShader)**: the main thread is blocked in GL calls, so "long tasks" (~25 s total) and frame times are NOT representative of a phone GPU and are not reported as results. Bytes, request order, JS time and CPU seconds are real; wall times are real for the network/CPU model but the GL part is slower than on a phone (relative only).
- The machine was shared with other agents (load 5-9 on 4 cores): treat differences under ~1 s as noise. Medians of 3. Before = origin at `03ecf395e` (rocket included), after = this branch.
- Definitions: **first draw** = first WebGL draw call; **hero** = the standing hero (body + head) is in the scene (`world.state().avatarReal`); **all** = Bati is in too (nothing changes after it).
- Tools (scratch, not committed): Playwright + CDP (Network, Emulation, Performance, SystemInfo cpuTime), a `WebGLRenderingContext` wrapper for draw / program / texture counts, a CPU profile of a dev build for names.

## Before / after

| (median of 3, seconds) | first draw | hero ready | all ready | renderer CPU to hero | bytes / requests |
|---|---|---|---|---|---|
| 4x CPU, fast 4G, before | 5.9 | 9.1 | 10.0 | 11.4 s | 4.9 MB / 83 |
| 4x CPU, fast 4G, after | 5.4 | 8.2 | 9.3 | 9.3 s | 5.0 MB / 86 |
| 4x CPU, slow 4G, before | 15.7 | 20.7 | 27.2 | 19.9 s | 4.9 MB / 83 |
| 4x CPU, slow 4G, after | 16.2 | 18.6 | 26.5 | 16.7 s | 5.0 MB / 86 |
| 1x CPU, no throttle, before (rocket not in yet) | 1.3 | 3.6 | 3.8 | | 4.7 MB / 81 |
| 1x CPU, fast 4G, before (rocket not in yet) | 3.5 | 5.9 | 6.6 | | 4.7 MB / 81 |

Honest reading: the shipped changes move the **hero** earlier by ~1 s (fast) and ~2 s (slow) and save ~2 s of CPU; the **first draw** is unchanged within noise, because it is bandwidth-bound (below). The +0.1 MB is four web-font files the deferred dome work now asks for in idle time (they were asked for on the first sit before).

### What would move the first draw (measured as experiments, NOT shipped)

| experiment (4x CPU, median of 2-3) | fast 4G first draw / hero | slow 4G first draw / hero |
|---|---|---|
| current branch (pre-rocket build) | 4.9 / 7.4 | 15.1 / 17.4 |
| Google Fonts requests blocked | ~4.3-5.0 / 9.2* | 12.4 / 14.8 |
| layout reduced to `<html><body>{children}` (no providers, hosts, fonts script) | 4.0 / 6.9 | 11.1 / 15.5 |

(*noisy.) So: the fonts stylesheet alone costs ~2.7 s on slow 4G; the whole app-wide layout costs ~0.9 s (fast) to ~4 s (slow, fonts included) on this route.

## Where the bytes go (before, 4.9 MB, 83 requests)

| group | bytes | notes |
|---|---|---|
| JS | 1.27 MB gz (20 files) | **app-wide layout 0.79 MB gz (2.9 MB raw)**: firebase auth/firestore, notices, OboloCard, MicCheck, HalfClock, NewPlanetClock, FpsMeter, TesterBar ... imported by `app/layout.tsx` for every page. Next/React runtime 0.16 MB. **The plaza itself 0.32 MB gz** (three 157 KB, moon3d code 85 KB, chat-free). |
| Google Fonts | 0.68 MB CSS (M PLUS Rounded 1c, Shippori, Zen, Klee ... slices) + 4-8 woff2 (0.1-0.2 MB) | injected by an inline script in `layout.tsx` at ~0.1 s, so it shares the line with the scripts. Not needed for the first 3D frame. |
| GLB models | 2.0 MB (20 files) | see table below |
| images | 0.78 MB (14) | dome covers x6 0.36, `uni/jacket-2` 0.16, favicon `icon-192.png` 0.08 (a 192 px icon at 79 KB), sky 0.13, wing 0.05, planet icon 0.02 |
| site CSS | 0.09 MB | |

GLB models (triangles from the files; every texture is one 512-1024 px image):

| model | KB | tris | note |
|---|---|---|---|
| sofa_b | 272 | 7998 | plain GLB, 37 KB jpeg texture |
| cloudring | 118 | 3010 | |
| summon_shell | 100 | 1853 | meshopt |
| rocket | 228 | 3200 | plain GLB, 129 KB jpeg texture (the file is mostly texture) |
| bati-moon | 332 | 1450 | 3 textures: jpeg 130 KB + 2 png 62 KB |
| bluena | 91 | 1500 | |
| friend_body_stand (hero + friends) | 98 | 1150 | |
| heads (full) x7 | 97-157 each, 0.76 MB | 4000 | meshopt + webp, all 7 were fetched at start |
| heads_lod x7 | 29-64 each, 0.29 MB | 1200-1700 | were fetched at ~2.7 s (fast); now they come first (see round 2) |

Scene at rest: 23 draws, 43.8k triangles (rocket 3.2k), 33 geometries, 30 GPU textures, **53 shader programs** (35 compiled before the first frame, the rest as models arrive). Texture memory (sum of dimensions x 4 B x 1.33 mip) ~115 MB, of which ~43 MB are **three canvases that are only used seated / at the pad** (2048x1536 summon pad, 1536x2688 and 1920x1536 dome browser) and ~43 MB are eight 1024x1024 head textures.

## The waterfall (4x CPU, fast 4G, before)

0.1 s HTML -> layout JS 0.1-1.5 s -> Google Fonts CSS 0.3-1.8 s -> hydrate (CPU) -> **only then the plaza chunk is requested (2.6 s)** -> plaza JS runs -> sofa / ring / shell are requested (3.2 s; the plaza is not built until they are in) -> first draw 4.6 s -> heroes' head + body, 7 heads, dome covers, Bati (4-5.6 s) -> hero 7.6 s -> 6 LOD heads (7.5 s).
Startup JS itself is small: `createMoonWorld` is ~0.2 s of JS at 1x (a dev-build profile); the dev profile's "(program)" 7.4 s is software GL.

## What changed (4 small commits, 3 files + 1 new)

1. `app/lab/moon3d/page.tsx` is now a server component; `components/moon3d/Moon3DPlaza.tsx` (new) imports the plaza **statically** (was `next/dynamic` with `ssr:false`, which only asked for the chunk after hydration: ~2.6 s late at 4x). The route's HTML now lists the plaza chunks with the other scripts.
2. The models the plaza waits for (sofa, ring, shell, rocket) are preloaded in the HTML head (`preload(..., {as:'fetch', crossOrigin:'anonymous'})`, the same request mode three's loaders use: no file is fetched twice, request count checked) and also kicked at module run; the hero's body and head are preloaded at `fetchPriority:'low'`. They no longer wait for hydration plus the plaza's start (they used to start at 3.2 s fast / 10.9 s slow; now at 0.13 s).
3. A calm night-sky wash with two breathing brush bands (no text, opacity only, reduced-motion safe) covers the page from the first HTML byte until the world has drawn 3 frames, then fades. Server-rendered, so it is there before any JS. (A first version with blur and transforms cost more CPU than it gave and was replaced.)
4. `moonWorld.ts`: the dome's pictures (6 covers + jacket + their GPU upload) load when the hero is in and the browser is idle (they were fetched right after the first frame, taking the line and the main thread from the hero, Bati and the friends). `sit()` still asks for them itself; `?dome=1` loads them at once; light mode is unchanged.

Not touched: `app/layout.tsx`, `next.config.ts`, `package.json`, the lockfile, `.github`. Look is unchanged: 390x844 stills before/after (idle, and after dragging the hero) differ in 0.37% of pixels at rest (the wandering friends); the hero walked to the same place in both.

## Recommended, not done (needs a decision or touches shared files)

1. **Layout: Google Fonts stylesheet after the first 3D (or `fetchPriority = 'low'` on the injected `<link>`)** in `app/layout.tsx`: -2.7 s on slow 4G, ~0 risk to the plaza, but it changes every page (text may swap fonts later). One-line patch ready: add `l.fetchPriority='low';` in the inline script.
2. **Layout: load the hosts that are not needed for first paint lazily** (`OboloCardHost`, `MicCheck`, `InAppGuide`, `TesterBar`, `HalfClock`, `NewPlanetClock`, `FpsMeter`, `JobToasts` behind one `next/dynamic` client component; firebase stays with `AuthProvider`): the layout is 0.79 MB gz of the 1.27 MB gz of JS on this route. Measured ceiling ~0.9 s (fast) / ~1.3 s (slow) minus what the app needs early.
3. **Cache headers** for `/lab/moon/**`, `/lab/planet-mini/heads/**`, `/planets/cast/**`, `/art/**` in `next.config.ts` (the same one-day + stale-while-revalidate rule `/onboarding` already has): today they are `max-age=0`, so a return visit re-validates ~50 files.
4. **Build the plaza before the models are in** (sky, ground, pad first; sofa, ring, rocket as they arrive). Today the world is built only when sofa + ring + shell + rocket (~0.7 MB) are in, which is why the first frame is bandwidth-bound. The rocket (228 KB, decorative) in particular should not gate the first frame; it needs a late-add API in `moonWorld.ts` (the rocket agent's file, so left alone).
5. Load only the 3 nearest **full heads** first (0.3 MB instead of 0.76 MB); the other 4 friends start on the LOD heads (0.26 MB) and upgrade. Saves ~0.4 MB and 4 of the eight 1024x1024 textures (~21 MB GPU). Touches `friendRender.ts` head logic: needs the owner's eye for the look.
6. Create the three big canvases (summon pad 2048x1536, dome browser 1536x2688 + 1920x1536, ~43 MB) on first sit / first pad open. iOS Safari has a total canvas-memory budget; these are allocated at startup.
7. Shader programs: 53, ~25 of them near-identical TOON + INSTANCING variants from `bend(m, key)` with a different key per material. Sharing keys where the shader is the same would cut link time (unmeasurable here: software GL); `renderer.compileAsync` (parallel compile) is the safe cheap step.
8. Recompress `bati-moon.glb` (130 KB jpeg + 2 png) and `rocket.glb` (129 KB jpeg) textures to webp/q80: ~100-150 KB, needs a before/after look check. Geometry is already tiny; meshopt on the plain GLBs would save <100 KB. KTX2/Draco not worth it (KTX2 is bigger than webp on the wire; Draco is for much bigger meshes).
9. `icon-192.png` is 79 KB (a quantised PNG would be ~15 KB); it is fetched on every first visit.
10. Chat / history / Bati-talk are already code-split (`MoonChatLazy`, `BatiTalkLazy`); babble audio only adds listeners until the first tap. Nothing to do there.

## What to expect on a real iPhone (rough, unverified on a device)

- Wi-Fi / 5G, recent iPhone (about the 1x rows, but a real GPU): 3D visible in ~1.5-2.5 s, hero movable ~3-4 s.
- Fast 4G, recent iPhone: ~3.5-4.5 s / ~6 s. Mid-range Android: ~5.5 s / ~8 s.
- Slow 4G: ~13-16 s / ~17-19 s on any phone: the first frame needs ~2.7 MB (scripts 1.27, fonts 0.68, models 0.7) and a 1.6 Mbps line moves 0.2 MB/s. Items 1, 2 and 4 are the ones that change this.
- Caveats: GPU shader link time of 53 programs, image decode and texture upload were measured only on a software GL stack; Safari's handling of `<link rel=preload as=fetch>` matching was not tested (a mismatch would fetch those 5-6 files twice: check once on a device); the veil costs nothing measurable.

## Test status

- `tsc --noEmit` (apps/web): clean on the final branch.
- `vitest run` for `lib/moon3d lib/moonchat components/moon3d lib/moon`: 62 files, 598 tests pass. The full web suite in my sparse checkout: 397 of 428 files pass; the 31 failing files fail because the sparse checkout lacks `public/` pictures, `app/` pages and some `scripts/` (onboarding, race scenery, rig, cast ...): none touches the plaza, nothing I changed.

---

# Round 2 (2026-12-22, after the owner approved the 9 recommendations)

Same method (production build, 4x CPU, fast / slow 4G, cold cache, median of 3; noise about +-1 s on this shared machine). Before = origin at `939100a7f`, after = the branch with the commits below.

| (seconds) | first draw | hero ready | all ready | bytes / requests |
|---|---|---|---|---|
| fast 4G, before | 5.8 | 8.3 | 9.2 | 4.9 MB / 86 |
| fast 4G, after | 5.4 | 7.9 | 8.4 | 4.6 MB / 89 |
| slow 4G, before | 16.7 | 18.8 | 26.8 | 4.9 MB / 86 |
| slow 4G, after | **13.7** | **16.1** | **21.9** | 4.6 MB / 86 |

Fast 4G: better by 0.4-0.8 s but inside the noise (a second batch of 4 gave 5.3 -> 5.1 first draw, 8.1 -> 7.9 hero, 9.1 -> 8.4 all). Slow 4G: -3 s first draw, -2.7 s hero, -4.9 s all: that one is well outside the noise (all 3 runs of each).

| # | item | what changed | effect / evidence |
|---|---|---|---|
| 1 | Google Fonts CSS | `layout.tsx`: the injected link is added at `load` (or at once if the page is already loaded), `fetchPriority='low'`, `display=swap` kept | removes 0.68 MB from the first-frame line: ~-2.7 s slow 4G (the experiment of round 1, now shipped). Text on every page shows in the fallback face until the stylesheet is in, as before, but a little longer on a slow line. Not checked on `/`, `/onboarding` (not in my sparse checkout): please look for a font swap that is visibly later |
| 2 | layout hosts | `TesterBar`, `NewPlanetClock`, `HalfClock`, `FpsMeter`, `InAppGuide` are `next/dynamic` (ssr:false) behind `components/LazyHosts.tsx`, mounted after `load` + idle (4 s later on `/lab/*`); `OboloCardHost` moved to its own tiny file that keeps the event listener mounted from the first paint and loads `OboloCardPanel` (card art, QR scan) on first use. Kept static on purpose: `ConsentGate`, notices, `SessionLostHost`, `JobToasts` (they answer events or poll), `MicCheck` (11 KB over light libs, event listener) | the layout's first-load JS is smaller (the clocks pull onboarding / planet-template modules); on the plaza the saving shows up as the slow-4G numbers above together with item 1. The total bytes are the same: the chunks are fetched later, not never |
| 3 | cache headers | `next.config.ts`: `/lab/moon`, `/lab/moonchat`, `/lab/planet-mini/heads`, `/lab/chibi2d`, `/planets/cast`, `/art` get `public, max-age=3600, stale-while-revalidate=604800` | return visits within an hour ask for nothing; later they are shown at once and refreshed in the background. No `immutable`: `asset-versions.mjs` only versions `public/onboarding`, the other assets are replaced under the same names |
| 5 | lazy full heads | `friendRender.ts` + `moonWalk.ts`: the 7 light heads (1200 tris) load first; a member's full head (4000 tris) is fetched when a friend of theirs is first drawn as a real head. Switch: `LAZY_FULL_HEADS` in `friendRender.ts` | saves up to 4 x ~100 KB and 4 x 1024^2 textures; heads show earlier (they used to wait for all 7 full ones). Stills at 390x844 (idle and near a friend) are identical once the upgrade is in (`headStats` real 2 = same as before). **Not checked:** the first second on a slow line shows a light head on a near friend until its full head arrives (a pop). If you see it, set the constant to `false` |
| 6 | big canvases | `SummonPad.tsx`: the 2048x1536 hologram atlas is 1x1 until the first picture is painted (-12 MB canvas memory). **Not done:** the dome browser's 1536x2688 and 1920x1536 canvases (~31 MB): their 2D contexts are used at ~20 places that set transforms at creation; changing that safely needs the seated view re-tested, and it is next to the placement work | |
| 7 | shaders | `moonWorld.ts`: recompiles after the first one use `compileAsync` when `KHR_parallel_shader_compile` exists (the first stays synchronous: the first frame needs it). **Not done:** merging the `bend()` keys (53 programs): cannot be measured with software GL and a wrong merge changes a look | not measurable here |
| 8 | texture recompress | `bati-moon.glb` body texture JPEG q78: 332 -> 279 KB, PSNR 42 dB, geometry untouched. `rocket.glb` / `rocket_door.glb` left alone (the rocket agent is replacing them) | -53 KB |
| 9 | icon | `icon-192.png` 256-colour PNG: 79 -> 36 KB, PSNR 38 dB, side-by-side looks identical | -43 KB on every first visit |
| 4 | build before the models | **rocket done** (round 3 below); sofa / ring / shell are still waited for | |

Item 4 needs a late-add for the rocket in `moonWorld.ts` (the rocket's solid, avoidance, detour, door, enter and stencil-window code are all built at world creation and the rocket agent is changing exactly those lines), and a late sofa is not possible without moving `sofa.obstacles`, `seats` and `tableTop` (read synchronously while the world is built). The rocket is the only decorative one (228 KB, ~1.1 s on slow 4G); it should be done after the rocket work is merged.

Production-critical diffs of this round: `app/layout.tsx` (the font script, the five host imports), `next.config.ts` (one `headers()` entry), new `components/LazyHosts.tsx`, new `components/dachi/OboloCardHost.tsx` (+ the host removed from `OboloCardPanel.tsx`).

## Round 3: the plaza no longer waits for the rocket (item 4)

`moonWorld.ts`: `world.addRocket(data | null)` builds the rocket (door model, `rocketPlay` entrance and launch) when its file has loaded. `Moon3DLab` creates the world as soon as sofa, ring and shell are in, then loads the rocket and calls `addRocket`. From the first frame the rocket's **collider and the friends' avoidance already hold its place** (they only need its position), so nothing walks through the spot meanwhile; nothing is drawn and a tap on it does nothing (`play` does not exist yet). A failed load drops the collider (as before: no rocket, no collider). `?rocket=0` and `?rocketat=` work as before; the placement items and the pad / chat cameras read the same solids. `rocket_door.glb` moved from the HTML-head preloads that gate the first frame to the low-priority ones (`fetchPriority:low`, skipped with `?rocket=0`); the sofa, ring and shell preloads are unchanged. Checked in the production build: the enter flow runs the same stages as before (`walkTo > goIn > inside`), no console errors, `?rocket=0` has no rocket, `?rocketat=-6,10,2` puts it there.

| 4x CPU, median of 3 (s) | first draw | hero | all | bytes |
|---|---|---|---|---|
| fast 4G before / after | 5.0 / 4.75 | 7.5 / 7.5 | 8.0 / 7.8 | 4.8 MB |
| slow 4G before / after | 14.0 / 13.6 | 16.3 / 15.6 | 22.5 / 21.0 | 4.7 MB |

Honest reading: 0.2-0.4 s on the first draw and 0.7-1.5 s on "all" on slow 4G, about what 228 KB costs at 0.2 MB/s once it is no longer first in line; on fast 4G it is inside the noise. The sofa, ring and shell cannot be late: `buildSofaGlb` returns the obstacles, seats and table top the world reads while it is built.
