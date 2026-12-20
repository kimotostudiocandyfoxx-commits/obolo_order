# 激推しモード (super-collect mode): lab prototype, Jupiter first (2026-12-19)

Owner idea (12/19), built as a **lab prototype behind `?gekioshi=1`** (default OFF for everyone). Like the star in Mario Kart: the hero's Bati
transforms, friends it touches (or passes near) are pulled in and collected fast, then the player is brought back to My Tree's sofa to sort
exactly what was collected. Code: `apps/web/lib/gekioshi/*` (pure), `components/meadow/{gekiRig.ts,useGekioshi.tsx}`, `MeadowCanvas` /
`MeadowLab` hooks, `Showtime` sorting mode. Tests: `lib/gekioshi/*.test.ts`, `lib/showtime/sortQueue.test.ts`.
**Not decided here (owner's game design, TODO):** how / when the mode unlocks, a cooldown (none in the lab), rewards, any ranking (R-BASE-04).

## 1. Flow (state machine, `lib/gekioshi/machine.ts`)

`idle -> bracing -> transformed -> ending -> sorting -> idle`

| Phase | What happens |
|---|---|
| idle | Press the hero (long press, or hold key **G**). Normal tap / walk rules are untouched: a press ON the hero stands still until the finger travels > 12 px (then it steers as before and the strain cancels); tap < 260 ms & < 12 px is still a tap; the sofa sits only on a real tap on the piece. |
| bracing | After 0.5 s the Bati strains (ふんばり: squash + small shake, tiny white dabs, a painted ring fills on the hero, soft rising wobble sound). Release before 3 s = cancel (the strain winds back). |
| transformed | At 3.0 s: transform pop, rainbow brush burst, chip appears. Speed x1.15. Ends at **25 s or 30 works** (`?gekiTime=` s, `?gekiMax=`; hold `?gekiHold=` ms for lab checks). Taps on friends / trees / doors / sofa are off; walking into My Tree's door does not enter. |
| ending | ~1 s: tired "kuta" droop, the tail and tint fade, a small white cloud puffs, in-flight pulls return to their orbit. |
| sorting | Ink wipe to My Tree's **sofa** (always), Showtime in SORTING mode over exactly this run's works. 0 works collected = no sofa, straight back to idle. |

Reduced motion: no shake, no hue cycle (fixed pastel), no brush dabs, 0.25 s morph / 0.4 s end (the 3 s hold stays: it guards accidents).

## 2. Transformed look (`PlanetConfig.gekioshi.look`, data-driven)

Jupiter: a slightly **dragon-like butterfly** from the existing hero model: non-uniform scale (body x1.45 along its length, wings x1.3), one
shader recolour on the Bati's own materials (a soft pastel rainbow, **<= 0.35 Hz**, hard cap 3 Hz, never strobing), **one** instanced mesh of 5
tail puffs (a following chain; also the end cloud), two horn nubs (the same mesh, extra instances). Sunglasses are not drawn: the camera
sees the hero from behind, so they would never show. No glow / bloom: flat colours, brush dabs, tiny white dabs. Mercury's jelly kit
adds its own `gekioshi.look` block (the keys are generic: stretch, wing, tailPuffs, puffSize, horns, hueHz, tint).

## 3. Collecting

Friends within the magnet radius (6 units) fly into the hero (0.32 s, ease-in, brush stroke trail via `plazaFx.playPull`), a touch (1.9) collects
at once; the friend vanishes with the shared crisp `playVanish`. One pull = one work. Pulls never start beyond the works cap (`room`).
Trees are never collected. Sound: soft pop on a pentatonic ladder, the combo (collects < 1.4 s apart) climbs it; procedural WebAudio, <= 4
voices, pooled, under the viewer's mute / 効果音の音量. UI: icon + number chip beside the Bluena pouch (its rim = time left), slow flat
rainbow streaks at the screen edges (no flashing).

## 4. Data (`lib/gekioshi/inbox.ts`, local mock shaped like a server row)

`GekiRecord { workId, runId, viaGekioshi: true, friendId, who, authorName, title, image, price, collectedAt, status }`,
`status: inbox | pending | kept | bought | dropped`.
- Collected works go ONLY to the player's own Bluena inbox (未整理, `syncKept('geki', ...)`), never anywhere else.
- **`viaGekioshi` is always true** on these records: oshi-tree collect statistics (the 44 best) and any ranking MUST skip them
  (`countsForOshi(rec)`; the normal collect path never carries the flag).
- A **for-sale (8 yen)** work is NOT collected or bought: `pending`, outside the pouch count, until the sorting step buys it (explicit chip,
  `onPurchase` mock hook) or drops it.
- Sorting: `sortable(inbox, runId)` -> `createSortQueue` (exactly those items, once, in order, no wrap). **Tap = keep, any swipe = drop**
  (`dropKept` removes it from Bluena: a NEW sort action, not an undone collect, so R-DATA-01 holds). A wrapped for-sale card ignores taps;
  its gift chip buys. Last decision stands you up; standing up early leaves the rest in 未整理 / pending.

## 5. Budgets (measured, `node scripts/planet-check.mjs --planet jupiter`)

Plaza at the default view (phone 390x844 and iPad 820x1180): 48-49 draws / 62.4k tris before; **transformed = +1 draw (+1 while brush dabs are live) and +0.84k tris** (one instanced 7-sphere mesh: tail, horns), so ~50 draws / ~63.3k (budget 50 / 65k). Nothing allocates
per frame. 5 runs in a row (keyboard G, pull, sort, back): 1 live WebGL context, geometries and textures flat, no console errors. Tests cover the machine, caps, records, pending, the ranking flag, the pull and the sort queue.

## 6. Try it

`/lab/planet/jupiter?gekioshi=1` (add `&gekiTime=8&gekiMax=5&gekiHold=1500` for quick checks, `&debug=1` for `window.__geki`). Long-press your Bati for 3 s, or hold **G**.
