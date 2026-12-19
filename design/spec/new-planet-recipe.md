# New planet recipe (from the Jupiter template; 2026-12-19)

A planet = **data + player** (R-BASE-01): the same scenes read the planet's config; a planet adds data, its own art and, only where its
content needs it, its own player. Mercury is the worked example (`components/planet/reef/*`). Check every step with
`node scripts/planet-check.mjs --planet <id>` (design/spec/planet-conformance.md); "done" = no FAIL, every WARN shown to the owner,
the owner frames approved (O items). No new game rules (R-BASE-04); planet-only rules wait (R-BASE-02).

## Steps and files

- The planet's colour: `planetColor` in lib/planet/planets.ts, one of the 8 member colours (DECISIONS §5c; わかば 木星, ミント 水星, コーラル 金星, さくら 火星, たまご 土星, そら 天王星, ふじ 冥王星, るり 海王星).

1. **Config** — `apps/web/lib/planet/planets.ts` `PLANETS.<id>`: names from the owner table (DECISIONS §1), `kind`, `theme`, `ui`,
   `rider { form, friendKit, heroKeep? }`, `oshiWords` (8, one list), `sample` for timed kinds (3 s / 5 s), `world { groundTexDir, style,
   wake, door, explore, sky? }`, `showtime { background, seat }`, `seat`. Keep `caps` / `growth` as the template. Set
   `world.placeholder: false` only when the world art is in (it switches the strict checks on).
2. **Frame** — `apps/web/components/frame/planets/<id>.ts` (one file per planet, `themes.ts` gathers them): a shape no other planet uses
   (R-PLANET-05), the cream plate (R-LOOK-09), no true black. Art (frame / wing) in `public/frame/<id>/` when it has some.
3. **Characters** — the hero form is already finished (`createPlanetMini` FORMS). The plaza friends: a simplified kit in
   `apps/web/lib/trip3d/friendKits.ts` + `FRIEND_KITS` (design/spec/planet-characters.md §2: ~half a day, ¥0).
4. **World** — a style like Mercury's reef: `components/planet/<style>/` (ground recolour + paint tile, My-○○ object, the 8 oshi objects
   with their doors, wake), hooked in `MeadowCanvas` by `world.style` (Jupiter's path untouched, pixel-identical). Door painter in
   `components/meadow/oshiDoor.ts` `DOOR_PAINTERS`. Growth stages 0-8 (`growth`, myTreeGrowth for Jupiter). Images: ¥400 per planet
   cap (R-PLANET-03), ask before more.
5. **Rooms** — `components/interior/roomTheme.ts` painters for the My-○○ room and oshi rooms; the 3D frames already take the theme.
6. **Showtime** — background / seat from the config (`lib/showtime/theme.ts`, `components/showtime/seat.ts`).
7. **Player** (only if the content is not a picture) — the card sample and the enjoy player for its `kind` (planned
   `components/planet/players/`); a timed kind reads `sample`.
8. **Explore** (later, optional) — the shared sky scene in the planet's style (`world.sky { style, islands }`, the islands in
   `lib/sky/islands.ts`), lab gate `?explore=1` (design/spec/sea-explore.md); keep `explore: false` until approved.
9. **Feeds** — mock content from `lib/planet/feeds.ts` (borrowed Jupiter mocks under the planet id until `lib/planet/mock/<id>.ts`).
10. **Check and show** — `planet-check --planet <id> --screens`; phone + iPad frames of plaza, tap card, for-sale card, room, oshi room,
    Showtime (and explore) to the owner; record the rulings in `design/DECISIONS-LATEST.md` and, when a ruling is a new lesson, add it to
    `lib/planet/conformance.ts` (an automatic item) or to the O list in planet-conformance.md.
