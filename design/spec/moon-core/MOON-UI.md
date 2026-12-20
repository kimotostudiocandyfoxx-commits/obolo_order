# The Moon screen (from the owner's sketch, 2026-12-20)

Sketch files: `d37093b8-image.jpg` (final), `a335c453-image.jpg` (first). Status: design only. Server side: `CORE-DESIGN.md` §13 (chat) and §2 (plaza/work/collect). No new asset is generated per user (no new faces per user).

## 1. What the sketch shows
- Centre: a big oval = **Bati** (and, in the first sketch, **Bluena** inside the same oval). In the final sketch a red **sofa** sits at the oval's lower right.
- Small blue pills scattered below the centre = **ダチ** (friends) walking around.
- Around the Moon, circles = the planets' places. Three are drawn: **マイアイランド** (left, arrow pointing left, label 「ダチだけが見える」), **マイツリー** (lower left, arrow lower-left: 「そのまま木星へ」, label ダチだけが見える), **マイレコード** (below, arrow down: 「そのまま土星へ」, label ダチだけが見える). Unlabelled circles are other planets (top, upper left, upper right, right, lower right).
  Note: the sketch puts マイアイランド on the left and マイツリー lower-left; with the owner's brief this fixes Jupiter lower-left, Mercury left, Saturn down (paused, not shown). The remaining directions are decided when each planet resumes (DECISIONS #18).

## 2. The Moon, as a place
| Part | Behaviour |
|---|---|
| Centre | big Bati + Bluena (the shelf of kept things, with a 「作りかけ」 folder: drafts and anything only I see) |
| ダチ walking | each friend is a small figure walking around the centre. **Distance from the centre = how recently you last chatted**: near = within 7 days, mid = within 30 days, far = older. About **12 friends are drawn at a time**; more stream in as the player walks outward (cursor from `GET /v1/me/moon/friends`). Never draw all friends. |
| Unread | a small **flat speech-bubble badge with a count** over the friend's head. No glow, no emoji. Group chats appear as small clusters of heads with one badge. |
| Tap a friend | opens the chat with that friend and **resumes where it ended** (the first unread message, else the last). |
| Sofa | the sofa is for **resting / the glass dome** (the works view); it no longer holds the chat list. |
| Summon pad (召喚台) | a round **pad beside the sofa** (outside the dome, on the foot side) is where **the chat list lives now**. Walk onto it or tap it: the player stops, the other friends freeze, the camera comes in, and the past chats stand on the pad as small **holograms** (flat, pale blue-violet, slow bands, silver outline, no glow): the middle one is the chat to call, the neighbours stand on a shallow arc, smaller and fainter, at most 5 alive (3 in light mode). **Swipe sideways** (momentum, snaps in ~250 ms; arrow keys in the lab) to bring another to the middle; the name is under it in tiny hand-lettering, the unread **crescent mark** (never a number) above its head. Order = most recent chat first, about 12 at first and more streaming in at the end; **Bati is always the first**, groups are a small cluster of 2-3 figures. Tap the middle one (or the small よぶ button under its name) to **summon**: the hologram solidifies (~0.6 s), the others fold away, the real friend rises out of the pad (white / silver brush strokes, expanding ring marks, dabs; ~0.8 s) and the normal tap-to-chat flow starts by itself. Leaving the chat sinks the friend back into the pad. **There is no vertical list anywhere**: no search box, no 未読だけ filter (those return later as a small control on the pad if wanted). The earlier idea, a row of round face portraits at the bottom, stays behind `?picker=faces` for comparison. Flags: `?summon=0|1` (default 1), `?pad=1|2|3` (stone dish with rune ring / pedestal with a spinning painted crescent / cloud puff with a rising brush column; default 1), `?picker=holo|faces`. Code: `lib/moon3d/summon.ts` (order, carousel, state machine, tested), `components/moon3d/SummonPad.tsx` (the pad + holograms, 3 draws), `SummonPicker.tsx` (names, crescents, よぶ). The list comes from a `SummonSource` (mock now; the core's chat list later). |
| Planet places (My~) | each planet's My~ (マイツリー, マイアイランド, マイレコード ...) appears **one at a time**, rising from below, when the player walks toward that planet's fixed compass direction. Planets that are not released do not appear. Walking into it **flies straight to that planet's My plaza** (the existing escort/visit flight). |
| What a My~ is | a place **others can visit**: posted works only. Friends-only visibility is the ONE per-user ダチのみ switch; switching it changes all planets at once (sketch label ダチだけが見える). |
| Private things | drafts, unfinished works, things only I see live in **Bluena** (the 「作りかけ」 folder), not in a My~. |
| Making | drafts are made in the **Bati chat**; 「星へ飛ばす」 posts by kind (CORE-DESIGN `POST /works/:id/post`). Nothing is made on a planet. |

Compass (first release, two planets): Jupiter (マイツリー) lower-left; Mercury (マイアイランド) left. Saturn (マイレコード) down is reserved but the planet is paused, so it does not appear. All other directions undecided.

## 3. Chat screen
- **2D, image based.** The speaker is the existing painted 2D figure; the mouth is an overlay part (open / closed visemes), expression comes from flat effects (sweat, heart, sparkle) and body motion. No per-user face generation, no emoji, no glow.
- Friends use the **per-user 2D chibi** (`apps/web/lib/user/chibi2d.ts`, spec `design/spec/chibi2d.md`: `chibi2d.webp` 512x768, thumb 256x384). It is material only and switched off (`CHIBI2D_ENABLED = false`); fallback = the front frame of the 3D head's `cards` strip (`pickChibi2d`). The Moon friend ring uses the thumb.

### 3.1 What already exists to reuse (and where)
| Need | Exists | Where | Fit |
|---|---|---|---|
| Mouth open/close from text or audio | lip sync with 8 visemes (rest, i, e, a, o, u, m, wide), text-driven or audio-driven | `apps/web/lib/rig/lipsync.ts` (+ test) | good; viewer side only, no server |
| Story mouth overlays on painted sprites | per-sprite mouth boxes | `apps/web/lib/story/sprite-mouths.json`, `sprite-layers.json`, `lib/story/motion.ts` | story cast only (KIMORIN etc.), not per user |
| Expression picked from words | rule table (blush, tears, shock, joy, smug, ...) | `apps/web/lib/story/expression.ts` | story characters; the pattern is reusable, rules must be new for users |
| Chat mood and effects | `chatFx` (mood from the line), styles, camera, poses by level 1-3 | `apps/web/lib/talk/chatFx.ts`, `chatStyle.ts`, `livePose.ts`, `chatCamera.ts`, `poseLevel.ts`, `components/dachi/ChatFx.tsx`, `ChatDock.tsx`; spec `design/spec/chat-v2.md` | the "live" mode already moves a member's 4.3-head figure with lipsync, mood faces and pose levels |
| Member poses per style (divine / manga) | painted once per look, 3 levels | `packages/shared/src/chatPoses.ts`, `lib/talk/useChatPoses.ts` | paid sticker-like sets; optional |
| Cut-in bands | ink cut-in, gold cut-in | `components/brushui/InkCutIn.tsx`, `InkGoldCutIn.tsx`, `components/meadow/cutin/*` | reuse for big moments |
| Group layout / speaker spotlight | `lib/talk/groupLayout.ts`, `speakerPush.ts`, `speakerZoom.ts` | | reuse |
| History list | `components/atelier/DachiHistory.tsx`, `historyOrder/historyPage` (`SH/dachiVoice.ts`) | | reuse the ordering; the new list adds search and unread filter |
| Moon home | `components/atelier/MoonHome.tsx` (+ `Drawers`, `RoomsList`) | | the current Moon: talk lists and Bati; replaced by the walking Moon screen |

Gaps to design later: an expression-from-words rule set for ordinary users (the story rules are character specific); mouth overlay for the per-user chibi (the live rig mouths are for the 4.3-head rig, the chibi is a flat picture: start with a flat open/closed mouth overlay placed from the head's front view, or no mouth on the chibi and keep mouth motion for the larger chat figure); the unread bubble badge art; Moon walking controls and compass; friend stream performance on iPad.

## 4. Data this screen needs from the core
`GET /v1/me/moon/friends` (ring), `GET /v1/me/threads` (the summon pad's list), thread open/read/send, unread sums, `GET /v1/me/works?posted=0` (Bluena 作りかけ), the list of released planets (client config). Nothing else.

## 5. Left to the first build (decided to be tried on the iPad, DECISIONS #11, #18)
Directions of the other planets (first release: Jupiter lower-left, Mercury left only); friends with no chat yet appear in the far ring by the date they became ダチ, 12 at a time (decided); walk controls on touch (joystick or drag); what the sofa shows for Bati chats; whether Bluena is a second tap target in the centre or part of Bati.
