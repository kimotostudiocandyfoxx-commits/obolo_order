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
| heads (full) x7 | 33-157 each, 0.76 MB | 1200-1700 | meshopt + webp, all 7 fetched at start |
| heads_lod x6 | 30-64 each, 0.26 MB | 1200 | fetched at ~2.7 s (fast) |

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
