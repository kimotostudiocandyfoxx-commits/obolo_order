# One look per member: profile = plaza = chat (stage 5D)

Status 2026-12-23: built, checked locally (dev:local core with the FAKE figure generator, iPhone portrait 390x844 / 360x740 / 430x932). Nothing here is released; no core or core-types change was needed.

## What the owner saw (5A video) and the root causes
| symptom | root cause |
|---|---|
| my profile figure is not my hero | the hero's robe came from a 1.5 s-timed second request (`loadMyRobe`); on a slow answer it stayed the texture's own RED for good. The 3D hero always wore the stand-in head `p2`, while the flat chat drew `e01` (a third person; the profile flow shows `e05`). Nothing linked the three. |
| tapping a friend changes who they are | 5A set the chat's figure to `standInFor(userId)` (a hash into 11 chibis) while the 3D friend wears kit head `whoOf(userId)` (a hash into 6 kit heads): two unrelated picks. The old pairing table (KIT_CHIBI) also holds two BAD pairs (p1, p7) and one pair is the player's own stand-in (e05). |
| the robe is RED first | every chibi's art is a red robe; the member colour is applied by an async recolour, and the flat figure showed the un-recoloured picture until it finished. The same for my own figure until `useCoreLooks` answered (`looks.me` was `null` = plain art). The 3D hero had the same red when `loadCoreHeads` timed out. |

## What changed
- **`lib/core/memberLook.ts`**: THE resolver `memberLookOf(userId, dto)` (`myLookOf` for me). Input = any core DTO with the look fields (own profile, public profile, ring item, chat member). Output: colour + robe style (never null once the member is known: a legacy row with no colour gets the deterministic `memberColorOf(id)`), ears / glasses overlay (face avatar), the ready 3D head, the scene figure, the paired stand-in chibi, a stable `key`. `known:false` (`pendingLook`) = nothing known yet: draw nothing.
- **One stand-in person**: `lib/moon3d/friendSource.ts` `realStandInKit/realStandInChibi` (pool = s03p, s06, s13, hijab: the good / rough pairs). The plaza's 3D friend (`friendRender`, `placement`) and the flat chat / lists (`standInFor`) use the same pick; the demo keeps `whoOf` (the pool is switched on only while the core plaza runs). My own stand-in is `STAND_IN_FIGURE` (e05) in the profile flow, the flat chat (`myFigureId`) and next to the 3D hero (`p2`).
- **Rule for generated art**: a 2D figure WITHOUT a ready 3D head is not drawn in the plaza + chat scene (the plaza could not draw it, the hand-over would flip); the scene shows the stand-in in the member colour with the saved ears / sunglasses over it. With a ready 3D head the figure is drawn in the chat and the head in the plaza (painted-in ears / glasses, no overlay). `profileFigureUrl` stays available for /me and lists.
- **No red, ever**: `FlatFigure` holds its picture hidden until the recolour of the picture shown at rest is done (or the look is `pending`), then fades in (`useRecolouredState`); `lib/core/warmLook.ts` recolours me and the first six friends while the plaza is idle, so a chat opens on ready pictures. The 3D hero / friends take their colour from the same resolver (`loadCoreHeads` now returns `meLook` and a robe for every ring friend, waits up to 8 s in core mode instead of dropping to the art's red after 1.5 s).
- **Visible proof**: the plaza prints `data-look-me` / `data-look-friend-<id>` and the chat view `data-look-me` / `data-look-friend` (the resolver's keys); the e2e compares them and samples frames for red.

## Tests
- vitest: `lib/core/memberLook.test.ts` (resolver: pending, fallback colour, tiers, same key in plaza and chat, paired pool, no bad pairs, demo untouched), updated `coreHeads` / `look` tests.
- e2e: `scripts/e2e/stage5d-look.mjs` (A = real profile flow with photo, face avatar, wolf ears, round sunglasses, sky / full, generated figure; B = animal avatar, sakura / whitish, no figure): both directions, 390 / 360 / 430, plaza -> tap -> chat -> back; the keys must equal the saved profile and each other before / after the tap and no sampled frame may show the red robe. Before the change: 11 of 27 checks, red frames in every run; after: 27 of 27.

## Still open
- A generated 2D figure alone never reaches the plaza: the 3D hero / friend wear the stand-in head until the member's 3D head exists (flag HEAD3D). Ears / sunglasses are drawn on the flat figures only (the 3D stand-in head has none).
- The sticker tray under the chat input and the hero's motion stickers are still the lab's default art (e01 faces); per-user stickers are not stored in the core.
- The hero's stand-in pair (3D `p2` = e05) was matched by eye (curly hair), like the friends' table in demoFriends.ts.
