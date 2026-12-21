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
| Summon pad (召喚台) | a round **pad diagonally to the sofa's right** (about 33 degrees off its forward axis, just outside the cloud ring; a portrait phone pans a little right and the hero starts a little right of the centre line so the pad is in the first view) is where **the chat list lives now**. Walk onto it or tap it: the player stops, the other friends freeze, the camera comes in, and the past chats stand on the pad as small **holograms** (flat, pale blue-violet, slow bands, silver outline, no glow): the middle one is the chat to call, the neighbours stand on a shallow arc, smaller and fainter, at most 5 alive (3 in light mode). **Swipe sideways** (momentum, snaps in ~250 ms; arrow keys in the lab) to bring another to the middle; the name is under it in tiny hand-lettering, the unread **crescent mark** (never a number) above its head. Order = most recent chat first, about 12 at first and more streaming in at the end; **Bati is always the first**, groups are a small cluster of 2-3 figures. Tap the middle one (or the small よぶ button under its name) to **summon**: the hologram solidifies (~0.6 s), the others fold away, the real friend rises out of the pad (white / silver brush strokes, expanding ring marks, dabs; ~0.8 s) and the normal tap-to-chat flow starts by itself. Leaving the chat sinks the friend back into the pad. **There is no vertical list anywhere**: no search box, no 未読だけ filter (those return later as a small control on the pad if wanted). The earlier idea, a row of round face portraits at the bottom, stays behind `?picker=faces` for comparison. Flags: `?summon=0|1` (default 1), `?pad=1..9` (1 stone dish with rune ring, 2 quilted cushion with a crescent bench, 3 moon gate arch, 4 moon-phase dial that lights the chosen friend's phase, 5 open shell (5a classic scallop; `?pad=7` = 5b conch / spiral, `?pad=8` = 5c big cloud-edged clam with a crescent pearl; aliases `?pad=5a|5b|5c`) with the **shell sequence**: on よぶ the lid shuts once (0.4 s, the hologram sinks into the bowl), holds a beat (0.15 s, flat marks pulse round the seam), then opens as the brush burst plays and the real friend rises; leaving reverses it (the friend sinks, the lid shuts, then rests slightly open); light mode skips the shut; 6 sky pond with reflections; default 9 = the modelled cloud clam (Tripo multiview GLB of the owner's concept s3, `public/lab/moon/summon_shell.glb`, ~1.9k triangles, bowl + hinged lid merged into the same single stone draw; falls back to pad 8 if it does not load), all one stone mesh + the shared brush-mark draw), `?picker=holo|faces`. Code: `lib/moon3d/summon.ts` (order, carousel, state machine, tested), `components/moon3d/SummonPad.tsx` (the pad + holograms, 3 draws), `SummonPicker.tsx` (names, crescents, よぶ). The list comes from a `SummonSource` (mock now; the core's chat list later). |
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

## 6. Making things with Bati; Bluena as history and shelf (owner decision, 2026-12-20)

**Where do users make content?** Not in a separate workroom. Bati can be touched at any time and a conversation starts right there. The user may ask anything, chat, or say "make this / make that"; Bati answers with the LLM and runs the generation APIs in the background.

- Before anything that costs mana, Bati states the price and asks once ("OO mana, OK?"). No silent spending.
- What is made and the whole conversation are kept in **Bluena** (the history and shelf). Opening Bluena shows one chronological history; from any entry the user can continue that conversation with Bati.
- The crescent sofa and the dome stay the place to **view and arrange** (folders, bundles: see COLLECT-FOLDERS.md). Nothing is made there.
- Liked works can be put into the "own works" folder or any user folder; keeping rules are unchanged (DECISIONS #14 mana own-service only).
- Open items: how long chat history is kept (chat today: 400 days), limits on what Bati answers/makes (15+ users, safety), legal check before any real-face input, price display wording.

**Decided (owner, 2026-12-20): Bati and Bluena are a set.** Bluena keeps riding on its own cloud, and that cloud follows Bati (floating just behind/beside, no carrying pose needed while walking). Touch Bati = talk; touch Bluena = open history. The same pair appears on every planet; no fixed top-left Bluena icon. Bati keeps her current look (no cloud-creature redesign). A few light cloud puffs near Bati are an optional later test, not part of this decision.

**Detail design (2026-12-20): `BATI-TALK-MAKE.md`.**
- Talk and make flow, state machine, job table sketch and price rule (server computes, model never sets price).
- First release: chat + picture (+ static sticker); song next.
- Bati thread = core chat thread type `bati`; extra kinds price / progress / result / error.
- Retention proposal for Bati text: 400 days (today 88); decision pending.
- Safety for 15+ (moderation, forbidden makes, report flow) and legal items for the owner.
- UI: Moon chat look, price card above the composer, Bluena shows Bati and friend threads together.
- Phases: P1 lab prototype (no LLM, no cost) -> P2 real chat (owner approval) -> P3 real makes (approval each run) -> P4 Bluena history.

## 7. Moon chat: own-line preview (built) and history replay (stage 2, design only)
**Own-line preview (built, lab; `lib/moonchat/preview.ts`, `components/moonchat/OwnPreview.tsx`).** After you send a line with a motion sticker, the view shows YOUR figure (grounded like the friend's) playing that sticker with the line in the friend's text style for 1.0-1.8 s, then returns to the friend; the swap is a flat opaque jagged dry-brush wipe plus a 2D push-in (1.0 to 1.06). No sticker (plain mode) = nothing; a still sticker = 0.5 s text echo; reduced effects or reduced motion = a 0.8 s crossfade. Friend replies queue behind it. Tap anywhere skips ("とばす"). Setting "じぶんの見え方: する/しない", default する.

**History replay (stage 2, not built).** When the user scrolls back and rests about 0.6 s on a line, the stretch around it replays automatically in order friend / me / friend / me with the same figures and the same wipe: only the few lines visible at that moment (max 4), each side's figure plays that line's own sticker. A tap stops it and returns to the list at that position; scrolling again also stops it. Reduced effects = off (no replay). Reuse `PreviewMachine` per step with a queue of steps; the machine already supports skip and idle callbacks. Replay never marks anything read and never plays voice.

## 8. IDENTITY-PIPELINE (open item, owner decision 2026-12-21: no spend now)

In the demo a friend's plaza (3D) head is picked by a hash of its id from six kit heads and the flat chat shows a chibi from a hand-made table (`KIT_CHIBI`, lib/moon3d/friendSource.ts). They are different art sets, so
some pairs are not the same person (audit: `lib/moon3d/demoFriends.ts`, `/lab/identity-sheet`; p1 and p7 are bad pairs and are left out of the demo list `DEMO_FRIEND_IDS`; the hijab pair differs in scarf colour).
This is a demo artefact, not a design: **in production each user's 3D head, 2D chibi and sticker sets must be derived from the SAME face source record** (one identity id -> head model + chibi + sticker sets;
a head version change regenerates all three). Before the paid 300-user test this must be verified with the real pipeline (generate for real test users, compare 3D head vs chibi vs stickers per person).
Still open: the legal check for minors' faces. The `KIT_CHIBI` table and the demo hash disappear once the pipeline exists.

**Bluena layout (owner, 2026-12-21, revised):** the shelf opens at the BOTTOM and lists upward (like a chat): bottom row 「つくった もの」 (everything I made, version bundles per creation thread), then 「あつめた もの」 (others' works collected from planets), then my own rows going up; same in the seated dome browser and in the compact sheet. See COLLECT-FOLDERS.md section 0.

**Storage shown as a bag (owner, 2026-12-21):** the shelf header shows a fluffy bag that fills (`ふくろ 7わり`), no 'ストレージ' and no MB/GB in the main UI (only under `くわしく`); see COLLECT-FOLDERS.md section 0a.

**Seated planet selector (owner, 2026-12-21):** on the Moon sofa a strip of 8 planet icons (Moon = all, Jupiter, Mercury, five locked) at the bottom chooses which planet's works the dome shows (only folders that contain that planet's works), with a per-planet backdrop and a film-style title (MOON / JUPITER / MERCURY; the Japanese name tiny under it); see COLLECT-FOLDERS.md section 0b.

**Planetarium cinema (owner, 2026-12-21; the seated planet space only):** a different world from the rest of the app. Backdrops are PORTRAIT pictures (`design/concepts/moon/epic-portrait/`, GPT image 2.5, 1024x1536) used flat, cover-fit, parallax <= 6 px (landscape set for aspect >= 0.8; `?bg=2` = the other variant); no code-drawn lines anywhere (a planet without a picture is a plain dark gradient with a few dabbed stars). Thumbnails are bare circles on a soft dark feather (no white / gold rings; the compact Bluena shelf keeps its brushed rings, it is the app's own object). Tokens: `lib/bluena/planetariumTheme.ts` (near-black / indigo, warm ivory, champagne hairlines, brass; contrast >= 4.5 tested). Type: `?dometype=1` Classic cinema (Cinzel + Cormorant Garamond + Shippori Mincho, default), `2` Modern luxury (Cormorant light + Jost + Zen Old Mincho), `3` Atelier (Playfair + Noto Serif JP). Row names English first (MADE / COLLECTED, tiny tracked caps) with the Japanese under; buttons are 1 px champagne hairline circles (40 px, 44 px target); toasts one thin tracked line; the bag meter and the keep-only confirm exist only in the compact shelf (brand style).
