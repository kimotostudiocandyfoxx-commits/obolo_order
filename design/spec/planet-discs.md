# Planet discs: clean redraw, colours and icons (owner decisions, 2026-12-22)

Work area: `design/concepts/moon/planet-discs/` (analysis, sheets, mattes, jobs). **Wired into the app 2026-12-22** (see "Integration" at the end).

## Owner decisions so far
- Jupiter = G-J2 (green with cocoa stripes and a cream band), cleaned: no orbit line, no tiny moon.
- Mercury = Now (sea teal and sand), Venus = P2, Mars = P1, Saturn = Now, Neptune = P2, Uranus = P1 (and a "P1 + soft pink" variant to compare), Pluto = not decided (P3 shown as a candidate).
- No small dashed orbit line and no tiny orbiting moon on any disc (rings of Saturn and Uranus stay: they are part of the planet).
- Moon: two variants in the look of the plaza's lavender stitched-quilt floor (M-A subtle, M-B whole disc).
- **Icon swap (owner 2026-12-22): Uranus gets a HEART icon (was a cube); Pluto gets an open BOOK icon (was a heart).** The icon style stays the pale, soft-white, painted, slightly embossed look of the other discs.

## Where the code and docs map planets to icons / themes (review the meaning before wiring; nothing was changed)
- `apps/web/components/planet/warp/discPaint.ts`: the warp carousel's own painted discs. Header comment lists "Pluto 本 = an open book · Uranus 3D = a cube · Mars 映像 · Neptune ゲーム"; `case 'uranus'` (about line 510) draws the cube; the Pluto disc draws a cream heart (Tombaugh Regio, about line 200) and "the content motif (a book) takes the heart's place" (about line 334). Pluto already has a book motif here, Uranus's cube is hard-coded.
- `apps/web/lib/planet/planets.ts`: Uranus `kind: 'model3d'`, `kindJa: '3Dデータ'`, `magic: 'クラフト魔法'`, home マイアトリエ; Pluto `kind: 'book'`, `kindJa: '本'`, home マイ図書館 (library world). Comment: "Uranus = 3D data (owner 2026-12-19, supersedes goods)".
- `apps/web/lib/moon3d/planets.ts` (`icon: '/ui/planets/wc/<id>-256.webp'`), `apps/web/lib/bluena/skyLook.ts` (`SKY_PAL`, `pluto: 'book'` in `components/bluena/BluenaView.tsx`), `apps/web/components/planet/warp/discPaint.ts` `waterIconUrl`.
- Asset files: `apps/web/public/ui/planets/wc/<id>-{64,128,256}.webp` and `-dim-*`, `apps/web/public/planets/icon-<id>.webp` (used by `components/PlanetSphere.tsx` and `globals.css .planet-pluto`, "the pale heart of Pluto's icon"), `apps/web/public/planet-picker/<id>.webp`.
- Frame themes: `components/frame/planets/uranus.ts` ("看板の円"), `components/frame/planets/pluto.ts` ("絵本の円", ring kind 'book').
- Atelier / story: `components/atelier/makers.ts` and `work.ts` (story 2026-11-25: goods to Uranus, a book to Pluto, a game to Neptune), `components/atelier/craft.test.ts` (`FLIES.goods` is `'uranus'`), after-screens for Pluto (絵本, picture book: `components/after/AfterScreens.tsx`), `components/acHome/AcStageBits.tsx` (Pluto: the big book's page turns).

## Semantic impact to check
- **Pluto = books** is everywhere in the app (library world, book frame ring, book motif in the warp disc, story "a book flies to Pluto"). A BOOK icon on Pluto matches all of it; the heart was only an astronomical nod (Tombaugh Regio), so dropping it loses nothing in the story.
- **Uranus = 3D data / craft planet** is defined by `kind: 'model3d'`, `kindJa: '3Dデータ'`, `クラフト魔法`, the 3D labs and the cube motif. A HEART icon on Uranus is a new meaning that nothing in the app expresses. Nothing defines Uranus as a "love" planet, and nothing defines Pluto as a love planet either (only the Tombaugh Regio heart on its picture). The owner should decide whether the heart stands for something (favourites / 推し?) or is only decoration, and whether the cube stays elsewhere (the warp disc motif, docs saying "Uranus 3D = a cube") or goes.
- Spots that say or draw the cube or heart and would need the same decision: `discPaint.ts` (both), `globals.css` (`.planet-pluto` pale heart on the icon), `PlanetSphere.tsx` comment, planet-picker docs (`design/spec/planet-picker.md`).

## Final owner picks (2026-12-22) and integration
- Jupiter G-J2, Mercury = Now, Venus P2, Mars P1, Saturn = Now, Uranus U-B (pastel bands ice blue / cream / pale lilac-pink, cream ring, heart), Neptune P2, Pluto lilac with a large open book tilted +20 degrees (PLUTO_BOOK_C). The Moon = M-F (pale blue-grey with small stitch crosses and cream patches; owner pick 2026-12-22; the other options are in `design/concepts/moon/planet-discs/sheets/moon-options*.png`).
- To swap the Moon: re-matte the chosen `raw/MOON_M?.webp` into `design/concepts/moon/planet-discs/app/moon.png` (`planet-disc-matte.mjs --strip=round --margin=0.09`), then `M3D_TOOLS=<sharp dir> node scripts/moonassets/planet-disc-export.mjs` (rewrites `public/ui/planets/wc/moon-*` and the dimmed ones) and re-bake the sky Moon if its colours change (`scripts/moonassets/bake-sky-textures.mjs`, `SKY_PAL.moon`).
- Files: `public/ui/planets/wc/<id>-{64,128,256}.webp` + `-dim-*` (dim = 0.49 x colour + 0.51 x paper (0.92, 0.89, 0.86), the same wash as the old pairs), `public/planets/icon-<id>.webp` (140 square), tokens in `lib/planet/memberColor.ts` (MEMBER_COLORS = the discs' representative colours), `lib/planet/planets.ts` (`paint.bands` / `wipe`, placeholder ground and disc tints for Mars, Uranus, Neptune), `lib/bluena/skyLook.ts` + `components/moon3d/skyTex.ts` (sky Moon / Jupiter / Mercury) and the re-baked `public/lab/moon/sky/*`.
- Not changed on purpose: `public/planet-picker/<id>.webp` (the painted globes; none shows a cube, and Pluto's has a castle, no heart), `lib/finds/works.ts` PLANET_COLOR (Bluena's separate vivid filter-chip colours), `@obolo/shared` PLANETS colours used by the CSS-drawn `PlanetSphere` (Uranus there is still its old colour; Pluto's CSS emblem is now a book).
- Uranus's heart is decoration for now: `planets.ts` still says Uranus = 3D data / クラフト魔法. The procedural fallback painter draws a heart as well (`?planeticon=proc`).
- Names vs colours: member colour ids are kept (saved data uses them). コーラル is now a light apricot orange (Venus) and わかば is Jupiter's olive-sage stripe; the Japanese display names may want renaming.
