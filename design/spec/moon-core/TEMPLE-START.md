# TEMPLE-START: the start of the story, in first person, and the fitting room (試着室)

Status: DESIGN + INTERACTIVE PROTOTYPE (`/lab/templestart`, mock adapters, not linked from the app). Owner-approved flow; the story itself is incomplete, so this stays minimal and ready to become the real start later.
Code: `apps/web/components/temple/TempleStart.tsx`, `components/temple/fp/*` (controls, fitting room, MONBAN dialog, fitting UI, 2D fallback), `lib/temple/fp/*` (first-person rig, state machine, persistence; pure and unit-tested), `app/lab/templestart/*`. It is built ON the existing temple world (`components/temple/templeWorld.ts`, gate and hall builders, launch): see "What changed in shared code".
Related: `TEMPLE.md`, `GATE-ASSETS-PLAN.md`, `HALL-ASSETS-PLAN.md`, `PROFILE-FLOW.md`, `PROFILE-DEFAULT.md`.

## 0. Owner decisions this implements

1. Login -> **gate of the Temple on Earth** (the real start of the story, 門の前) -> MONBAN reception (name and birth) -> through the door into the hall -> the **fitting room** -> make / choose the avatar there -> step out -> walk to the rocket on the dais -> the existing launch -> the Moon.
2. **Camera rule.** Until the member ENTERS the fitting room the story is told in **first person** (eye height; no avatar exists yet, so none is drawn). Inside the fitting room the view is the avatar on the pedestal; when the avatar is saved the camera **rises from eye height into the current overhead (third-person) view** and stays there for the rest of the story and later in the temple.
3. Everyone sees the same screens. **No age-dependent UI** (the age is only checked by the profile rules: not in the future, not too young). The default avatar is an animal x colour x look (the human avatar is scrapped); kazari (hair accessories) and chat styles come later (tabs are there, greyed 「あとで」).
4. The fitting room is revisited at any time to change the profile (entry from the hall, shows the current avatar, 「きる」 saves).
5. Fallback: no WebGL / weak device / the member chooses -> the existing simple 2D profile flow (animal -> colour -> look) is used instead (kept).
6. The fitting room must look really good: **concept images first** (done, section 12), props by 3-view + Tripo only after the owner approves the concept and a cap (plan in section 12, no Tripo run here).

## 1. Flow

```
 login
   |
   v
 [gate FP]  eye-height walk up the pale path to the arch; MONBAN floats at the arch
   | near MONBAN (auto at 2.7 units, or tap him / 「はなす」)
   v
 [reception]  MONBAN window: greeting -> なまえ -> うまれた とし と つき -> 「これで いい」   (SAVE 1: name + birth month)
   | 「いく」          MONBAN's last line: どうぞ とおってね
   v
 [path FP]  walk through the arch to the temple's door (arrow shows the way; MONBAN moves aside)
   | step into the door  -> veil (cream) while the hall streams in
   v
 [hall FP]  the great hall seen from its door (rocket far ahead); walk to the booth in the west wall
   | within 0.8 of the curtain, or tap the booth, or 「はいる」   -> veil
   v
 [fitting room]  camera dollies to the front of the avatar on the pedestal; tabs + swipe row; 「きる」 (SAVE 2: avatar)
   | saved
   v
 [exit]  veil lifts at the booth's mouth (eye height, the new avatar stands 1.7 units ahead); the camera RISES and settles into the overhead view (2.8 s)
   v
 [rocket]  overhead walk (existing controls) to the dais; 「のる」 appears near the rocket; 「きがえる」 (top left) re-enters the fitting room at any time
   v
 [launch]  existing cinematic (lib/temple/launch.ts, hallLaunch.ts) -> brush cover -> the Moon (the prototype shows a closing card: 「つきに ついたよ」)
```

QA / impatient members: **「すすむ」** (top right) jumps to the next step (gate -> reception -> path -> hall -> fitting room -> exit; at the rocket it moves the avatar next to it). `?step=gate|reception|path|hall|fitting|exit|rocket|launch` starts anywhere (a placeholder name and the default avatar are filled in where the step needs them).

## 2. Scenes

| # | Scene | View | World | What happens |
|---|---|---|---|---|
| 1 | gate | first person | gate front (generated arch, temple, meadow) + MONBAN | walk up the path; MONBAN greets when near |
| 2 | reception | first person (frozen) | same | MONBAN window with the name / birth inputs; the world keeps breathing (MONBAN turns to the viewer) |
| 3 | path + door | first person | same | walk through the arch to the temple door; stepping into the door fades to cream (door transition) |
| 4 | hall (FP segment) | first person | hall (generated) + booth | arrive at the hall's door, rocket far ahead; walk to the booth; MONBAN is not drawn (he stays at the gate until the overhead story) |
| 5 | curtain transition | first person -> room | | auto-walk 0.7 units, veil, the hall is hidden and the room shown |
| 6 | fitting room | room camera (front of the pedestal) | procedural room, far from the hall | tabs: どうぶつ / いろ / かお (active), かざり / スタイル (greyed, あとで); instant 3D preview |
| 7 | exit transition | room -> overhead | hall again, hero = the saved avatar | veil, eye-height pose at the booth mouth, the camera rises into the follow pose; the globe bend of the floor ramps 0 -> 1 |
| 8 | hall overhead | third person (the existing temple camera) | hall | walk to the rocket; 「のる」 near it; 「きがえる」 anytime |
| 9 | launch | the existing launch camera | hall | unchanged; the seam hands over under the brush cover |

## 3. Camera spec per segment

Units: world units = avatar heights (the overhead hero is 1.26 tall; the hall's columns are 10.4 high, so the eye-height view makes the hall feel enormous, as intended).

| Segment | Eye / position | Vertical fov | Speed | Limits |
|---|---|---|---|---|
| gate / path FP | eye 1.12, start (0, 11.2) facing north | portrait 78, landscape 52 | max 1.9 u/s, strafe x0.6, back x0.5, eases in 7/s, no run | pitch -0.5..+0.42 rad; yaw free; gate bounds (z >= -27.2), MONBAN is a solid |
| hall FP | eye 1.12, start (0, 12.6) | same | same | pitch same; yaw within +-2.1 rad of north (enough to look at the west wall); bounds x -3.95..5.0, z -12.5..13.4 (the walker may pass between the columns and the wall) |
| room | dolly from (0, 1.5, +6.8) to (0, 1.25, +4.9) in front of the pedestal over 1.5 s (ease), look at (0, 0.8, 0) | portrait 54, landscape 38 | - | fixed camera; the picture is shifted up by 16% of the height (`setViewOffset`) so the avatar sits above the bottom panel; a drag on the picture turns the avatar (eases back) |
| exit blend | from (booth mouth x - 0.25, 1.12, z 3.4) looking east to the follow camera pose | 78 -> the follow fov | 2.8 s, smoothstep on position, look, fov | bend 0 -> 1 |
| overhead | the existing hall camera (pitch 27, dist 10.5, fov 54) | | the existing walk | unchanged |

Why 78 deg vertical in portrait: a portrait phone is 0.46 wide, so 64 deg vertical was only 32 deg across (a tunnel, the first prototype felt like a telescope). 78 deg gives ~42 deg across; the vertical stretch at the edges is acceptable at eye height and the head bob is tiny. Landscape uses 52.

Comfort (no motion sickness): low speed, smooth acceleration, a look that eases to its target (never jumps), no roll, bob amplitude 0.014 u (none with reduced motion), no FOV changes while walking, transitions are fades or one slow rise.

## 4. Controls

| Input | Move | Look | Interact |
|---|---|---|---|
| touch (iPhone portrait first) | **left half**: floating thumb stick (a ring appears where the thumb lands, 54 px radius, dead zone 6 px) | **right half**: drag turns the view (0.0046 rad/px, vertical 0.0036), limited as above | short tap on the right half: **tap to walk** to the ground point under the finger (a ray to the floor); tap on MONBAN / the booth: walks up to them (auto-approach) and opens them |
| mouse | W A S D / arrows | drag | click = tap |
| keyboard | W A S D / arrows | (drag with a mouse; no key look) | 「はなす」 / 「はいる」 buttons are normal buttons (Tab, Enter) |

Guidance: a round arrow chip at the top centre shows the direction of the current objective (MONBAN, the door, the curtain) whenever it is more than 0.5 rad off the view; the first seconds show two small hints (ひだり あるく / みぎ みる) that vanish at the first input; a 「はなす」 / 「はいる」 button appears within 4.6 / 3 units; walking up to MONBAN (2.7) or the curtain (0.8) starts them by itself; **「すすむ」** skips to the next step.
Overhead steps keep the existing temple controls (hold-to-steer, tap).

## 5. UI overlays (minimal, no emoji, no glow, Japanese plain and short)

- **MONBAN window** (`MonbanDialog.tsx`): a cream rounded panel at the bottom with a 「もんばん」 tag. Lines: 「ようこそ。ここは けっしゃの ほんぶ だよ。」 -> 「きみの なまえを おしえてね。」 (name input, 12 characters, the profile rules `checkName`) -> 「うまれた とし と つき は？」 (year / month selects, `birthYears` / `tierFromBirth`: 「まだ こない ひづけだよ」, 「もうすこし おおきくなったら またね」) -> 「これで いい」 (save) -> 「ありがとう、{name}。どうぞ とおってね。」 -> 「いく」. Inputs are 56 px tall, 16+ px font (no iOS zoom). The same for every age. It reuses the profile **rules** (pure functions); the step screens of `ProfileFlow` are private to it, so the two fields are drawn here with the same words.
- **Fitting UI** (`FittingUi.tsx`): section 11.
- **Veil**: cream (`#f4eefa`), 0.45 s; the first load shows a small gold crescent on it, no text.
- **Closing card** (prototype only): 「つきに ついたよ」 + 「もういちど」, shown under the brush cover (the Moon's seam).

## 6. State machine, persistence, errors

`lib/temple/fp/flow.ts` (pure reducer), `persist.ts` (storage + adapter), tests in `flow.test.ts`.

Steps: `gate -> reception -> path -> hall -> fitting -> exit -> rocket -> launch -> done`. View of each step: first person (gate, reception, path, hall), room (fitting), overhead (exit, rocket, launch, done). Events: near-monban, received, through-door, at-curtain, draft, revert, dressed, exited, enter-room (revisit), leave-room, launch, launched, again, skip, goto.

| What | When it is saved | Where |
|---|---|---|
| name + birth year/month | **at the reception's 「これで いい」** (`api.saveReception`) | the profile adapter's PUT (core). The client keeps only `name` and `received`; **the birth is never stored client-side** (the core never returns it) |
| avatar (animal, colour, look) | **at 「きる」** (`api.saveAvatar`) | the profile adapter's PUT |
| progress | after every state change | `localStorage` `obolo.templestart.v1` `{ v, step, name, received, avatar, dressed }` |

Resume after a reload goes to the **start of the scene the member was in** (never mid-dialog): not received -> gate; received, not dressed -> path (at the gate, MONBAN already knows the name); dressed -> rocket (overhead, the saved avatar at the booth). A bad or old stored value is ignored (begins at the gate).
Drafts are NOT saved: tabs change the 3D preview only; 「もどす」 restores the saved avatar (or the default on a first visit).
Errors: a failed save keeps the step, shows one calm line (「うまく とどかなかったよ。もういちど おしてね」) and the same button works again (`?fail=reception|avatar` makes the first call fail, covered by e2e). A name / birth the core refuses shows the profile screens' own words. If an avatar model cannot be loaded a 「もういちど」 button re-creates the scene. A reload during a save is safe: the state has not advanced.
Adapters: `StartApi { saveReception(name, y, m), saveAvatar(avatar) }`. The lab uses `mockApi`; the real one wraps `createCoreAdapter().put({ displayName, birth, avatar: { kind: 'animal', id }, memberColor, avatarLook })` (the same PUT the profile flow makes; `ProfileFlow` today sends everything at its end, so the core must accept a name + birth PUT first and the avatar fields in a second PUT, or the real adapter holds the reception values and sends one PUT at 「きる」 - open question 2).

## 7. Performance and loading plan

Measured in software GL (swiftshader; the frame rates are NOT device numbers) at 390x844, `e2e/templestart.spec.ts`; the pictures and numbers are under `design/concepts/earth-temple/hq/start-flow/`.

| Scene | Draws | Triangles | Textures | Notes |
|---|---|---|---|---|
| gate FP (+ MONBAN) | 29 | ~84k | 24 | the gate's own build is 65.7k, MONBAN's model ~10k, the rest (his outline hull, blob shadows, sky) ~8k. **Over the 80k target by ~4k**: lower the meadow / tower LOD or MONBAN's 10k (open question 4) |
| hall FP (+ booth) | 34 | ~56k | 18 | |
| fitting room | 11 | ~32k | 27 | drawn alone (the hall is hidden) |
| overhead (+ animal, MONBAN, booth) | 38 | ~80.0k | 36 | at the target's edge (hall 50.5k + MONBAN 10k + animal ~15k + booth 2k) |

Budgets from the brief: <= 45 draws (met everywhere), <= 80k triangles (gate 84k, overhead 80.0k: see above), textures <= 1024 (all the scene's textures are <= 1024; the animal masks / looks are 1024).
Loading: **gate assets first** (arch, temple, door, path, meadow: ~1.9 MB; MONBAN 0.25 MB), shown behind the cream veil with the small crescent until the triangle count stops changing (min 1.2 s, max 9 s). While the member is at the gate / reception (30+ s of reading and typing) the hall's assets stream (~1.4 MB glb/webp + the rocket 0.28 MB) and the default animal (cat, ~0.65 MB) with low-priority `fetch`es, one after the other (`HALL_PREFETCH` in `TempleStart.tsx`; skipped in lightMode, `?prefetch=0` turns it off); the hall's own loaders then find them in the browser cache. The first tap on another animal loads its ~0.75 MB (glb 0.5, masks 0.12, looks 0.2). Animals are loaded **once per animal and recoloured in place** (`setStyle`), so changing colour / look is instant and only the first tap on a new animal waits (0.5 MB, with a cache for the session). The world of each area is created on demand and disposed on leaving (the gate's GPU memory is freed before the hall). One WebGL context at a time (a new `<canvas>` per area: a released context cannot be reused).
CPU: the first-person rig is ~0.05 ms per frame; the whole frame in the lab measured 1-4 ms script time. Light mode (`lib/perf/lightMode`) trims the hall's radial segments as in `/temple`.

## 8. Fallback rules

- No WebGL (`getContext` fails), `?nowebgl=1`, `?flow=2d`, or the 3D scene throws on creation -> `StartFallback`: the existing 2D `ProfileFlow` (animal -> colour -> look; everyone the same) on its own page; saving counts as the story's start and the host goes on to the 2D hall (the `/temple` fallback still) or the launch button. `StartFallback.tsx` is the ONLY place the start flow touches `ProfileFlow`.
- Reduced capability (lightMode / low memory): the 3D flow still runs (fewer segments); a persistent 「2Dで すすむ」 choice is a settings item (open question 5), not part of this prototype.
- A reload in the middle of the flow resumes at the start of the scene (section 6); a lost network at the reception / at 「きる」 is the error / retry above.

## 9. Accessibility

- Every action is a real `<button>` (>= 44 px; checked by e2e at 360 / 390 / 430 / 820 widths), chips are a `radiogroup` with `aria-checked` and a text label; tabs are a `tablist`; greyed tabs are `aria-disabled`.
- Reduced motion (`prefers-reduced-motion` or `?reduced=1`): no head bob, no idle sway, transitions are 0.18 s cuts, the exit rise is 0.18 s, the avatar does not turn by itself; a hold of the stick still works.
- Keyboard: W A S D / arrows walk, Tab reaches 「すすむ」 / 「はなす」 / 「はいる」 and the fitting room's tabs and chips, Enter activates.
- No time limits; every dialog waits; the 「すすむ」 button is always there; text is hiragana-heavy, short; no colour-only information (the selected chip also scales and gets a ring).
- Screen readers: the 3D view has no text alternative of its own; MONBAN's lines are real text, so the story is readable without the picture. A `?flow=2d` link is the accessible path (open question 5).

## 10. Risks

1. **Portrait first person is narrow** (42 deg across): the booth fills the whole width when you stand at its door; mitigated by the 78 deg vertical fov and by auto-approach.
2. First-person controls on touch are new to this audience (the left stick + right drag is common in games, not for a story): the hint pills, the arrow, tap-to-walk and 「すすむ」 are the safety nets. Needs a real-device playtest with the target ages.
3. Two world creations (gate, hall) + the room: the second creation costs 2-4 s on slow devices; the cream veil hides it; prefetch will cut it (section 7).
4. The gate is 84k triangles and the overhead hall 80k with the avatar: at the budget's edge on weak phones.
5. The fitting room is procedural: it reads as a believable stage (see the pictures) but is flatter than the concept images; the Tripo stage is the planned upgrade (section 12).
6. The animal models have no walk animation: the prototype bobs and leans them; a real walk cycle is the animal hair / animal rig work.
7. The profile cleanup (unified creation, human removed) changes `ProfileFlow` props: only `StartFallback.tsx` depends on them.
8. Software-GL numbers: the real frame rate must be measured on an iPhone (the temple's own e2e only counts draws / triangles too).

## 11. The FITTING ROOM (試着室)

**Worldview.** The temple of the moon and the stars on Earth: lavender marble and cream cloth, pale gold, a gold crescent moon and star, pink paper lanterns, soft light. A dressing booth that belongs in this hall; nothing modern. The booth and the room use the same painted-flat, vertex-coloured look as the hall (no lights, no shadow maps, brown brush outline on the big shapes, no glow, no bloom).

**Outside (the booth).** Against the hall's west wall, between two columns (z 3.4), behind the column line so the walk past the columns stays free: a tent-like booth 3.1 wide, 1.4 deep, ~3.2 to the lintel and ~4.7 to the tip; cream marble posts with gold bands and gold finials, a lavender / cream striped cloth roof (crisp stripes) with a gold ring and ball, a pennant valance, heavy lavender curtains drawn aside in pleats and held by gold cords and tassels, a small cream step, and a **gold crescent-moon sign with a hanging star** over the entrance. Inside the mouth a warm striped glimmer. 3 draws, ~3k triangles (`buildBooth`).

**Inside (the room).** A round curtained room (stripes of lavender and cream, pleated), a tent ceiling, a gold valance ring, a pink paper lantern; a **small round pedestal** (cream with gold rims) where the avatar stands and **turns slowly** (a drag turns it by hand); a **big crescent-moon mirror** on the back wall (thick gold frame with stars, glass painted with sky and a gloss streak) whose glass holds a **fake reflection**: a small flipped copy of the avatar (its back, turning the other way, sharing the same geometry and material so recolouring is free); **two cabinets with the kazari** (ribbon bow, straw hat, flower crown, small crown, bonnet, lavender wig on a stand, round glasses as small 3D props; later the same models the avatar can wear, `lib/animal3d-hair/kazari.ts`), a lavender **stool**, soft even light. ~10 draws, ~12k triangles (`buildRoom`). Look target: `design/concepts/moon/profile-art/gate-frint_a.webp` (+ b, c) and the props board `gate-frprops.webp`.

**Camera inside.** After the veil the camera dollies in 1.5 s to a front view of the pedestal (section 3). The picture is shifted up so the avatar is not under the panel.

**UI (bottom panel, `FittingUi.tsx`).** Five tabs: どうぶつ / いろ / かお **active**; かざり / スタイル greyed with 「あとで」 (they exist in the design: kazari = the accessory catalogue, スタイル = the chat styles). Under them a **swipe row** of 62 px round chips (snap-x, `touch-action: pan-x`; the same interaction as the chat sticker row, `PlacementUI`'s row): animals use the existing `public/profile-default/<animal>.thumb.webp`; colours are the member colour discs; looks are three small face icons (ふんわり / ふつう / きりっと). Tapping a chip changes the 3D avatar **at once** (`loadAnimal3d(animal)` once, then `setStyle(colour, look)`); nothing is saved. Buttons: **「もどす」** (back to the saved avatar; greyed while unchanged) and **「きる」** (save; shows 「…」 while saving, 「もういちど」 after a failed save). Leaving = closing the curtain: after 「きる」 the veil closes and the camera steps out. On a revisit a small 「でる」 button above the panel leaves without saving (it drops the draft).

**Revisit.** The hall's overhead view has 「きがえる」 (top left, always there once the avatar exists). It runs the same veil, shows the room with the **current avatar** on the pedestal, and 「きる」 saves the changes and steps out the same way (the exit rise, no story event). 3D walking up to the booth in the overhead view is the natural second entry (the hero is placed at the booth's mouth on exit; wiring the walk-up to open it is a small follow-up).

## 12. Concept images, ledger, and the Tripo plan (owner: image first, Tripo after approval)

**Done now (8 images, ¥67.65, GPT image via the dispatch-only pipeline).** `scripts/profileart/gate-jobs.json` + `gate.mjs` + `profileart-lab.yml`: dry run first (8 jobs, estimate ¥80, fits the run cap ¥90), then the real run with explicit ids. Ledger `design/concepts/moon/profile-art/spent-gate.json`: **¥1,110.16 -> ¥1,177.81 of ¥1,320** (¥142.19 left; of the earlier ¥209.84 earmark ¥67.65 is spent). Each image cost ¥8.55-8.6 (the props board ¥7.63), not ¥10. Style references: the hall concept (`scripts/profileart/gate-refs/concept-hall.webp`).

Contact sheet (iPhone portrait friendly, 1170 px wide): `design/concepts/moon/profile-art/fitting-concepts-contact.webp`. Files (all `design/concepts/moon/profile-art/`): `gate-frext_a/b/c.webp` (booth outside: A = striped tent with crescent, B = cuter dome tent in a niche, C = tall arched marble doorway with velvet curtains and a bench), `gate-frint_a/b/c.webp` (inside: A = symmetrical, crescent mirror + round pedestal + two shelves; B = cosier, slim star-studded crescent, pouf and hooks; C = grander, thick pearl crescent, glass cabinets, stepped stage), `gate-frprops.webp` (props board: mirror, pedestal, stool, shelf with kazari, tassel tie-back, crescent sign, curtains, hook rail with hat and wig, hand mirror), `gate-frui.webp` (try-on mood). **The prototype follows exterior A + B and interior A**; owner to choose (decision 1).

**Procedural now (free)**: everything in sections 11 uses no downloaded model. This is the look the prototype ships and what the e2e pictures show.

**Plan for the Tripo stage (NOT run; owner approves the concept and a cap first).** Lessons from the gate / hall: Tripo is good at organic, volumetric, chunky things; it gave jagged lathe-like objects and flat slabs badly (cypress, book). So:

| Asset | Method | Why | Cost (sheet ¥8.6 + Tripo ¥46.5 = ¥55.1; texture image ¥8.6-9.5) |
|---|---|---|---|
| Shelf unit with kazari on it (cabinet + hat, ribbon, wig, crown as one object; mirrored for the other side) | **Tripo** | volumetric, many small organic items | ¥55.1 (+ re-roll ¥55.1 buffer) |
| Stool / pouf (tufted cushion, curved legs) | **Tripo** | organic | ¥55.1 |
| Booth canopy (tent with draped curtains and tie-backs) | **Tripo** (optional) | cloth drape is organic; the thin pleats are the risk, procedural fallback exists | ¥55.1 |
| Crescent mirror frame (ornate, pearls) | **Tripo** if the owner wants the carved look, else keep the extruded gold crescent (free) | thick and ornamental, but a thin crescent can come out as a slab | ¥55.1 optional |
| Curtains (room wall, booth) | **textured planes with vertex pleats** (a painted cloth texture) | thin sheets: Tripo makes slabs | texture image ¥9.5 |
| Pedestal | **reuse the hall's generated `public/temple/hall/ped.glb`** | already paid, same style | ¥0 |
| Lantern, banners, floor | **reuse** hall `lamp.glb`, `banner.webp`, `floor.webp` | already paid | ¥0 |
| Crescent sign, star, valance, tie-backs, mirror glass, wall stripes | **procedural** (extrude / lathe / canvas) | flat or thin | ¥0 |
| Signboard painting (a lettered / ornamental plaque, if wanted) | **texture plane** from an image | flat | ¥9.5 |
| The kazari themselves | **the animal-hair agent's kazari models** (`lib/animal3d-hair/kazari.ts`); the shelf shows the same ones | one source of truth | ¥0 |

Recommended Tripo stage: shelf + stool + booth canopy (+ mirror frame if wanted) = 3-4 x ¥55.1 = **¥165-¥220**, + 2 texture images ¥19, + a re-roll allowance (~1.5 more objects) ¥83 => **about ¥270-¥320**. The ledger has ¥142 left, so **raise the gate + hall cap to ¥1,520** (+¥200, leaves ¥342) to cover the stage with a buffer; the owner approves the cap before any Tripo job; the pipeline stays dispatch-only with dry run, explicit ids and per-job caps.

## 13. What changed in shared code (all additive, defaults unchanged)

`components/temple/templeWorld.ts`: new OPTIONAL options `noBody` (no Moon body hero is built), `camBlend(dt, follow)` (the host drives the camera; may scale the globe bend), `freeze()` (input / walking owned by the host), `monbanAt` (MONBAN at the gate; builds its own materials), `viewerAt()` (where MONBAN looks); new returned members `player`, `heroH`, `monban`, `setEnvVisible`, `hallBuild`; `teleport(x, z, face?)`. Without the new options the world behaves exactly as before (the `/temple` and its e2e are untouched). Nothing else in `/temple` was changed.
Dependencies on other work (read-only): `components/profile/ProfileFlow.tsx` + `lib/profile/adapter.ts` (fallback only, via `StartFallback.tsx`), `lib/profile/{flow,tier,defaultProfile,defaultFigure,looksOverlay}.ts` (pure rules and lists: name check, birth check, animal / look ids, Japanese names), `lib/animal3d/loadAnimal.ts` + `public/animal3d/*` (avatar), `public/profile-default/*.thumb.webp` (chips), `lib/animal3d-hair/kazari.ts` (future).

## 14. Phases and estimates

| Phase | Work | Estimate |
|---|---|---|
| P0 (done) | this doc, concept images, state machine + rig + tests, prototype with all segments, e2e | - |
| P1 | real adapters (core PUT in two steps or one), `/temple` entry: login -> `TempleStart` for members without a complete profile; keep `/temple` for the rest; hall prefetch; remove the lab-only bits | 2-3 days |
| P2 | real-device playtest (iPhone SE / 13 / iPad), tune speeds and fov, MONBAN reception wording with the owner, sound (footsteps, curtain, cloth) | 2 days |
| P3 | Tripo stage after approval (sheets, runs, cleanup, in-engine, budgets), kazari tab, スタイル tab | 4-6 days |
| P4 | the story around it (MONBAN's lines, a walking animal rig, the gate's opening scene) | with the story |

## 15. Decisions needed

1. Which concept: exterior A / B / C and interior A / B / C (the prototype follows A + B / A).
2. One PUT at 「きる」 (reception values held on the client until then) or two PUTs (name + birth at the reception, avatar at 「きる」)? Section 6 assumes two saves; one is simpler for the core.
3. Raise the gate + hall art cap to ¥1,520 and approve the Tripo list (section 12)?
4. Triangle budget: accept 84k at the gate / 80k overhead, or trim (MONBAN 10k, meadow)?
5. A visible 「2Dで すすむ」 choice (accessibility, weak devices) in settings?
6. The animal avatar's walking: bob and lean now; a rig later?
