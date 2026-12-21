# Moon plaza URL flags: audit and clean-up register (after R142)

Owner rule: the behaviour adopted in production R142 stays; rejected / replaced variants are deleted, but only after checking that nothing else uses them. Scope: `components/{moon3d,moon,bluena,moonchat}`, `lib/{moon3d,bluena,bati,moonchat}`, `app/lab/{moon3d,moon-chat,bati-talk}`. Callers were checked with grep over `apps/web` (components, lib, app, e2e), `design/spec`, `scripts`, `.github`. No flag below is read by a non-lab production route, by an e2e / visual test, by a script or by a workflow, except where a row says so.
Each removal is one commit (`git revert <sha>` restores it).

## A. REMOVED (rejected / replaced)

| Flag | Values | What it did | Default | Who used it | Verdict / commit subject |
|---|---|---|---|---|---|
| `skystyle` | 1..4 (+ 1a..1e) | sky planet look: 2 Van Gogh, 3 brush, 4 chalk | 1 (S1 watercolour) | `skyBg.ts`, `skyLook.ts`, `skyLook.test.ts`, SKY-PLANET-LOOK.md | removed: "remove rejected looks 2-4, S1 variants a-e ..." |
| `s1` | a..e | S1 variants (airy, deep pigment, cold press, bloom, stipple) | none | same | removed (same commit) |
| `skysrc`, `imgr` | img / imgbase | generated-image planet face | procedural | `skyBg.ts`, `skyLook.ts`; files `public/lab/skydisc/*` never existed | removed (same commit) |
| `ground` | 1 | Moon ground at the bottom of the seated sky | off | `skyBg.ts`, `skySlide.ts` (+test) | removed: "remove the Moon ground, the top layout and the old planet-strip view" |
| `skypos` | top | planet at the top, `SKY_TOP`, `pos` argument | bottom | `skyLook.ts`, `skyBg.ts`, `Moon3DLab`, `moonWorld`, tests | removed (same commit) |
| `sky` (seated) / `domeplanets` | 0 | old single backdrop + planet strip | on | `Moon3DLab.tsx`, `PlanetStrip.tsx` (only importer), `skySlide.skyFlags` | removed; `PlanetStrip.tsx` deleted (same commit). Note `?sky=off` in `/lab/trip-jupiter` and `/lab/planet/[id]` is a different, unrelated flag: untouched |
| `fx` | opaque | opaque brush-stroke fx | Jupiter-style fx | `jupFx.ts`, `strokeFx.ts`, `strokeAtlas.ts` (+test), `moonWorld.fxDebug` (read by nobody). `/lab/chat-brush ?fx=0` is a different flag | removed: "remove the rejected opaque stroke fx" (`lib/trip3d/paint.ts makeStrokeAtlas` is a separate function, untouched) |
| `holo` | color | colour cut-out holograms with brush outline | tint | `SummonPad.tsx`, `holoCard.ts`, `holoOutline.ts` (+test), `summon.ts holoFrom` | removed: "remove the rejected colour hologram" |
| `pad` | 1..7, 5a/5b/5c | stone dish, cushion, gate, dial, scallop, pond, conch | 9 (GLB shell) | `padDesigns.ts`, `shellPad.ts`, `summon.ts padVariantFrom`, tests | removed. KEPT: 9 (modelled shell) and 8 (procedural clam), which is the real runtime fallback when `summon_shell.glb` fails: `variant: shellData ? 9 : 8` |
| `picker` | faces | round-faces swipe row instead of holograms | holo | `SummonPicker.tsx`, `summon.ts pickerFrom` | removed: "remove the rejected round-faces row" |
| `duocam` | scale / dolly | duo chat speaker focus variants | hybrid | `duo.ts`, `MoonChatView.tsx`, `duo.test.ts` | removed (phase 2) |
| `duooverlap` | 0 | feet not overlapping the sticker tray | overlap on | `MoonChatView.tsx` | removed (same commit) |
| `bubble` (+ prop) | 0 | no big bubble (old floating text) | on | `MoonChatView.tsx` only (nobody passed the prop) | removed (phase 2) |
| `layout` (bati-talk) | 1..4 | four rejected Bati chat layouts, the layout-4 cloud with its "later" stub (`data-cloud-orb`), switcher links, `History` / `Timeline` | 5 | `BatiTalk.tsx`, `lib/bati/talkLab.ts` (`LAYOUTS`, `LAYOUT_JA`, `parseLayout`), its test, `app/lab/bati-talk/page.tsx` | removed. `?layout=5` is now implicit |
| `lift` | old / always | the Moon's own brush-lift under friends and the hero (`lift.ts`) | Jupiter-style fx (`jupFx.ts`) | removed ("remove the legacy Moon lift effect ..."); `liftCounts` had no caller |
| `bluena` | old | old starry globe sprite on the side table | the 3D Bluena follower | removed (same commit); `createBluenaFollower` never returned null, so the sprite was not a fallback |
| `domestyle` 2-5 (and the flag), `dometype` 2 / 3, `domebg`, `bg=2`, `tone=old` | various | alternative dome themes / backdrops / tints | theme 1, type 1, the sky backdrop | removed ("Seated dome: remove the non-default look flags ..."): `domeBg.ts`, `domeTheme.ts`, the theme painter in `domeThemes.ts`, `/lab/dome-themes` deleted; `DOME_THEMES[1]` (label / ring tokens, used by the default) and `TYPES` kept. In the default (sky always on) the legacy panes, frame lines, `?bg=2` backdrops and the `tone` only fed code paths that were never drawn. Seated stills at 390x844 before / after: identical rows and labels; planets differ only by the spin phase |
| `design.dial` / `design.reflect` | internal | moon-phase dial and mirrored pond holograms in SummonPad | false | removed (TS side). The GLSL branch for the phase discs (`vType > 3.5`) is still in the shader string: dead but untouched to avoid shader risk |

## B. KEPT (adopted behaviour or developer tooling)

| Flag | Values | What it does | Default | Verdict |
|---|---|---|---|---|
| `data` | mock | mock collection | mock | KEPT (lab data) |
| `light` | 1 / 0 | light mode (fewer draws) | auto | KEPT (performance mode, real) |
| `reduced` | 1 | reduced motion | system | KEPT (accessibility) |
| `dome` | 1 | dome up from the start | off | KEPT (test hook) |
| `nav` | 0 | no travel gates | on | KEPT |
| `summon` | 0 | hide the summon pad | on | KEPT (kill switch) |
| `member`, `stream`, `mockfolders`, `browse=arc`, `hint`, `jump`, `debug`, `dpr`, `rowdrop`, `steerdebug`, `bluenabtn`, `batichat`, `batilook` | various | lab / debug / tuning helpers | off | KEPT (dev tools, not user-facing) |
| `mic`, `micdebug`, `voice`, `voicelab`, `babbledebug`, `speed`, `reveal`, `mouth`, `flap`, `order` | various | chat voice / reveal / mouth debug and test hooks (`mic=fake` is used by lab tests) | off | KEPT (the real read-aloud and babble features are untouched) |
| `chatlayout` | duo / solo | duo (adopted) vs solo friend alone | duo | KEPT FOR NOW: see C |

## C. NOT removed (decision or per-flag verification still open)

| Flag(s) | Why not removed | Next step |
|---|---|---|
| `chatlayout=solo`, `order=top` (`parseChatLayout`, `duoQ`, ~56 `duo` branches in `MoonChatView.tsx`, `twoShot.on`) | One fork through the 1200-line chat view and the 3D two-shot. A safe removal needs screenshot checks (390x844, 360x640, tablet, keyboard open, plaza hand-over) and another agent edits these files. Not started. | Own step with screenshots. |
| `floor`, `crater`, `fscale`, `cam=near`, `heads`, `body`, `hero=avatar|moon`, `friends`, `sofa`, `move`, `avatar` | Not verified one by one (each defaults to a production value but touches figure / ground / sofa code and tests); nothing deleted on a guess. | Do per flag with the default path checked in a build. |
| `.github/workflows/sky-disc.yml`, `scripts/moonassets/epic-sky-disc.mjs` | Kept on the owner's instruction. | none |
