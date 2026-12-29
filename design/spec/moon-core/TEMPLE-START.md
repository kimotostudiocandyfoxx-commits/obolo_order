# TEMPLE-START: the start of the story, in first person, and the fitting room (試着室)

Status (2026-12-29 update, **section 21 is the latest: the temple start is now the REAL entry (login -> gate -> reception -> fitting room -> rocket -> Moon on the real core, the legacy 2D profile flow is deleted)**; section 18: the fitting booth and the rocket dais swap in one place; the fitting booth and the rocket dais swap in one place; 2026-12-28 section 17: look chosen at creation again, booth on the hall's axis, big fitting view, NO 2D entry; section 16: owner decisions, Tripo stage): DESIGN + INTERACTIVE PROTOTYPE (`/lab/templestart`, mock adapters, not linked from the app). Owner-approved flow; the story itself is incomplete, so this stays minimal and ready to become the real start later.
Code: `apps/web/components/temple/TempleStart.tsx`, `components/temple/fp/*` (controls, fitting room, MONBAN dialog, fitting UI); the 3D-unsupported notice is `components/common/Unsupported3d.tsx` + `lib/gl/*`, `lib/temple/fp/*` (first-person rig, state machine, persistence; pure and unit-tested), `app/lab/templestart/*`. It is built ON the existing temple world (`components/temple/templeWorld.ts`, gate and hall builders, launch): see "What changed in shared code".
Related: `TEMPLE.md`, `GATE-ASSETS-PLAN.md`, `HALL-ASSETS-PLAN.md`, `PROFILE-FLOW.md`, `PROFILE-DEFAULT.md`.

## 0. Owner decisions this implements

1. Login -> **gate of the Temple on Earth** (the real start of the story, 門の前) -> MONBAN reception (name and birth) -> through the door into the hall -> the **fitting room** -> make / choose the avatar there -> step out -> walk to the rocket on the dais -> the existing launch -> the Moon.
2. **Camera rule.** Until the member ENTERS the fitting room the story is told in **first person** (eye height; no avatar exists yet, so none is drawn). Inside the fitting room the view is the avatar on the pedestal; when the avatar is saved the camera **rises from eye height into the current overhead (third-person) view** and stays there for the rest of the story and later in the temple.
3. Everyone sees the same screens. **No age-dependent UI** (the age is only checked by the profile rules: not in the future, not too young). The avatar is animal x colour x look, all chosen in the fitting room at creation (look default ふつう; section 17; the human avatar is scrapped); kazari (hair accessories) and chat styles come later (tabs are there, greyed 「あとで」).
4. The fitting room is revisited at any time to change the profile (entry from the hall, shows the current avatar, 「きる」 saves).
5. ~~Fallback: the 2D profile flow~~ **Removed (section 17.4): there is NO 2D entry.** A device that cannot run 3D gets one kind notice (`Unsupported3d`) with a retry.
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
| touch (iPhone portrait first) | **tap to walk (owner 2026-12-28, like the overhead view; NO virtual stick, NO walk / look buttons)**: a short tap walks to the ground point under the finger; a tap on the far part of the screen or the sky walks FORWARD a few steps (never more than 7 units per tap, tap again to go on); a destination marker (a soft pink ring, DOM, `data-fp-marker`) shows where; the walker turns toward the goal at the gentle turning rate, eases in and out, stops on arrival, slides along solids / bounds exactly like the overhead hero (`settle`), same speed (`FP_CFG.speed`) | **drag** anywhere turns the view (0.0046 rad/px, vertical 0.0036), limited as above | tapping MONBAN / the door / the curtain's tent (hit radius 150 px around its screen point) walks up to it and uses it; the 「はなす」 / 「はいる」 buttons stay |
| mouse | click = tap to walk, W A S D / arrows | drag | click = tap |
| keyboard | W A S D / arrows | (drag with a mouse; no key look) | 「はなす」 / 「はいる」 buttons are normal buttons (Tab, Enter) |

Guidance: a round arrow chip at the top centre shows the direction of the current objective (MONBAN, the door, the curtain) whenever it is more than 0.5 rad off the view; the first seconds show one small hint (タップで あるく) that vanishes at the first input; a 「はなす」 / 「はいる」 button appears within 4.6 / 3 units; walking up to MONBAN (2.7) or the curtain (0.8) starts them by itself; **「すすむ」** skips to the next step.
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
2. First-person controls on touch (now tap to walk + drag to look, the same as the overhead view; the old stick is gone): the hint pills, the arrow, tap-to-walk and 「すすむ」 are the safety nets. Needs a real-device playtest with the target ages.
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

**UI (bottom panel, `FittingUi.tsx`).** Five tabs on a revisit (three on the first visit, section 17.1): どうぶつ / いろ / かお **active**; かざり / スタイル greyed with 「あとで」 (they exist in the design: kazari = the accessory catalogue, スタイル = the chat styles). Under them a **swipe row** of 62 px round chips (snap-x, `touch-action: pan-x`; the same interaction as the chat sticker row, `PlacementUI`'s row): animals use the existing `public/profile-default/<animal>.thumb.webp`; colours are the member colour discs; looks are three small face icons (ふんわり / ふつう / きりっと). Tapping a chip changes the 3D avatar **at once** (`loadAnimal3d(animal)` once, then `setStyle(colour, look)`); nothing is saved. Buttons: **「もどす」** (back to the saved avatar; greyed while unchanged) and **「きる」** (save; shows 「…」 while saving, 「もういちど」 after a failed save). Leaving = closing the curtain: after 「きる」 the veil closes and the camera steps out. On a revisit a small 「でる」 button above the panel leaves without saving (it drops the draft).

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

## 15. Decisions needed (ALL ANSWERED 2026-12-28, see section 16: 1 = exterior B + interior A/B, 2 = two saves, 3 = cap ¥1,520 + Tripo stage, 4 = trim to <= 80k, 5 = visible 「2Dで すすむ」, 6 = keep the stand-in)

1. Which concept: exterior A / B / C and interior A / B / C (the prototype follows A + B / A).
2. One PUT at 「きる」 (reception values held on the client until then) or two PUTs (name + birth at the reception, avatar at 「きる」)? Section 6 assumes two saves; one is simpler for the core.
3. Raise the gate + hall art cap to ¥1,520 and approve the Tripo list (section 12)?
4. Triangle budget: accept 84k at the gate / 80k overhead, or trim (MONBAN 10k, meadow)?
5. A visible 「2Dで すすむ」 choice (accessibility, weak devices) in settings?
6. The animal avatar's walking: bob and lean now; a rig later?


## 16. Update 2026-12-28: owner decisions applied (concept B, two saves, Tripo stage, trims, 2D option, animal + colour only)

**What the owner decided and where it is in the code.**
1. **Concept**: exterior B (cute dome tent in a niche of the hall wall, crescent sign) and an interior between A and B (symmetrical + cosy: crescent mirror behind the pedestal, a curved shelf with kazari on each side, a tufted pouf). Built in `components/temple/fp/fittingRoom.ts` (`buildBooth().loadGen()`, `buildRoom().loadGen()`). Concept vs render: `design/concepts/earth-temple/hq/start-flow/fit2-*` (see section 16.5).
2. **Two saves** (name + birth at the reception, avatar at 「きる」) stay as built (section 6); the real adapter must accept two PUTs (open question 2 is closed: two).
3. **Tripo stage done** (section 16.2). Cap raised to ¥1,520 in `scripts/profileart/gate-jobs.json`.
4. **Triangles trimmed** (section 16.3): gate 84.2k -> 74.4k, overhead 80.0k -> 79.5k, draws <= 39.
5. ~~**「2Dで すすむ」**~~ (**removed, section 17.4**): a button at the start corner (top left, `data-start-2d`) in every first-person step (gate, reception, path, hall). It disposes the 3D world and shows the simple 2D flow (`StartFallback`: name > birth > animal > colour > confirm). It is also a normal button (>= 44 px, Tab). A settings item is still open (the always-visible button covers the story start only).
6. **Walk**: the stand-in (bob and lean in `TempleStart.frameCam`, search "walking motion") stays; the other agent's `.play('walk')` replaces those two lines (the avatar root is `animalRef.current.root`; `w.hero().speed` is the walking speed). Nothing in `lib/animal3d*` was touched.

**~~New direction: creation = ANIMAL and COLOUR only.~~ (superseded by section 17.1: the look is chosen at creation too.)**
* Fitting room, **first visit**: two tabs only, どうぶつ and いろ (`tabsFor(false)`). Why not a greyed かお on the first visit: three greyed tabs next to two real ones read as "something is missing" and invite taps on dead buttons at the very first minute; the tabs the member does not need yet are simply not there. The default look is ふつう (`DEFAULT_AVATAR.look = 'normal'`) and is saved as `normal`.
* Fitting room, **revisit** (「きがえる」): どうぶつ / いろ / **かお** (works, saved with 「きる」) and かざり / スタイル greyed 「あとで」 (`tabsFor(true)`).
* かざり shelves in the room are **decorative only** (models on the shelf, nothing is equipped).
* The 2D fallback and the normal login / welcome flow (`ProfileFlow` + `DefaultProfileSteps`): `name > birth > animal > colour > confirm > welcome` (5 dots, `stepsFor`); `DpLookStep` is kept for the later look edit; the confirm line no longer names a look; `avatarLook` stays in the data model (`normal` by default). PROFILE-FLOW.md, `defaultFlow.test.ts`, `e2e/profile-default.spec.ts` are updated.

### 16.2 The Tripo stage (assets, cost, verdicts)

Dispatch-only workflow `profileart-lab.yml` (task `gate`), `ANIMALS` = explicit ids, a dry run first (est. ¥40 / ¥186, fits the total cap), small batches, ledger committed by the workflow. Raw files: `design/concepts/moon/profile-art/gate-fr*sheet.webp` (3-view sheets) and `spent-gate-model-fr*tripo.json` (GLB as base64). 3-view pictures: `scripts/profileart/gate-refs/views/fr*-{front,side,back}.jpg` (made by the new `scripts/profileart/gate-split.mjs`). Processed with `gate-process.mjs` (`--yaw -90`, one mesh, one 1024 texture) into `apps/web/public/temple/fit/*.glb`. QA page: `/lab/fitgen?m=shelf,stool,dome,mirror` (four angles with the real texture).

| Run (Actions id) | What | Yen |
|---|---|---|
| 52285849373 | dry run (4 sheets) | 0 |
| 52286091535 | 4 sheets (shelf, stool, dome, mirror) | 33.87 |
| 52286807290 | Tripo shelf + stool | 93.00 |
| 52287491131 | Tripo dome + mirror | 93.00 |
| total this stage | | **219.87** |

Ledger `spent-gate.json`: ¥1,177.81 -> **¥1,397.68 of ¥1,520** (¥122.32 left, enough for two re-rolls).

| Asset | Source | Result | Verdict | Where it is used |
|---|---|---|---|---|
| shelf (`fit/shelf.glb`, 5,998 tris from 11.4k, 410 KB) | sheet + Tripo (3 views) | curved cream cabinet, three shelves with hat + ribbon, flower crown, small crown, lavender wig, glasses, painted banner: reads exactly like the sheet, no slab or lathe problem; the sheet's back view made the back clean | **GOOD, used** | two instances (one draw) at the room's sides; the front came out on +x, fixed by `--yaw -90` |
| stool (`fit/stool.glb`, 3,000 tris, 202 KB) | sheet + Tripo | tufted lavender pouf, curved cream legs, gold feet; the same from every side | **GOOD, used** (better than the procedural cylinder) | room, front left |
| dome booth (`fit/dome.glb`, 5,498 tris from 13.4k, 343 KB) | sheet + Tripo | striped dome roof, scalloped valance with stars, crescent + star on top, posts, curtains tied back with tassels, round step | **GOOD, used**; the pleats are real geometry here, no thin-sheet problem; the inside is plain so the niche shows through | hall west wall, in a niche (arched frame + back, procedural, in `loadGen`) on the cream podium |
| crescent mirror (`fit/mirror.glb`, 5,000 tris from 8.7k, 271 KB) | sheet + Tripo | thick gold crescent with stars and pendants, painted pale glass, round stand | **GOOD, used** (not a slab: the crescent is thick); on a stand instead of the concept's wall mount | behind the pedestal; the fake reflection copy is hidden when it is in |
| curtains, pedestal, niche frame, floor, wall | procedural (+ the cloth pleats) | as before; the hall's `ped.glb` was NOT reused: it is a tall fluted station column, wrong for a low stage | unchanged | |

Procedural versions are kept as fallbacks: a missing glb leaves the procedural piece (each piece swaps on its own). No texture image for curtains was bought (vertex pleats read well enough; saved ¥9.5).

### 16.3 Triangle trim (owner: <= 80k everywhere, <= 45 draws)

* MONBAN: `monban-lod.glb` = `monban.glb` simplified with gltf-transform / meshoptimizer to 68% (body 9,630 -> 6,542, outline 3,658 -> 2,486), `lockBorder`, same texture; `MONBAN_GLB` points at it. Compared at the gate at 2.7 units and at the far end of the path (before / after pictures in `start-flow/fit2-gate-lod-cmp.webp`): no visible difference at iPhone 390 @3x. `monban.glb` itself is unchanged and still there.
* Gate: `temple.glb` 10,000 -> 6,500 and `arch.glb` 7,000 -> 5,000 (re-run of `gate-process.mjs --grade 0 --q 93`, the same texture; both are seen from far / from the path).
* Result at 390x844 (software GL, counts from `renderer.info`): gate 84,184 -> **74,424**; hall FP 56k -> 59.5k (the dome booth is 5.5k + niche, replacing the 3k booth); fitting room 32k -> **34.3k**; overhead ~80.0k -> **79.5k** (booth +2k, MONBAN -3.1k, hall 50.5k, animal ~11k). The overhead is still near the line: the hall's own 50.5k is the next place to trim if the animal rig adds weight.

### 16.4 Budgets table (e2e `templestart.spec.ts`, iPhone portrait 390x844 @3x; software GL, frame rates are NOT device numbers)

| Scene | Draws | Triangles | Textures | Limit |
|---|---|---|---|---|
| gate FP (+ MONBAN) | 29 | 74,424 | 24 | 80k / 45 |
| hall FP (+ dome booth) | 35 | 59,450 | 19 | |
| fitting room (alone) | 12 | 34,299 | 30 | |
| overhead (+ animal, MONBAN, booth) | 39 | 79,480 | 37 | |

Textures are all <= 1024. The spec asserts the limits (80k triangles, 45 draws) at every scene.

### 16.5 Evidence (iPhone portrait first)

`design/concepts/earth-temple/hq/start-flow/fit2-*`: per-segment stills `p390-*` at 390x844 @3x, then 360 / 430 / 820 sheets, the concept-vs-render comparison (interior A, B vs the render), the booth outside vs concept B, the generated-model QA sheets, the full-flow video `fit2-p390-full-flow.webm`, `fit2-numbers-p390.json`. The 2D flow without the look step (5 dots): `design/spec/moon-core/profile-flow/no-look/iphone-390x844-*.webp`.

### 16.6 Open points

* The real adapter (core PUT in two steps) and the `/temple` entry are still P1 (section 14).
* The mirror's fake reflection is dropped with the generated mirror (the crescent is a thick solid; a reflection would need a planar render).
* The curtains on both sides of the room are outside the portrait view; they show at 430 / 820.
* The walking stand-in stays until the rig lands.

## 17. Update 2026-12-28 (later): look at creation, booth on the axis, big fitting view, no 2D entry

### 17.1 The look (顔つき) is chosen at creation
* Fitting room tabs: **first visit** どうぶつ / いろ / かお (`tabsFor(false)`); **revisit** the same three plus かざり / スタイル greyed 「あとで」 (`tabsFor(true)`). かお = a swipe row of three chips, ふんわり (`soft`) / ふつう (`normal`, **preselected** = `DEFAULT_AVATAR.look`) / きりっと (`bold`); the 3D avatar changes at once (`loadAnimal3d(animal).setStyle(colour, look)` in `TempleStart.pick`).
* 「もどす」 on a first visit goes back to the default (cat, sakura, ふつう). 「きる」 saves animal + colour + look in ONE `saveAvatar` (mock adapter; the real adapter's PUT already carries `avatarLook`, wiring unchanged). Persistence (`lib/temple/fp/persist.ts`) already stores the whole avatar; a stored value with a bad look is ignored.
* There is no confirm-summary screen in the temple flow (the avatar on the pedestal IS the summary; the pick is shown, not described). The confirm line of the old 2D flow is legacy (section 17.4).
* Tests: `lib/temple/fp/flow.test.ts` (tabs of both visits, ふつう preselected, the chosen look is saved, a first-visit revert returns to ふつう, persistence of the look), `e2e/templestart.spec.ts` (3 tabs, look chips, draft and saved avatar).

### 17.2 Where the booth is (owner: it was hard to find) — SUPERSEDED by section 18 (the booth now shares the rocket dais' place)
* The booth no longer sits in a niche of the west wall. It stands **on the hall's central axis**, back at z = 2.0, curtain toward the entrance (`BACK_Z`, `BOOTH_FRONT = (0, 3.8)` in `fp/fittingRoom.ts`; the booth is built in its old local frame and its wrapper group is turned -90 degrees). From the first frame after the doors it is straight ahead: the arched niche frame, the dome tent, a big gold crescent + star sign on top of the arch (readable from the doorway), a **pink runner with gold edges and gold diamonds** from the doors to the curtain (the path marker, 1 draw) and a **warm pool of light** on the floor in front (1 draw, transparent plane). The rocket dais (z -9.7) stays at the far end, clearly separate; it is the next thing seen after the booth when the member walks past it.
* Walkers: three round solids (`BOOTH_SOLIDS`) in both the first-person and the overhead area, the curtain front stays free. The objective arrow, the 「はいる」 button and the tap target point at `BOOTH_FRONT`. After 「きる」 the camera starts at the curtain and the hero steps out in front of it (`BOOTH_EXIT`) facing it, then walks around it to the rocket.
* Check: e2e asserts the arch and the sign project inside the 390x844 screen right after entering the hall. Pictures: `design/concepts/earth-temple/hq/start-flow/booth-axis-*`.

### 17.3 The fitting view (big avatar, centred)
* The room camera is computed from the SCREEN, not from fixed numbers (`TempleStart.frameCam`, mode `room`): the free area is the canvas minus the bottom panel (measured); the avatar's head is ~64 px under the top, its feet ~30 px over the panel, so the figure is **~60% of the canvas height** on a phone (portrait), centred in the free area; vertical fov 32 (a long lens: little distortion, the pedestal rim stays flat), the distance follows from the figure height (`D = heroH * H / (2 * figPx * tan(fov/2))`), the picture is shifted up with `setViewOffset`. Every animal is normalised to the same height, so koala, deer, sheep and wolf are framed alike (ears and horns included). Landscape / iPad use the same rule (free area above the panel).

### 17.4 No 2D entry (owner decision)
* Removed: the 「2Dで すすむ」 button (`data-start-2d`), `components/temple/fp/StartFallback.tsx`, `?flow=2d`, their e2e cases.
* A device that cannot run the 3D story gets **one full-screen notice** (`components/common/Unsupported3d.tsx`, moon card, 「この たんまつ では うごかないよ」 / 「あたらしい たんまつか、ほかの ブラウザで ためしてね。」 / 「iPhone は iOS 15 いじょう」 / 「もういちど」), reusable by other 3D screens. When: the capability check says no (`lib/gl/support.ts` `checkGl`: WebGL2 and MAX_TEXTURE_SIZE >= 2048, pure, unit-tested; `?nowebgl=1` forces it for QA), the 3D world throws while starting, the WebGL context is lost twice (the first loss restarts the scene once), or a needed file fails to load three times. 「もういちど」 resets and tries again.
* **Failure counting** (`lib/gl/report.ts`; now SENT, see `GL-TELEMETRY.md`): events `gl_unsupported` (reason no_canvas / no_webgl / no_webgl2 / small_texture), `gl_init_fail` (world_throw), `gl_context_lost` (n1 / n2), `gl_asset_fail` (asset), and `gl_ok` (the denominator; `reportGlOk('templestart')`, to be called once after the scene starts: follow-up in TempleStart.tsx). The built-in sink (`lib/gl/beacon.ts`) posts each event (a device FAMILY, major version, WebGL flags, max texture size, a cleaned GPU name <= 120 chars, the build id and a random per-tab id; never a user id, name, birth, IP, full user agent or URL) with `sendBeacon` / `fetch keepalive` to the core's `POST /v1/telemetry/gl`, which writes ONE log line to Cloud Logging (no table, no migration). Silent on failure, no retries, at most 6 per page load, each event once per tab session, works logged out. `setGlSink(fn)` still replaces it (tests), `setGlSink(null)` turns it off. After release, run `scripts/cloud-logs/gl-summary.sh` (failure share per day and device class). **The core must be deployed (Deploy core real) before the web sink is useful.**
* **Legacy, DELETED in section 21** (was: not deleted yet): `components/profile/ProfileFlow.tsx`, `components/profile/DefaultProfileSteps.tsx` and the LoginFlow usage of them are the 2D creation flow. They stay only because the real entry (login -> temple start) is not wired yet. **When the temple start becomes the real entry, delete (follow-up task):** `ProfileFlow.tsx`, `DefaultProfileSteps.tsx` (incl. `DpLookStep`), the profile steps / lists only they use (`stepsFor`, `lists.ts` pieces, `defaultFlow.test.ts`, `e2e/profile-default.spec.ts`, `app/lab/profile` and `app/lab/profile-default` QA pages), the `createMockAdapter` / `createCoreAdapter` profile callers in LoginFlow, and the `/lab/profile*` links; keep `lib/profile/{defaultFigure,looksOverlay,defaultProfile,flow(checkName),memberColor}` (the temple flow imports them) and the core PUT.

## 18. Update 2026-12-29: the DAIS SWAP (the fitting booth and the rocket dais share one place)

Owner decision: the separate fitting-room booth in the middle of the hall is gone. The round dais that holds the rocket and the fitting-room booth occupy the SAME spot (the hall's far end, `SWAP_AT = (0, -9.7)`). Tapping the dais (or the small label on it) makes the dais with the rocket SINK below the floor while the booth RISES out of the floor in its place; once more and the booth sinks and the rocket dais comes back. Only one is up and drawn at a time. This replaces section 17.2 (booth on the axis at z 2.0), the pink runner and the light pool in front of it, and the camera-through-dome hack (`boothInTheWay`, `?boothfix`, `Booth.setCamInside`): all removed. The first-person story, the two saves, the tabs and the launch are unchanged.

### 18.1 Sequences
1. **Hall arrival**: first person, rocket on its dais far ahead on the axis (nose and body are inside the 390x844 screen from the first second), booth below the floor and not drawn. The objective arrow points at the pit's rim (`SWAP_STAND = (0, -4.5)`, between the rim and the "rules" desk); the prompt button says 「きがえる」; a tap on the dais walks up to the rim.
2. **First time (first person)**: at the rim (within 0.8) the walker stops, the view tilts up 17 deg, and the swap runs (2.55 s): the floor opens round the dais (a ring grows, gold lip), the dais with the rocket sinks (1.0 s), a beat, the booth rises on its round deck (1.0 s), the floor settles. A 0.5 s beat, then the veil and the fitting room (same as before: avatar on the turning pedestal, tabs どうぶつ / いろ / かお / ローブ, 「もどす」 / 「きる」). No button works while it moves.
3. **「きる」** saves the avatar (second save) and the veil lifts at the booth's deck (the hero stands on the deck facing the booth; the camera rises into the overhead view, 2.8 s as before). Then, once the camera is up, the hero **walks out** to the rim (the hero is never on the deck when it sinks), the booth sinks (1.0 s) and the rocket rises (1.0 s), the floor closes (2.45 s). 「のる」 shows again when the rocket is up and the hero is near. First-time flow: this happens between the story steps `exit` and `rocket` (`exited` is dispatched after 2.9 s as before, the swap back runs in parallel).
4. **Revisits** (overhead): the label 「きがえる」 on the rocket (or a tap on the dais) walks the hero to the rim if needed, swaps to the booth (the overhead camera stands back and a little higher, eased in and out, so the dais, the rocket and the booth are all in view), then the veil and the room with the current avatar. Leaving the room (「きる」 or 「もどる」) runs step 3 again. If the booth is up and the room is not open (a reload / QA), the label says 「ロケットを だす」 and swaps back.
5. **Launch**: only with the rocket up and no swap running (`world.hallBuild.rocketUp()`: `near` / 「のる」 / `startLaunch` all check it). The hall dais, lift, glass break, brush cover and planet picker are the existing ones, unchanged (the e2e plays the launch after two swaps).

### 18.2 State machine (pure: `lib/temple/swap.ts`, tests `swap.test.ts`)
`SwapState = { at: 'rocket' | 'booth', to: 'rocket' | 'booth' | null, t }`. `newSwap(at)`, `startSwap(s, to)` (ignored while moving or when `at === to`), `stepSwap(s, dt)` (done -> `at = to`), `swapLevels(s)` -> `{ cut, rocketY, showRocket, boothY, showBooth, solid, k }`, `clearOfPit`, `upNow`.
```
idle(rocket) --startSwap(booth)--> to-booth --t >= 2.55--> idle(booth) --startSwap(rocket)--> to-rocket --t >= 2.45--> idle(rocket)
to-booth : open .30 | rocket sinks 1.0 (to -9.0) | beat .05 | booth rises 1.0 (from -10.6) | settle .20
to-rocket: pre .10  | booth sinks 1.0 (to -10.6) | beat .05 | rocket rises 1.0 (from -9.0) | floor closes .30
```
Eases are smoothstep (no overshoot, no bounce, no glow, no bloom). The sink distances put each thing's top below what any camera can see down the pit (about 2.7 below the floor from the overhead stance, about 1 from the first-person eye), so the `visible = false` at the end of a sink is not seen (checked on the frames). `solid`: `dais` (idle rocket: the hall's own r 4.25 solid), `booth` (idle booth: `BOOTH_SOLIDS`, three small round solids; the deck is walkable), `hole` (while moving: ONE round solid of r 4.5 = `HOLE_SOLID_R`, wider than the cut). `TempleStart.applySwap` swaps that part of both walking areas' `solids` arrays in place every time the kind changes. The host never starts a swap with a walker in the hole: `swapTo` first walks the hero to `SWAP_STAND` (and teleports it there if the walk fails); the first-person walker is outside the dais solid anyway.

### 18.3 What was built
* **Pit** (`hallBuild.ts`): the floor material and the soft-reflection strips get a fragment discard in a circle (`cutify`, uniform `uCut` = x, z, r; r grows 0 -> `CUT_R` 4.22 while the swap opens; no geometry change, no draw); ONE extra mesh `swap-pit` (vertex-coloured shaft 11.5 deep lavender -> dusky violet, bottom disc, gold lip ring, cream band; drawn only while the cut is open; the part of the circle behind the back wall (z < -13) is flattened onto the wall plane so the painted back wall is not seen under the floor). `setSwap(levels)` moves the generated dais mesh and the rocket group together (`daisMesh.position.y`, `rocket.position.y = rocketY + swapY`) and hides them (`visible = false`) when they are below the sight line.
* **Booth** (`fp/fittingRoom.ts`): the same Tripo dome tent + niche + sign (`public/temple/fit/dome.glb`, no new paid generation, cost 0 JPY), built in its old frame and moved by `DZ` so its centre is the dais' centre; a round **deck** (r 4.17, flush with the floor, cream, gold rim, a lavender ring and a gold ring inlay; 1 draw, one mesh in the booth's stone material) under it plugs the cut, so the booth stands on a round floor of its own; `Booth.setLift(y)`, `setVisible`. `BOOTH_FRONT = (0, -8.6)`, `BOOTH_EXIT = (0, -7.25)`.
* **Lighting / shadows**: the hall is unlit (baked colours), so nothing to relight; the contact-shadow blob at the dais is drawn when the rocket is up (r 3.0) or the booth is up (r 2.6), not while the pit is open. The booth's draw is the stone material like the hall (no lights, no shadow maps).
* **Controls**: no stick, no extra buttons. The only affordance is the small label on the dais (`data-revisit` 「きがえる」, or `data-swap-back` 「ロケットを だす」; no emoji; it follows the dais on the screen); a tap on the dais (the world's `rocket` pick) does the same. In first person the existing prompt button (now 「きがえる」) and a tap on the dais.
* **Removed**: `boothInTheWay`, `Booth.setCamInside`, `?boothfix`, `?booth=0`, the runner, the light pool, the top-left 「きがえる」 button (replaced by the label).
* **Known limits**: the swap needs the generated hall (`hallGen`, the default and the only one the start flow uses): with the procedural stand-in dais the pit opens but the dais does not move (the start flow never runs on it). Reduced motion: the swap runs 40x faster (cuts).

### 18.4 Budgets (390x844, software GL, `renderer.info`)
| state | draws | tris |
|---|---|---|
| overhead, rocket up (hero = animal, MONBAN absent) | 36 | 72,887 |
| overhead, swap running (worst of 10 held frames, both ways) | 37 | 74,183 |
| overhead, booth up (rocket hidden) | 34 | 72,264 |
Limits 45 draws / 80k tris / textures <= 1024: all within. The rocket's 1 draw + the dais' 1 are replaced by the booth's 3 + the deck 1 (+ the pit 1 while open), only one set is drawn. The fitting room itself is unchanged (see section 15). Evidence: `design/concepts/earth-temple/hq/dais-swap/` (`dais-swap-numbers.json`, stills `p390-swap-*`, videos `*-dais-swap.webm`, `p390-full-flow.webm`, `p390-tap-walk.webm`).

### 18.5 Check rounds
(see TEMPLE.md T9 for the launch; the rounds below are what was looked for on the recorded frames)
1. z-fighting at the opening: the deck (r 4.17) and the dais stand INSIDE the cut (r 4.22); the 0.05 gap is covered by the gold lip (y 0.03) and the cream band; the pit material has a polygon offset; nothing coplanar with the floor remains inside the cut (the floor and the reflection strips are discarded there, the deck top is at y 0 only inside it).
2. Popping: each thing is hidden only after its top is below the sight line (no visible pop in the held frames at 0.05 / 0.3 / ... / 2.5 s); the booth appears only when its top is still below it.
3. Camera clipping: the overhead stance (6.2 high, 13.8 in front of the dais) never enters the booth (7.2 tall) or the pit; the first-person view looks up 17 deg from the rim (5.2 from the centre). The old camera-inside-the-dome case cannot happen any more (the booth is at the far end, the follower camera is south of the hero).

### 18.6 Round 2 (owner 2026-12-29: round all around, no wall-like back, a bit larger)
* **Booth**: the arched niche frame, its flat lavender back and the sign are deleted; the Tripo dome tent (`dome.glb`) stands alone on a ROUND cream plinth (r 1.9, gold rim) on the round deck, so it is striped and designed from every side (checked from front, side and behind). Shown `BOOTH_S` = 1.3 times larger (about its centre; the deck, pit and hole are unchanged). Its walking body is ONE round solid (r 2.45); `BOOTH_FRONT.z -8.29`, `BOOTH_EXIT.z -6.7`. The old rectangular podium (booth stage) is not used with the dome.
* **Room**: the cloth wall has wide soft pleats with less contrast, shaded darker round the sides and toward the floor (reads as a round tent, not a flat painted wall); the two cabinets now stand ON the circle (x +-1.85, z -1.55) turned to the middle (they were flat against the back). The crescent mirror is kept. Avatar framing is unchanged (about 60 % of the screen height).
* No art was regenerated (existing assets and geometry were enough; paid spend 0 JPY, ledger untouched).
* Evidence: `design/concepts/earth-temple/hq/dais-swap/round2/` (`r2-s*`, `r2-side`, `r2-back`, `r2-room0..3` = the avatar on the turning pedestal; `p390-dais-swap.webm`, `p390-full-flow.webm`, e2e stills, numbers). Before: `p390-swap-2-booth.webp`, `p390-10-fitting-room.webp` in the parent folder. 360 / 430 / iPad videos are from round 1 (before the round booth) and were not re-recorded (disk was full).

## 19. Update 2026-12-29 (round 3): boarding by the rocket's back door, arrival, and the booth's door

Owner: on the Moon the animal walks into the rocket through a door at its back; do the same at the Earth Temple, with the way out (travellers also arrive from other planets), and give the fitting booth the same kind of entering / leaving motion before the room screen. Cost 0 JPY (the Moon's model, `rocket_door.glb`, already has the door; the booth's flap is procedural).

### 19.1 One machine, three uses
The Moon's own enter machine (`lib/moon3d/rocket.ts`: `enterStep`, stages `walkTo -> opening -> goIn -> closing -> inside`, and out `openingOut -> goOut -> closingOut -> idle`, with the doorway plane that clips the hero, `doorLift`, `doorHeroScale`) is reused unchanged. `components/temple/hallDoor.ts` (`createDoorPlay`) runs it for any door: it asks the host for the hero, the door and the geometry and gives back what to do (steer, hide, ghost solids, the camera swing `entK`, the clip plane). Three differences from the Moon, all in `lib/temple/boarding.ts` (pure, `boarding.test.ts`): the geometry (below), the stand spot (the Moon's `door + 1.0` would be inside this 2x bigger rocket's own collider: it is moved just outside it on the door's axis), and the door commands are repeated while a stage lasts (the Moon's machine asks once in the first 50 ms of a stage; at a low frame rate that frame can be missed and the door never opened: found on the software-GL runs).
* **Rocket**: 4.7 tall on the dais, turned `ROCKET_YAW = -45 deg`: the porthole looks 36 deg left of the entrance (it used to look straight at it), the back door faces north-east, so the hero reaches it round the dais' east side and the camera (inside the hall's north-east corner, 4.8 high, a 58 deg lens, on the Moon's arc `arcCamera`, kept out of a circle round the rocket) sees it. The hero climbs the dais (`daisLift`, a ramp over the front stairs, +0.72) and the doorway sill (`doorLift`), shrinks a little at the door (`doorHeroScale`), and is clipped by the doorway's back wall (`world.setHeroFx`: lift / scale / hide / one clip plane on the hero's materials; `renderer.localClippingEnabled`). While a play runs the dais / booth solids are off (`ghost`) and the hero walks round the rocket on a circle (`ROCKET_WALK` r 2.3, inside the walkable bounds).
* **Booth**: a doorway on the dome tent's front: two lavender / cream striped cloth panels (procedural, 2 meshes, one material, measured from the dome's own box) that part to the posts with the Moon's door curves (`Booth.door`). The deck is flush and the plinth low: no sill, no shrink. The clip plane is 0.5 inside the centre.

### 19.2 Sequences
1. **「のる」** (rocket up, hero near): the label / button hide, input is locked (`data-door-lock`), the hero walks to the stand spot (round the rocket), faces the door, it swings open (0.75 s, the Moon's ease), the hero walks in and disappears behind the doorway plane, the door shuts (0.6 s), a 0.25 s beat, then the existing launch (anticipation, lift, glass break, brush cover, planet picker) with `heroInside` (the launch does not draw or move the hero). After the Moon-style return (`again`) the hero is put outside the door and walks off the dais.
2. **Arrival** (`lib/temple/arrival.ts`, pure, `arrival.test.ts`; `?arrive=1` or `fromPlanet` on `TempleStart`, default off; `&land=0` = the rocket is already there): the hero is hidden inside; the rocket LANDS (`flight` offset 16 -> 0, 1.9 s, flame lit, eased out), a 0.35 s settle, the back door opens, the hero walks out, the door shuts, the hero walks off the dais, the label returns (control given). The same `leave()` of the door play is the booth's exit.
3. **Booth, entering** (revisit, overhead): after the swap the hero walks onto the deck to the flap, it parts, the hero steps in and is clipped, the flap closes, THEN the veil and the room. First time (first person): the flap parts and the view itself walks in through it, then the veil. (`goRevisit`, `goCurtain`)
4. **Booth, leaving** (「きる」 / 「でる」): the veil lifts on the booth's inside (camera in the doorway looking out, the hero hidden inside), the flap parts, the hero steps out onto the deck, the flap closes, then (as before) the hero steps back from the deck, the booth sinks and the rocket rises. (`leaveRoomView`)
Camera: overhead follow, except the rocket's door (the arc above) and the swap stance. Walking is by taps only; nothing new to press.

### 19.3 Found and fixed on the way
* `hallBuild.rocketTip()` called the model's `update(0)` on every call, and the 「のる」 check calls it every frame: that reset the model's clock each frame, so its door tween never advanced (the door stayed shut). It is cached now (keyed by the dais' height).
* The Moon's stand spot inside the collider (above), the east side of a r 2.9 circle outside the walkable bounds (the hero stuck at x 2.43; the walking circle is 2.3), the first arrival frame showing the hero in mid-air (hidden from the first frame now).

### 19.4 Tests and evidence
Unit: `lib/temple/boarding.test.ts` (the stages in order for the rocket and the booth, door shut and hidden at the end, plane sides, the dais ramp is monotone, geometry inside the hall), `arrival.test.ts` (landing curve, land -> settle -> out -> done, one puff). E2E (`templestart.spec.ts`): boarding to the launch and back, arrival, booth in / out, and the door videos. Evidence: `design/concepts/earth-temple/hq/dais-swap/round3/`.

### 19.5 Budgets (390x844, software GL, `renderer.info`) with round 3
| state | draws | tris |
|---|---|---|
| overhead, rocket up | 36 | 74,273 |
| overhead, swap running (worst of 10 held frames) | 37 | 75,569 |
| overhead, booth up (flap + plinth included) | 35 | 73,433 |
| hall first person | 32 | 53,079 |
| fitting room | 10 | 32,848 |
Limits 45 / 80k / textures <= 1024: all within; only one of rocket / booth is drawn. The flap is 2 meshes sharing one material, drawn only while the booth is up. Round-3 evidence: `design/concepts/earth-temple/hq/dais-swap/round3/` (`p390-door-{boarding,arrival,booth}.webm`, the same at 360 / 430 / iPad 820, `p390-full-flow.webm` = gate to launch with the first-person walk-in and the booth exit, `p360|p430-dais-swap.webm`, stills, numbers). Not re-recorded: the iPad 820 / 1180 swap videos (round 2's remain) and the p390 swap video (the swap itself is unchanged).

## 20. Update 2026-12-29 (round 4): rocket fins, the booth's floor height, and a real curtain

Owner feedback on round 3 (screenshots: a fin split off and left on the dais, the animal half buried in the booth's floor, a cheap-looking flap).

### 20.1 Rocket fins (shared with the Moon)
* **Cause**: `rocket_door.glb` was cut into `base` (pad + clouds) and `rocket` (hull, fins, ...) by `scripts/moonassets/rocket-door-process.mjs`; the cut left the outer tips of the fins (four separate pieces of 21 / 19 / 5 / 4 triangles at x +-0.3, y 0.13..0.31 of the 1.0-tall model, found by connected components of `base`) in `base`. Only the hull group lifts, so in the arrival's descent (and in every launch: the Moon's too) those tips stayed on the pad with a dark jagged edge. Not the door machine, not the clip plane, not the pivot.
* **Fix** (`lib/moon3d/rocketFins.ts`, used by `components/moon3d/rocketModel.ts`, so the Moon and the Temple both get it): the pieces are found at load by connected component (vertices welded; small = <= 100 triangles, above the pad's floor) and moved into a `fins` mesh with the pad's own material, parented to the hull's pivot group. Nothing is lost or doubled (tested). `base` has no piece above the pad top (max y < 0.19).
* **Regression checks**: `lib/moon3d/rocketFins.test.ts` (split on a synthetic pad; nothing to split; counts) and an e2e that loads the real model: all five hull meshes (`rocket`, `fins`, `glass`, `door`, `interior`) share one parent, `base` max y < 0.19, and for flight offsets 0.5 / 3 / 8 / 16 the lowest fin vertex rises by at least the offset (none stays behind), then back at rest after `reset`. Frames of the landing show both fins attached (`round4/`).

### 20.2 The booth's floor and the walking height
* **Option chosen: lower the booth.** The dome stood on a 0.7-high stage (`Y0`), so the walking height (y 0) was far under its floor. The dome now sits on a thin round plinth (`DOME_Y` 0.04 local, 0.052 shown) on the flush deck, and the hero's height is a **height field** along the whole route (`lib/temple/boarding.ts boothLift`, measured on the dome's own geometry: its inner floor is 0.32 of its 4.6 model height up, shown at 1.12 x 1.3): deck 0 -> plinth step 0.052 (r 2.6..2.4) -> the dome's own step to its floor 0.466 (r 1.78..1.30) = **0.518** on the inner floor. Smooth, only upward toward the middle, steepest part a ramp (<= 3 cm per cm walked, unit-tested).
* **No lag**: the world reads the surface at the hero's place of the SAME frame (`setHeroFx({ at: (x, z) => ... })`); the first version smoothed the lift over frames, which on a ramp left the feet under the surface for a moment. The first-person eye rides the same field (`fpLift`), so walking in through the flap never brings the floor up through the view.
* The dais ramp (rocket boarding) uses the same mechanism (`rocketHeroFx`).
* **Frame-by-frame check** (e2e): samples every animation frame of the whole revisit (walk in, room, walk out): feet y minus the deck's baseline minus the surface height is never below -3 cm, and the hero does climb to 0.45+ (hidden frames excluded).

### 20.3 The curtain
The flat striped flap is gone. The dome's own curtains (baked, lavender, tied back with gold tassels) stay as the frame; the part that moves is an **inner curtain**: two pleated lavender cloth panels (22 x 14 cells, sine pleats that deepen toward the top, light / dark lavender per vertex from the pleat phase, a cream leading edge, a gold hem and heading; 2 meshes, 1 vertex-coloured draw) hung just behind the baked curtains. They part from the middle with the Moon's door curves, gather at the posts and tuck behind the tied-back curtains (a slight sway and billow while moving), and close with 4 % overlap (no gap). Checked closed / half / open from the front and the three-quarter view (`round4/`). The baked curtains are not split or hidden.

### 20.4 Budgets
Unchanged in kind: the plinth is one cylinder + a ring, the inner curtain one draw; see 19.5 (re-measured in `round4/dais-swap-numbers.json`).

### 20.5 Numbers and evidence (round 4)
Budgets (390x844, software GL): rocket up 37 draws / 73,741 tris; swap running (worst) 38 / 75,037; booth up 35 / 74,109 (all within 45 / 80k). Evidence: `design/concepts/earth-temple/hq/dais-swap/round4/`: door videos (boarding, arrival, booth) at 390 / 360 / 430 / iPad 820, swap videos p390 / iPad 820 / iPad 1180, landing frames (`arrival-landing-*`: both fins stay on the hull), the curtain closed / half / open from the front and three-quarter view (`curtain-*`), `dais-swap-numbers.json`. The first-time full-flow video is round 3's (the flow itself is unchanged; the round-4 build passed the full flow e2e once during the round; the last run after the final one-line curtain tweak (fully-open panels hidden) hit a dev-server error and was not repeated).
## 21. Update 2026-12-29: the REAL entry (login -> temple start -> profile saved on the core)

Owner decision (A): the temple start is the real entry. A NEW member after the sign-in: **gate (first person) -> MONBAN's reception (name + birth, the same for every age, ONE PUT) -> hall -> fitting room (animal, colour, look, robe) -> 「きる」 saves the avatar (second PUT) -> overhead -> rocket (boarding, rear door) -> the Moon (arrival)**. A member who already has a profile skips the story and goes straight to the app; they can come back to the fitting room with 「きがえる」. Cost 0 JPY (no paid generation, MONBAN untouched).

### 21.1 Routing (who goes where)
| Where | Rule |
|---|---|
| `/login` (`LoginFlow`) after the code | `GET /v1/me/profile`; `entryDecision` (below) -> `'start'`: `location.replace('/temple/start')`; `'app'`: the 「おかえり」 screen -> `next` (the Moon / `/enter`). The old `profile` phase is gone. |
| `/enter` (`EnterApp`) | `lib/core/entry.ts entryRoute`: profile not complete OR `resume` -> route `'start'` -> `/temple/start`. (`/temple` `TempleScene` does the same for a member without a profile.) |
| `/temple/start` (`components/temple/StartEntry.tsx`, page `app/temple/start/page.tsx`) | not signed in -> `/login?next=/temple/start`; complete + `?revisit=1` -> the revisit; `entryDecision` 'start' -> the story; 'app' -> `/enter`. Core down -> 「つながらないよ」 + 「もういちど」. |

`entryDecision(profile, saved, launched)` (`lib/temple/fp/entry.ts`, pure, tested): profile NOT complete -> start; complete + launch marker -> app; complete + saved progress of this member with `received` and no launch marker -> **start (resume)**; complete + nothing stored -> app. Why the resume rule: the reception's PUT already makes the profile "complete" on the core (the core needs a whole profile, so that PUT carries the default cat / sakura / ふつう), so a member who quit between the reception and 「きる」 would otherwise skip the fitting room. The progress and the launch marker are kept in `localStorage` under keys WITH the member's id (`obolo.templestart.v1:<userId>`, `obolo.templestart.done.v1:<userId>`; `scopedStorage`), so a second account on the same browser never inherits them. Known limit: progress is per device; the same member on another device after the reception goes to the app with the default cat and can change it with 「きがえる」.

### 21.2 The real adapter (`lib/temple/fp/coreApi.ts`, `createCoreStartApi`)
* `saveReception(name, y, m)`: the name (`checkName`) and the birth (`tierFromBirth`, the profile screens' own rules) are checked FIRST (a refused value never reaches the core: result NAME / BIRTH); then ONE `PUT /v1/me/profile` { displayName, birth, memberColor sakura, robeStyle full, avatar animal cat, avatarLook normal }. Same body for every age (no age-dependent flow); the core computes the tier from the stored birth (chat limits etc. unchanged). The birth is never kept on the device.
* `saveAvatar(avatar)` at 「きる」 (and at every later 「きがえる」): `PUT /v1/me/profile` { displayName (kept from the reception, else read once from `GET /v1/me/profile`), memberColor = colour, robeStyle full, avatar animal, avatarLook, avatarRobe }, **no birth** (the core keeps the locked birth; an omitted birth is allowed once one is stored). `classic` is not sent (absent = classic). A profile with no reception is refused (OTHER) so the story can never skip the reception.
* Errors: NETWORK / RATE_LIMITED -> NETWORK (the calm 「うまく とどかなかったよ。もういちど おしてね」, the same button works again); core `displayName` -> NAME, `birth` (also `birth_locked`) -> BIRTH (the profile screens' own words); UNAUTHENTICATED -> `onAuthLost` (the host goes to the sign-in) + OTHER; anything else -> OTHER.
* No double save: a call with the same values while one runs shares the running promise; a repeat after success with the same values sends nothing; a different value waits for the running one; a failed call can be repeated at once.
* Old core: the web asks `GET /v1/profile/options` (`avatarLooks`, `avatarRobes`); a core that does not list `avatarRobes` never receives `avatarRobe` (its body is strict) and the robe is kept on this device only (`obolo.profile.robe.v1`), like the look.
* **Resume** (quit mid-way): `persist.ts` as before (resume at the start of the scene: not received -> gate; received -> path; dressed -> rocket), now under the member's own key. The skip button 「すすむ」 is NOT shown in the real entry (`skippable={false}`): it would jump past a save.

### 21.3 The end: 「のる」 -> the Moon
`TempleStart.onLaunched` (the host `StartEntry`): `markLaunched` (marker + progress forgotten), `arrivalArm(sessionStorage, 'earth')`, `location.assign(moonAfterLaunch(NEW_WORLD))` = `/moon` once the cutover is on (it redirects to the plaza `/enter`), `/enter` before it (the old `/moon` page has no arrival). The Moon plays the arrival (MOON-ARRIVAL.md section 9). There is no planet chooser in this path: a new member has only the Moon (the chooser stays in `/temple`, `TempleHall`).

**Owner decision (2026-12-29)**: the first-run flow ends at the Moon (login -> temple entry -> profile / fitting -> rocket -> Moon arrival) and that is enough for now. No planet picker in the first-run path. Story content is added last, after all features and planets are finished. Nothing in `TempleStart` / the arrival assumes a picker step in this path (the picker lives only in `/temple`, `TempleHall`), so no code change was needed.


### 21.4 「きがえる」 (revisit)
* From the profile sheet of the plaza (`ProfileSheet`, button 「きがえる」, `data-cta="dress"`) -> `/temple/start?revisit=1`: the story starts overhead at the rocket with the avatar the profile has (`startAvatar` prop; a legacy mask / face member starts from the default animal); the label 「きがえる」 on the dais opens the room (booth swap); 「きる」 makes the avatar PUT (animal x colour x look x robe, no birth); `TempleStart` stores nothing in this mode (`storage={null}`); 「もどる」 (`data-start-back`, shown while overhead) goes to `/enter`; 「のる」 flies to the Moon again.
* The hall dais label 「きがえる」 inside the start flow (section 18) is unchanged.

### 21.5 Removed (legacy 2D profile flow; verified unused by grep + tsc + tests)
`components/profile/{ProfileFlow,DefaultProfileSteps,Stage2D,ShellStage,AnimalMirror,Carousel}.tsx`, `useCamera.ts`; `lib/profile/{gen,figureFlow,figureClient,mockFigureApi,stage}.ts` and the tests `gen.test.ts`, `figureFlow.test.ts`, `figureClient.test.ts`; `app/lab/profile/page.tsx` (+ the `/lab/profile` links); `e2e/profile-default.spec.ts`, `e2e/profile-generation.spec.ts`; the LoginFlow profile phase (`ProfileFlow`, figure job resume, `createCoreFigureApi`). `StartFallback` and 「2Dで すすむ」 were already removed (17.4). **Kept on purpose**: `lib/profile/{defaultFigure,defaultFigureClient,looksOverlay,defaultProfile,flow (checkName, toInput...),adapter,coreAdapter,memberColor,tier,look}` (the temple flow and every member display import them; legacy mask / fullmask / face avatars still DISPLAY through `lookOf` / `memberLookOf`), `components/profile/{ui,theme,lists,Glasses,Mana*,AvatarPriceCard,PhotoConsent}` (shared UI, the photo-consent text and the price card are for the later paid photo path, not part of the 2D flow), `app/lab/profile-default` (a render check of the painted fallback figure), the unsupported-3D notice. Core's face-photo / figure routes are untouched.

### 21.6 Telemetry
`reportGlOk('templestart')` is called once right after the 3D scene starts (GL-TELEMETRY.md): the denominator of the failure share now exists.

### 21.7 Tests
vitest: `lib/temple/fp/entry.test.ts` (decision table, per-member storage, marker), `coreApi.test.ts` (two PUT bodies, validation, offline retry, no double save, auth lost, name from the core after a reload), `lib/core/entry.test.ts` (route `start` / resume). Core (PGlite, the web's own adapter against the real server): `apps/core/test/templeStartEntry.test.ts` (avatarRobe stored / refused / CHECK / options / ring / chat member, new member -> reception PUT -> avatar PUT -> GET -> `memberLookOf` spec for 8 animals x 8 colours x 3 looks x 5 robes, every age, birth lock, old core without `avatarRobes`). e2e (stubbed core, needs a build with `NEXT_PUBLIC_CORE_URL`): `e2e/start-entry.spec.ts` (new member + failed first PUT, resume, existing member skips, revisit PUT without birth); `e2e/templestart.spec.ts` (mock adapter) is unchanged.

### 21.8 Release list (Deploy core before the web release)
Migrations to apply with **Deploy core (real)**, in order: `0020_mana_lots.sql`, `0021_avatar_look.sql`, **`0022_avatar_robe.sql`** (this change: one nullable column `avatar_robe` + CHECK, additive, no backfill), then the Saturn lane's `0023_works_genre.sql`, `0024_saturn_feed.sql` (already on this branch; 0022 was left free for this change). Web before core is safe (the robe is then kept on the device only, friends see classic until the core is deployed); core before web is safe (new fields are optional). Nothing else on the core side. Needs the owner: the core deploy (and `NEXT_PUBLIC_NEW_WORLD` stays as it is: the start flow works in both worlds because it ends at `/enter` before the cutover).
