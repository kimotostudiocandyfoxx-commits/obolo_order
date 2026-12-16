# Bati becomes the shape-shifting partner: migration plan (2026-12-16, design only; the app is not touched yet)

Decided by the user: **Bati IS the partner.** One standard design (the Moon base form: a soft mochi slime with nub feet and the shared face). The member picks a COLOUR (palette picker, about 12 palettes) and a FAVOURITE THING, which Bati holds on an oshi-katsu uchiwa. Bati changes form per planet and carries the member. The kororin stays the Saturn story's thing; Bati's Saturn form is a kororin-like ball. Pluto: the ink-blot bird. Designs: `design/spec/planet-mini-redesign.md`, sheets in `design/style-ac/planetmini/r17`, `r18`, `r19`, `b20`.
**[USER]** marks story decisions the user has to make. Everything else is engineering.

## Where Bati lives today (code survey)
| place | today | files |
|---|---|---|
| Day 2 birth | egg, then hatch; the favourite food is said over the egg; name; card; first talk | `apps/web/lib/onboarding/day2*`, `components/bati/NewBatiSteps.tsx`, `SmallEgg.tsx`, `BatiCard.tsx` |
| Painting | an image model paints "a monster made from your favourite food" (style AC), plus faces and a stand pose per member | `apps/api/src/look/batis.ts`, `bati2.ts` (half-moon: season egg x favourite animal, 4 forms), tokens `BATI_IMAGES`, `BATI_BIRTH_IMAGES`, `BATI_AC_IMAGES`, `BATI2_*` |
| Data | up to 3 Batis per member (`users.batis_json`); the legacy columns (`batiFood`, `batiName`, `batiImageUrl`, `onboardingJson bati.faces / bati.stand`) mirror the one in the chat | `apps/api/src/db/schema.ts`, `look/batis.ts` |
| Home | bottom-right button, Moon Bati button, shelf, memories | `components/bati/BatiButton.tsx`, `MoonBatiButton.tsx`, `BatiShelf.tsx`, `BatiMemories.tsx` |
| Chat (24 h) | the buddy chat, pictures in chat, history, voice | `apps/api/src/buddy/*`, `voice`, `components/talk`, `lib/talk` |
| Magic | spell book (look edits by magic, dress-up / transform), show-look layer | `components/bati/SpellBook.tsx`, `ShowLookLayer.tsx`, `MagicMark.tsx`, `lib/bati/*` |
| Search / pictures | the Bluena search, the buddy's picture service | `buddy/bluena-search.controller.ts`, `buddy/picture.service.ts` |
| Story | Bati in story scenes, half-moon Bati2 | `lib/story`, `components/story`, `apps/api/src/half` |

## What each part needs (ordered)
1. **Final Moon base form** (in progress, `b20`): tuft chosen [USER: a split leaf tuft / a notched swirl / soft nubs; work continues with the split tuft]; 3D model; 6 expressions as ONE shared face-decal atlas drawn in code (no per-member face pictures).
2. **2D sprites from the same design** for home, chat and story: front, side, back x 6 expressions. Rendered once from the 3D model (render-to-sprite) in neutral colours; the member's palette is applied at display time by a gradient map in the web (CSS filter is not enough, so a small WebGL/canvas pass, or pre-baked per palette: 12 palettes x about 20 sprites = 240 small WebP, about 3 MB in total, 0 yen).
3. **Palette picker**: 12 palettes (incl. 2-3 gradients and a star pattern), stored as `users.bati_palette` (small id). Replaces the painting.
4. **Favourite thing + uchiwa**: the day-2 question changes from "favourite food" to "favourite thing" (a food, a sport, an animal, anything) [USER: wording]. A pre-drawn icon library of about 100 common favourites (one painting session, about 3 yen each, about 300 yen once). Matching is by keyword plus a small model call to map a free answer to a library id. Only unusual answers are generated: one sticker for about 3 yen, gated by a checker (a sticker, no text, safe). The word is drawn in code with Mochiy Pop One (OFL, `@fontsource`), never painted. Stored as `users.bati_fav` (word, icon id or url).
5. **Day 2 birth scene**: the egg hatches into the standard Bati in the member's colour (the colour is picked over the egg) [USER: whether the egg stays, and how the hatch is told]. Name and card stay.
6. **Server jobs**: retire the per-member Bati painting (`BATI_IMAGES`, birth images, faces and stand) for new members. Add the uchiwa icon job (rare). Keep `batis_json` but each entry becomes {name, palette, fav, personality}. Migrate the existing test users: keep their names and personalities, set a default palette from the old picture's main colour, and their food as the favourite.
7. **Dress-up / transform / magic looks**: transform = Bati's planet forms plus seasonal skins (gradient palettes, small accessories on the shared sockets) [USER: what "transform" means now]. Look edits by magic on the MEMBER are unchanged (they edit the member's look, not Bati).
8. **Chat**: unchanged logic; the avatar becomes the sprite with expressions (happy, surprised, sleepy...) chosen by the chat's mood tag, and the uchiwa appears on cheers. Voice unchanged.
9. **Half-moon Bati2** (season egg x favourite animal, 4 forms) [USER]: conflicts with the single standard Bati. Options: (a) Bati2 becomes a seasonal costume of Bati; (b) Bati2 stays a separate story creature. Recommended: (a).
10. **Outings (3D)**: Bati's planet forms as the vehicles (this lab); kororin-like ball on Saturn; ink-blot bird on Pluto.

## Cost per member
| | today | new |
|---|---|---|
| Bati painting + faces + stand | per member image jobs (several pictures, about 10-30 yen with retries) | 0 (shared design, palette in code) |
| favourite mark | - | 0 from the library; about 3 yen for an unusual one (about 20% of members, about 0.6 yen on average) |
| 3D outings | - | 0 for Bati (shared forms); member head about 59 yen (separate, already planned) |
One-off: 8 forms in 3D (about 58 yen each, about 460 yen), sprite render (0), icon library (about 300 yen).

## Risks
- **Story**: day 2, the half-moon Bati2 and the existing story texts describe the food monster; they need rewriting [USER].
- **Uniqueness**: one standard design for everyone. Identity rests on colour, uchiwa and name; test with members whether that feels "mine" enough.
- **Free-text favourites**: an unsafe or unclear word needs the checker; the word on the uchiwa is drawn from the member's own text, so it must be moderated (reuse `moderateText`).
- **Existing test users**: migration script and a fallback image while sprites load.
- **Resemblance to other characters** (Milcery, Poring, Luma): handled by the tuft change and the swirl/ω face; re-check with the critic after each design change.
