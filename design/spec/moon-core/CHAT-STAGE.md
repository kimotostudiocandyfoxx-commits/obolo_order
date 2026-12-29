> **Human avatar removed (2026-12-28):** the human model, its mouth entry (`mouth.json` has the 8 animals only), the human lab options (chat3d lab, waza lab: cat / dog / koala) and the human loader branch were removed with the scrapped human avatar (PROFILE-HUMAN-3D.md). Every mention of the human below is historical; the animals are unchanged. The chat stage's scripted "me" and "yura" are now a koala and a rabbit.

# Chat as a stage (みたてのチャット): design + interactive prototype

Owner idea (approved to design and prototype): the chat is not a chat-app list of bubbles. It is a **stage** in the way a classic turn-based RPG battle is staged (inspiration for the *composition* only: the partner stands in front of you, your own back is at the bottom, a message window and a command window sit under the scene). Nothing is taken from any existing game: no assets, fonts, sounds, wording or frame shapes. The look is the Moon's own (night sky, moon ground, cream brush-painted windows, crescent marks).

Everything in this document is **new files only**: `apps/web/lib/chatstage/*`, `apps/web/components/chatstage/*`, `apps/web/app/lab/chatstage/page.tsx`, `scripts/e2e/chatstage.mjs`, this file and `chat-stage/` (evidence). The existing 2D chat (`components/moonchat/*`, `lib/moonchat/*`, `apps/core/src/chat/*`) and the 3D spike (`lib/chat3d`, `components/chat3d`, CHAT-3D.md) are read-only here. Prototype = mock data, WebAudio-synthesised stand-in sounds, **no network, no paid service, no call to any music / voice provider (¥0)**. Revision 4 adds new files `apps/web/lib/chatstage/waza/*` (+ `data/*.json`), `components/chatstage/WazaLab.tsx`, `app/lab/chatstage/waza/page.tsx`, `scripts/e2e/chatstage-waza.mjs`.

Related: CHAT-3D.md (mouth states, motion, shared renderer), MOON-UI.md (the Moon chat screen), ATTACHMENTS.md (pictures / videos / works in chat), MC-NOTES.md (chat server), MANA-6A.md (mana wallet, holds, settlement).

---

## 1. Verdict and the decisions this document makes

| question | answer |
|---|---|
| Is the stage a good fit for this product? | **Yes.** It gives the chat a place and a pace of its own (the partner is *there*, you speak to them), the 3D avatars finally carry the conversation (mouth, nod, dance), and the "commands" give singing and sending things a natural home. It is also fast to use: one tap for しゃべる, the keyboard opens at once, the line is on screen the same frame. |
| New view or rebuild the Moon's 2D chat? | **New view in new folders, behind a flag, old chat stays as the fallback** (owner decision, recorded here). The stage reuses the whole back end and the screen-independent logic; it does not touch `MoonChatView`. |
| Composition (revision 3, owner review) | The **conversation is a compact scroll area above the heads** (upper 38 % of the screen: the newest 2-3 lines, the history scrolls under them). Three states of one scene: **LISTENING** (the partner large on the LEFT, nearly frontal; you a small back view cropped at the right edge), **SPEAKING** (the camera orbits to the partner's side **and dollies in**: your avatar large from the front, the partner a sliver at the left edge), **SINGING** (the same shot a little wider so the dance fits). Smooth, <= 0.7 s, reduced motion cuts (sections 3.1-3.3). |
| Group chat | Partners stand in a row on the LEFT (2-4, smaller), you on the right; only the speaker's mouth moves, their name plate turns cream. |
| Song | New message kind `song` (lyrics text + audio + seconds + bpm + dance + per-line times), generated **asynchronously by the server** (ElevenLabs Music is already wired in `packages/ai`), paid in mana through the existing making flow, moderated, <= 30 s, preview before send, stock singer voices only (section 8). The prototype uses a synthesised test melody. |
| Dance | 6 dances (ゆらゆら, ステップ, はねる, ふりふり, くるくる, ぴょんぴょん) chosen **deterministically from tempo + feeling of the words** (so both phones show the same dance), driven by the beat clock and the audio level. Pure functions, unit-tested. | **Revision 4: the dance is no longer fixed: the six are selectable "おどる" stickers, and the singer may pick any sticker (emotion, dance, わざ) and a style; おまかせ keeps the automatic choice (section 17).**
| Body motion that follows words | **Started (revision 2): the sticker you pick (and the partner's sticker, or the feeling the 2D mood rules find in the text) plays a 3D look: body reaction, mouth style, small flat marks (section 5.3).** Per-phrase gestures remain phase 5. |
| Bottom UI | **The old chat's**: big mic (hold / tap), a swipeable sticker row over it, and the button row `[phone][Bluena] [MIC] [うたう] [keyboard]`. The four-command window of the first prototype is gone (section 5). | **Revision 4: two rows above the mic row: スタイル chips (36 px, 44 px hit; only ふつう in the product) and the sticker row (sections 14, 19).**

---

## 2. Inventory of the existing chat (what is reusable)

Legend: **R** = reuse as is (screen independent), **W** = wrap (logic is fine, the UI is the 2D screen), **N** = new for the stage / server.

### 2.1 Server (apps/core/src/chat, packages/core-types/src/chat.ts)
| piece | where | verdict |
|---|---|---|
| threads: `dm`, `group`, `bati`; retention 400 / 400 / 88 days (derived at read, purge job not scheduled) | `core-types/chat.ts`, `service.ts`, `maintenance.ts` | **R** |
| messages: kinds `text` (<= 2000 chars) / `image` / `voice` (seconds 1..180) / `work` (+ `system`); opaque `meta` <= 2048 bytes (mood, expression, marks, slot) | `SendMessageBody` (zod discriminated union), `messages` table (`kind` is a plain text column: **no DB enum to migrate**) | **R**; a new kind `song` is one more zod branch + `checkRefs` branch |
| idempotent send (Idempotency-Key, replay, 409 on a different body) | `sendMessage` | **R** (the stage sends with one key per message, as the 2D chat does) |
| rate limits: 30 messages / minute, 3000 / day, groups 10 / hour, reports 20 / day | `CHAT_LIMITS`, `rateLimit()` | **R**; a song counts as one message and additionally has its own job limit (section 8) |
| refs check: media must be the sender's own ready media of the right kind; work must be owned or shown | `checkRefs` | **R** (+ `song` -> audio media) |
| read state / unread counters / inbox rev + polling (`/threads/changes`, `pollMessages` with etag; poll delay table) | `service.ts`, `lib/core/chat/poll.ts` | **R** (the stage polls the same way; no websocket needed) |
| moderation: reports (reason + detail + alsoBlock), blocks (both sides hidden), unsend (`deleteMessage`) | `moderation.ts` | **R** (stage exposes 通報 / ブロック in the partner's name plate menu, same calls) |
| ring (friends with chats first, near / mid / far bands) and the inbox list | `ring.ts`, `GET /v1/me/threads` | **R** (chat list stays the cached-snapshot list; entering opens the stage) |
| text moderation of what is *typed* | none in the core chat (reports + blocks only) | gap, see section 8.3: lyrics are text that will be *sung*, so the song path adds a server check |
| mana: wallet with four buckets, holds, settle, refund, price rule `ceil(cost / (1 - fee) x 1.08)` in tenths; `making.ts`: `quoteMaking` -> `startMaking` (charges up front) -> `completeMaking` / `failMaking` (gives it back) | `apps/core/src/money/*`, MANA-6A.md | **R** for the song job (model row `elevenlabs-music`, units = seconds) |
| ElevenLabs: `elevenMusic` (composition plan with sung lines, USD 0.8 / min estimate), `elevenTts`, voice add / delete helpers; half-moon song H4 already makes a 20 s ElevenLabs song with `HALF_SOUND_MANA.song = 9` | `packages/ai/src/elevenlabs.ts`, `apps/api/src/half/half-sound.service.ts` (old API) | **R** as a pattern; the core needs its own thin job around `elevenMusic` |
| cast songs workflow (Runware ACE-Step, GitHub Actions `cast-songs.yml`) | `.github/workflows/cast-songs.yml` | not the right pipeline for per-message songs (batch, offline); only the cost logging idea is reusable |

### 2.2 Web (apps/web)
| piece | where | verdict |
|---|---|---|
| chat client (`ChatApi`: ring, threads, changes, openDm / openBati / createGroup, messages, pollMessages, send, deleteMessage, markRead, mute, members, report, block) with a **core** and a **mock** implementation | `lib/core/chat/chatClient.ts`, `chatMock.ts`, `types.ts` | **R** (the stage talks only to `ChatApi`) |
| ChatWorld (`api`, `friendApi`, names, ids, `real.meId`) | `lib/moonchat/world.ts` | **R** |
| image upload (redraw to JPEG <= 1600 px, sha-256, presign, PUT, complete) | `lib/core/chat/upload.ts` | **R** |
| attachment rules (4 items, image <= 10 MB, video <= 50 MB / 60 s, tray, report, save-to-Bluena, unsend policy A) | `lib/moonchat/attach.ts`, `attachMsg.ts`, `retract.ts`, `AttachBubble`, `MediaViewer` | rules **R** (the prototype already calls `checkFile`), viewers **W** |
| Bluena sheet / picker / button | `BluenaSheet`, `BluenaButton`, `lib/bluena/*` (needs the core shelf) | **W**: the stage opens the same sheet from アイテム > ブルーナ (prototype: a mock row of 3 works) |
| work cards (`CardItem`, `workCardMeta`, `readWorkCard`) | `lib/moonchat/workCard.ts`, `WorkCardView` | **R** logic, **W** view |
| expression layer: `renderPlan`, moods (12), `meta` v1 (`mood`, `slot`, `marks`), typewriter chunks, `speech.ts` dictation (`Dictation`, `Transcript`), mic mode | `lib/moonchat/adapter.ts`, `chunks.ts`, `speech.ts`, `micMode.ts`, `lib/talk/chatFx` (`moodOf`) | **R** (the stage maps `mood` -> emote and mouth; the prototype already uses `moodOf` for the dance) |
| voice (browser TTS queue per friend, Bati voice) | `lib/moonchat/voice.ts`, `VoiceSheet` (lab tuning only) | **R** if partner voices are wanted; not needed for v1 |
| keyboard inset hook | `lib/moonchat/keyboard.ts` (`useKeyboardInset`) | **R** (used as is) |
| brush frame / plate (wobbly cream outline, cached per size + seed), button art | `BrushPlate`, `brushFrame`, `ButtonArt` | **R** (every stage window is a `BrushPlate`) |
| 2D screen: `MoonChatView` (1564 lines: duo camera, stickers arc, mic hold, history rail, handover from the plaza), `Composer`, `FlatFigure`, `ThreadRail`, `BigBubble`, `TypeLine`, `OwnPreview` | `components/moonchat/*` | **not reused** (this is exactly what the stage replaces); stays as the fallback |
| 3D avatars (animals + human, mouth decal, lipsync, idle / talk / emote poses, one shared renderer) | `lib/chat3d/*`, `lib/animal3d`, `lib/human3d` | **R** (loadAvatar, SharedRenderer, Lipsync); see 4.4 for the two small seams to add when productising |

### 2.3 What the stage needs that does not exist
1. message kind `song` + job + audio (server, section 8), 2. a `song` bubble in the **old** 2D chat as a plain "うた" card (so a friend still on the 2D chat can play it: audio + lyrics, no dance), 3. a tiny `avatar.setExtra(pose)` / `setSlot` API in the productised avatar module (the prototype reaches into `root.children[0]`), 4. a `ChatStageHost` adapter (send / items / song job) over `ChatApi`.

---

## 3. Screen layouts

### 3.1 iPhone portrait 390 x 844 (design target; 360 x 780, 430 x 932 and iPad 820 x 1180 use the same rules, numbers below)
```
y 0-47     safe area (status bar)
y 47-91    header: [<] name (or group name) [sound]                       44 px, buttons 44 x 44
y 91-321   CONVERSATION (scroll area over the sky; 38 % of the screen height down to y 321): the newest 2-3 lines at the bottom, older lines flow up under them, the top edge fades
y 329-624  LISTENING: the partner stands here, head top at y 335 (ears), feet at y 624, 295 px tall (it was ~250 px); you: small back view at the right edge (head y ~ 355, cropped by the right edge)
y 662-714  STICKER ROW with names (variant v3: 52 px, see 5.4)
y 718-806  BUTTON ROW: [phone][Bluena] [MIC 88] [うたう][keyboard]  56 px buttons, 10 px gaps
y 806-844  home-indicator safe area (34)
```
**Numbers** (`COMP` and `stageBox` in `lib/chatstage/layout.ts`, all unit-tested in screen pixels):
| | 390 x 844 | 360 x 780 | 430 x 932 | 820 x 1180 |
|---|---|---|---|---|
| conversation bottom (`convBottom`) | 321 (38 %) | 296 (38 %) | 402 (the figure is capped at 330 px, the room goes to the conversation) | 540 (cap 440 px) |
| partner figure height (LISTENING) | ~295 px | ~270 | 330 | 440 |
| partner centre x | 0.32 w | 0.32 w | 0.32 w | 0.32 w |
| you at rest | head 0.09 h lower than the partner's, centre at 1.0 w (half visible), scale 0.7 | same | same | same |
| SPEAKING: your figure height / head top | 0.52 of the canvas height (~390 px) / 0.045 below the conversation | same fractions | same | same |
| SINGING: your figure height / head top | 0.40 of the canvas height (~300 px) / 0.02 below the conversation | same | same | same |
* **The conversation never covers a face**: the partner's head top (ears) starts 14 px below `convBottom`; in SPEAKING / SINGING your head top is 0.045 / 0.02 canvas heights below it (checked per viewport by the unit test and `results.json` `comp`). **The mic and the sticker row stay unobscured** (`elementFromPoint` check in every screenshot: `micFree`, `carouselFree`); the bodies continue behind the bottom UI as before.
* The conversation shows the newest lines (the live line is the lowest), **history is the same scroll area** (scroll up). With the keyboard open it shrinks to what is left above the field (never below 120 px), as before.
* One WebGL canvas covers the whole stage below the header (`stageBox`: `top = safeTop + 44`, `height = h - top`); it is sized once per width and never by the keyboard. The camera is horizontal (`stagePlan`): the partner's size is solved from `figH` (the room between the conversation and the sticker row, capped at 330 / 440 px), its x from where it should stand on the screen, you stand nearer and lower, small and at the right edge.
* **Group** (`?scene=group`, 2-4 partners): a row on the left (scale 0.85 / 0.75 / 0.65, centres 0.2-0.58 w), the feet 30 px higher so the name plates under them clear the sticker row (cream = the speaker); you at the right edge. While the camera is turned the plates are hidden.
* **Conversation rows** (`Timeline.tsx`): unchanged (old chat's `BrushPlate` plates; partner rows 16 px left of the centre, yours 16 px right; max width 330 px; the newest row a little larger). Scrolling rules (`follow.ts`) unchanged: at the bottom it follows, scrolled back it never moves, a count button returns.

### 3.2 Avatars: composition and the back view
* Same `loadAvatar(spec)` as for partners. **The partner is nearly frontal: yaw 0.30 rad (17 deg) towards you** (it was up to 0.95 rad / 54 deg; groups 0.30 / 0.28 / 0.25 / 0.23), so the face reads. You: `yaw = -(PI - 0.5)` (back 3/4, looking towards the partner), scale 0.7, z +0.2, at the right edge (cropped); your head sits 0.09 canvas heights below the partner's. All numbers: `COMP` / `stagePlan()`.
* From behind expressions are invisible, so at rest you only see body motion (a sticker picked in the row makes your avatar play its reaction once). The face is seen in the **turned** shots (3.3).

### 3.3 The camera: LISTENING, SPEAKING, SINGING
* **State value** `c` in 0..2 (`camAt`, `turnK`): 0 = LISTENING (rest), 1 = SPEAKING, 2 = SINGING. Reasons that hold the camera away from rest (the last one leaving sends it back): `mic` (held / latched: you see yourself listen, the mouth pulses with the words) and `speak` (your line is sent: the avatar says it, the sticker's look plays, 1.4-6 s) -> **1**; `preview` and `song` (your song) -> **2**. Sending text closes the keyboard first (decided, 12.1) and then turns; the partner answers only after the camera is back. While the partner speaks or sings the camera stays at 0: the partner dominates and dances large, you are the small back view.
* **Move**: the camera orbits around your avatar from the rest shot to a shot on the partner's side (azimuth = direction to the partner + 0.5 rad; groups +0.7; singing +0.58) while the **radius shrinks (the dolly-in)**, height / look / fov blended, **0.7 s with a smooth ease** (`TURN_S`; measured 0.4-0.55 s in-page, section 13); 1 -> 2 is a plain blend (the dolly out a little). Your avatar **turns to face the camera** (`selfYawAt`, same ease). The partner is a **sliver of their back at the left edge** in SPEAKING (decided, 12.2) and a wider sliver in SINGING; never in the way.
* **Framing**: SPEAKING: your figure is 0.52 of the canvas height (about 390 px on 390 x 844: head and torso large, the legs run behind the sticker row), head top 0.045 canvas heights under the conversation. SINGING: 0.40 (about 300 px) with the head 0.02 under the conversation, so the dance (hops, arms, spins) fits. At 0.52 the face is about 190 px wide on an iPhone.
* **Skippable**: tapping the conversation or the stage ends the `speak` hold at once and skips the partner's typewriter. **Reduced motion**: the camera cuts with a 0.2 s dark fade; sticker motion 25 %, mouth shut for lines, no spin.
* The composer stays usable throughout: nothing in the bottom UI moves during the turn.

### 3.4 Visual style (original, moon themed)
| item | value |
|---|---|
| sky | flat `#241c4a`, 26 star dots (cream, 55 % alpha), a far moon disc `#f4ecd2`; no gradient glow, no bloom |
| ground | flat `#cdc4e6` curved horizon at `convBottom + 70`, crater ellipses `#b1a6d4`; each figure has a flat translucent ellipse shadow in the 3D scene |
| plates | the conversation rows (3.1); the song / attach / Bluena panels are `MoonWindow` (BrushPlate, night `rgba(29,22,51,.95)`, cream line, a small crescent on the corner) |
| text | cream on night, 17 px / 1.55 in the message window, font `Kaisei Decol` -> `M PLUS Rounded 1c` (the chat's `FONT`); input fields cream with night text, 16 px (no iOS zoom on focus) |
| buttons | the old chat's painted cream blobs (`ButtonArt` `BtnArt`), the mic turns red while listening, the sticker row's chosen sticker has the red painted ring |
| motion | typewriter 55 ms / char, pause 220 ms on 、。！？, a crescent "more" mark while text is arriving; no screen shake, no flash |
| UI language | plain, short Japanese, hiragana-first: うたう, きいてみる, おくる, なおす, やめる, もどる, とりけし; labels only in aria (the buttons are icons, as in the old chat); no emoji, no "AI", no rankings |
| icons | the old chat's glyphs (mic, keyboard, phone, Bluena, plane) + a music note for うたう, drawn in SVG |

---

## 4. How the 3D stage is built

### 4.1 One scene, one camera, one context
`Stage3d` (lib/chatstage/stage3d.ts) wraps the spike's `SharedRenderer` (its renderer / scene) and renders **all figures into one visible canvas with one perspective camera** (fov 30): partners left and slightly behind, you right and nearer, rotated (3.2); the camera is `camAt(plan, k)` (the turn, 3.3); the mark sprites (5.3) are drawn over the figures in the same render. Depth testing sorts them, so your back can overlap the partner's arm (as in the screenshots) without any tile / scissor tricks. Draw calls: 1 per animal, 3 per human, +1 shadow each (cheap `CircleGeometry`). Measured in the prototype (software GL, so only the counts matter): section 13.
* The canvas has `alpha: true`; the sky and ground are an SVG behind it (cheap, resolution independent, themable per planet later).
* DPR is capped at 2 for the live canvas (as the spike recommends), MSAA stays on for the small canvases only.
* Mouth: `Avatar.lipsync.feed(level)` drives the decal; the **level source** is pluggable: the typewriter envelope (`speechLevel`, a message without audio talks too), or the song level (`levelAt` in the prototype, `analyserLevel(AnalyserNode)` of the real audio in production).

### 4.2 Typewriter + mouth
`planSpeech(text)` gives the time each character appears (55 ms, +220 ms after punctuation); the live conversation row shows `shownAt(plan, t)` characters; `speechLevel(plan, t)` is a syllable bump per character, silent on pauses and after the last character. **Tapping the conversation or the stage skips to the full text** and closes the mouth. Own lines are shown at once (no typewriter) but your avatar still "says" them (the mouth plan runs on its own clock, the camera is turned). Reduced motion: partner lines are instant too and the mouth stays closed.

### 4.3 Group
Only the speaker has `level > 0`; every other figure idles (idle breathing from the spike). The name plate of the speaker turns cream. Scripted order in the lab; in production the speaker is the sender of the message being shown, in arrival order.

### 4.4 What to add when productising (two small seams)
1. `Avatar.setPlacement({x,y,z,yaw,scale})` + `Avatar.setExtra(pose3)` (the prototype overrides `root` / `pivot` transforms after `avatar.update()` by reaching into `root.children[0]`).
2. The spike's emotes use the 2D convention for `y` (**negative = up**) but `applyPose` writes it unflipped into a y-up scene, so `hop` dips *down*. The stage flips `y` for `avatar.pose` (see `Stage3d.place`); fix it once in `applyPose`.
Baked recolour textures, species LRU and shader pre-compile (CHAT-3D.md section 4) are required before more than ~4 live figures per screen.

---

## 5. The bottom UI, the flow and the stickers

### 5.1 The bottom UI (the old chat's, brought over)
State machine (`lib/chatstage/flow.ts`, a pure reducer, tested): `voice` (home) -> `kb` | `sing` -> `preview` | `bluena` | `attach`; "back" (the header chevron) goes one step up and leaves the chat from `voice`; a send returns to `voice`.
```
[sticker row: swipe sideways, snap; the centre one is chosen]
[phone] [Bluena]   ( MIC )   [うたう] [keyboard]
```
* **Mic first** (`StageComposer.tsx`, the old chat's `micMode` machine, imported): **hold** to talk and release to send, **tap** to start and tap again to send, slide **up** to cancel (the cloud above the row), while latched a とりけし button takes the left slot. The words are `Dictation` (the old chat's `lib/moonchat/speech.ts`: the browser's own recogniser, on device, no audio stored, the old fault / advice texts). The lab uses `fakeRecognizer` (scripted takes, `?mic=fake`, the default; `?mic=real` = the browser's, `?mic=denied|unsupported` = the failure paths, which ring the keyboard button as in the old chat). Sliding sideways while holding changes the sticker (the old chat's rule).
* **Sticker row** = the old chat's carousel maths (`lib/moonchat/stripSel`), the old art (`labPack('e01')` + the two other motion stickers in the repo, named plainly: ふつう, うれしい, おどろき, ばんざい, とびあがり, はじける, くるりん (`STICKER_NAME` in `pack.ts`; the old chat's long names 'うれしく話す', 'ばんざい（見本）' are not used); round head-and-shoulders thumbnails, 2D). What each one does in 3D is section 5.3.
* **Button row**: the order the owner asked for: the **keyboard at the far right, うたう between the mic and the keyboard**; to the left of the mic the old chat's two item buttons: **phone** (picture / video from the device: the old `checkFile` rules, then a draft with おくる / やめる) and **Bluena** (works: a row of cards; the lab has 3 mock works). These two are the アイテム entry (no menu window); the **close** affordance is the header chevron. Tap targets: 52-56 px buttons, 80-88 px mic (checked in every screenshot).
* **Keyboard** (`kb`): the sticker row stays, under it `[mic][field (grows to 4 lines, the old `fieldGrow`)][send]`; Enter sends (not while composing Japanese). **Sending closes the keyboard and turns the camera** (decision 1 in section 12).
* **うたう** (`sing`): a panel over the bottom with the lyrics field (<= 100 characters, `23/100  10びょう`), やめる / きいてみる. Problems are one short line: ことばを いれてね / ながすぎるよ / リンクは うたえないよ / ばんごうは うたえないよ.

### 5.2 Flows
```
voice ── hold the mic ──> camera turns, you see yourself listen (dashed row = the words so far)
      │                    release = sent: the avatar says it with the sticker's look, the camera returns, the partner answers
      ├─ keyboard ─> kb ── おくる ──> keyboard closes, same as above
      ├─ うたう ──> sing (lyrics) ─きいてみる─> preview (checking > generating > ready | failed | short)
      │                         ready: ▶ = the camera turns, you sing / dance in front (the mock melody) ; ■ = back
      │                                なおす / おくる = the song plays with the camera turned, your lyrics scroll in the conversation, the camera returns at the end,
      │                                the partner answers and SINGS BACK (they and you dance)
      ├─ Bluena ──> works row ──> sent as a card row
      └─ phone ───> OS picker ──> draft (おくる / やめる) ──> sent as a picture / video row
```
Nothing attaches by surprise (the ATTACHMENTS.md rule: no auto-send for attachments).

### 5.3 Stickers for 3D (`lib/chatstage/sticker3d.ts`, `pack.ts`, tested)
The 2D stickers carry two things: a **sticker id** (`meta.slot`, the pack's id or one of the 8 emotion slots) and the **feeling / motion / marks** the old brain derives from the text (`lib/moonchat/adapter` `renderPlan`: `expr`, `motion`, `marks`). The 3D stage uses **the same ids and the same vocabulary**: one table maps an id to a `Look`:
`{ expr, move (the 2D motion tags + bigHop / spin / think / burst), intensity, speed, pitch / roll held through it, mouth { amp (loudness scale), hold[ {from,to,state} ] (mouth states held for a time) }, marks[], dur }`.
`reactionAt(look, t)` gives the body pose (the `extra` pose of `Stage3d`; 2D `motionAt` reused, `nod3` from chat3d reused), `mouthAt` the held mouth state + the loudness scale, `marksAt` the flat sprites with a staggered pop. **Sender**: the row's chosen id (also previewed on your back view when you pick it) plays on your avatar in the turned shot. **Receiver**: the line's `slot` (the lab scripts one per partner line) plays on the partner avatar while the text appears and the mouth follows the typewriter (`lookOfText`: no id -> the feeling and marks come from the 2D mood rules). Unknown id -> the feeling of the line -> neutral.

| sticker (old art) | id | feeling | body reaction (3D) | mouth | marks (flat sprites by the head) |
|---|---|---|---|---|---|
| ふつうに話す | `talk` (= `neutral`) | ふつう | nod (nod3, once) | loudness x1 | - |
| うれしく話す | `happy-talk` (= `happy`) | うれしい | hop (2D `hop`) x1.1, small head dip | x1.1, smile held 1.0-1.8 s | sparkle |
| おどろいて話す | `surprised-talk` (= `surprised`) | おどろき | jolt (2D `jolt`) x1.2, head back 0.1 rad | x1.2, wide held 0-0.9 s | lines |
| ばんざい (sample) | `banzai` | うれしい | big hop 0.16 (squash + stretch), roll wobble x1.2 | x1.2, wide 0.2-1.4 s then smile | sparkle, heart |
| びっくり飛び上がり (sample) | `jump` | おどろき | jolt x1.5, head back 0.14 | x1.3, wide 0-1.0 s | lines, sweat |
| ばくはつバウンス (code) | `bounce-burst` | うれしい | burst: 0.36 s hops with a squash wobble, speed x1.2 | x1.2, smile 0-1.2 s | sparkle |
| spin-pop (code) | `spin-pop` | うれしい | a full turn of the body (yaw 2 PI, no turn when reduced) + a small hop | x1.1, smile 0.2-1.0 s | sparkle, heart |
| (emotion slot) | `laugh` | わらい | shake (2D `shake`) x1.2, speed x1.1, head back 0.05 | x1.3, wide bursts at 0-0.5 and 0.9-1.3 s | sparkle |
| | `sad` | かなしい | droop (2D `droop`), head down 0.12 | x0.6 | sweat |
| | `angry` | おこり | tremble (2D `tremble`) x1.3, head down 0.06 | x1.1 | anger |
| | `shy` | はずかしい | shrink (2D `shrink`), roll 0.06, head down 0.08 | x0.7, small held 0-0.6 s | blush, sweat |
| | `thinking` | うーん | head turn -0.2 rad, roll 0.1 (the chat3d "thinking") | x0.8, small held 0.4-1.5 s | - |
The marks are the old chat's `MarkKind`s (`heart, sweat, lines, anger, sparkle, tears, blush`) drawn once on small canvases (`lib/chatstage/marks.ts`: cream / ink outline, flat colours, **no glow, no blur, no emoji**) as billboarded sprites beside the head on the **screen's** side (the camera's right vector, so they stay by the head in both shots), staggered 0.12 s, popping in with a small overshoot, leaving 0.3 s before the look ends; drawn over the figures (`depthTest` off). `tears` is used by the text rules (`moved`); `heart` by banzai / spin-pop. With reduced motion the pose is 25 %, the spin is dropped, the marks still show.

### 5.4 Sticker names (owner review 3: the round icons alone are hard to read)
The names are short, plain hiragana (2-5 characters): `talk` ふつう, `happy-talk` うれしい, `surprised-talk` おどろき, `banzai` ばんざい, `jump` とびあがり, `bounce-burst` はじける, `spin-pop` くるりん; the emotion slots (not in the picker today, but named for any picker that lists them): `laugh` わらい, `sad` かなしい, `angry` おこる, `shy` はずかしい, `thinking` うーん. Three variants of the same swipe carousel (same maths, same ids; hit areas >= 44 px: v1 54 x 78, v2 54 x 68, v3 chips 93-119 x 44), switchable in the lab with `?stickerlabel=v1|v2|v3`; screenshots `chat-stage/390x844/s-label-v1|v2|v3.png` (and the same at 360 / 430 / 820):
| | v1 caption under each icon | v2 dial: the chosen name above the row | v3 chips: icon + name |
|---|---|---|---|
| look | the round icons as before; 11-12 px caption (cream, thin night outline) under the centre icon and its two neighbours | icons only; a small night pill (14 px bold cream) above the row names the chosen one | pill chips (44 px tall): a 30 px round icon + the name (13 px bold); the chosen chip is night with the red painted ring, the others cream |
| row height | 88 px (+20) | 92 px (+24) | **52 px (-16)**: gives the avatars 16 px more |
| names readable without swiping | 3 (the outer icons have none) | 1 | 3 (the next one is cut by the edge fade) |
| legibility | smallest text (11-12 px) on a changing background (the ground, a coat): the outline helps, still the weakest | good: one clear label, high contrast | **best**: 13 px bold on a solid chip, dark on cream / cream on night; the same words and the same colours as the buttons |
| size / space | costs 20 px | costs 24 px | saves 16 px |
| keeps the round-icon carousel look | yes | yes | no (a row of chips; the faces are 30 px) |
**Recommendation: v3 (chips)**: it is the most legible at the smallest height and the cheapest in space; it also reads as buttons, which is what the owner found missing. v2 is the runner-up if the round faces matter more than the words (it names only the chosen sticker, like a camera dial). v1 is the least readable. v3 is the default; `?stickerlabel=v1|v2` for the others. The row height is the variant's (`LABEL_H`), so the stage numbers above follow it (v3 numbers shown; v1 / v2 push the bottom UI up by 20 / 24 px and the partner is that much smaller).

## 6. History (replaces the きろく window)
The conversation area **is** the history (3.1): scroll up for the past, 30+ lines tested (the lab's `?hist=40`). It needs no data beyond the existing message list (`ChatApi.messages` paging, newest at the bottom, load older when the top is reached, exactly the old chat's `loadOlder`). Failed sends show a retry on their row (as in the old chat; not built in the prototype).

## 7. Speed rules, keyboard, safe area, accessibility, sound
* **Sending <= 1 s**: the line is committed to the conversation in the same React commit as the tap (measured in the prototype with the software renderer running: section 13), the server call is made in parallel with the optimistic entry (the 2D chat already does this with `sendKeyOf`), failure shows a retry on the entry in the log and a short line in the message window. **Skippable**: tap = skip the typewriter and end the camera turn; tapping the stage during a sent song stops it (とばす).
* **No keyboard jump**: the stage canvas is **sized once per width** from the layout viewport and is never resized by the keyboard (`maxH` per width in `ChatStage`); the bottom panel is lifted by the keyboard inset (`useKeyboardInset`, `visualViewport`), covers the lower part of the unchanged scene, and the conversation shrinks to what is left above it (`convH`) while the field is focused. Verified by script: canvas rect before / after the simulated keyboard is identical (section 13). **Not verified**: a real iOS keyboard (needs a device pass; see risks).
* **Safe area**: header sits at `env(safe-area-inset-top)`, the panel pads `env(safe-area-inset-bottom)` (the lab takes `safeTop` / `safeBottom` query values to simulate 47 / 34 px).
* **Accessibility**: every control is a real `<button>` / `textarea`, >= 44 px (checked in every screenshot by the script), `aria-label`s in Japanese, the conversation rows are plain text (the live typewriter row is a normal element; a polite live region for the newest line is still to add), text contrast cream on night (> 12:1), lavender on night for secondary text (about 8:1); colour is never the only signal (the speaker is also named on the frame).
* **Reduced motion** (`prefers-reduced-motion`, or the app's own "ひかえめ" setting): partner text appears at once, the mouth stays closed, dances shrink to a small sway (`dancePose(..., reduced)`: roll <= 0.04 rad, no hop), sticker looks are 25 % (no spin), the camera cuts with a short fade (3.3), no spinner rotation, no panel slide.
* **Sound**: header toggle (default on, after the first tap: iOS needs a gesture). Prototype sounds are synthesised stand-ins: a soft syllable blip per shown character, a tick on commands / send, the mock melody. Production: send / receive ticks from the existing SFX set (`public/sfx`), the real song audio, no partner TTS in v1. Muted = no audio objects are created. The ringer switch is respected by using a media-session-compatible `<audio>` for songs in production.

---

## 8. うたう (the song) end to end

### 8.1 Flow
1. **Type**: lyrics <= 100 characters (<= 30 s). Client pre-check (`checkLyrics`): empty / too long / link / phone-number-like. This is convenience only.
2. **Preview (きいてみる)**: the server **moderates the lyrics first** (state `checking`, ~0.5 s), then starts the job (`generating`, "うたを つくっているよ", 10-30 s in production; 1.3 s in the mock). Result states: `ready` (▶ listen, なおす, おくる, the price in mana and the balance), `failed` (こんでいるよ / うまくいかなかったよ + もういちど, nothing charged), `failed: flagged` (この ことばは うたえないよ, no retry button), `short` (マナが たりないよ, need / have, もどる; **no job is started**).
3. **Send (おくる)**: the already-generated audio is attached to a `song` message (the preview *is* the sent audio; the sender is never charged twice and never sends something they did not hear).
4. **Recipient**: the message window shows the lyric line by line (times from the message), the singer's mouth follows the audio level, **both avatars dance** (the same dance on both phones: it is derived from `bpm` + `mood` in the message), あなた's dance is bigger because you are seen from behind. とばす stops it. After the song, the partner's answer comes as usual (the lab scripts a reply song to show the receive side).

### 8.2 Message and data model (proposal)
```ts
// core-types/chat.ts: one more branch of SendMessageBody; 'song' added to the DTO kinds (the DB column is plain text)
z.object({ kind: z.literal('song'), jobId: z.guid(), text: textField /* the lyrics, <= 100 chars */, meta: metaField.optional() })
// the server fills: mediaId (the job's audio, kind 'audio'), seconds (<= 30), meta.song = { v:1, bpm, mood, dance, lines:[[t0,t1],...] } (< 2048 bytes: 8 lines ~ 200 bytes)
```
* The job (`song_jobs`: id, owner, lyrics, state `queued|generating|ready|failed`, media id, seconds, bpm, price tenths, making job id, created) is created by `POST /v1/me/songs {lyrics, voice}` (idempotency key) and read by polling `GET /v1/me/songs/:id` (the same poll helper as messages). The message references the finished job: `checkRefs` verifies owner + `ready` + not already sent.
* Backward compatibility: an old client that does not know `song` gets `kind:'song'` with `text` (the lyrics) and `media` (audio) in the DTO; the old 2D chat renders it as a small "うた" card with a play button (audio + lyrics, no dance). Alternative with **zero** server migration: send `kind:'voice'` (+ `meta.song`) so every client plays it as a voice message; rejected as the main route because it hides the lyrics / moderation intent, but it is the fallback if the schema change must wait.
* Retention / deletion / unsend / report: identical to a voice message (the audio is an ordinary `media` row owned by the sender; unsend deletes the message and the media).

### 8.3 Generation, cost, safety
* **Engine**: ElevenLabs Music via `packages/ai` `elevenMusic` (composition plan with the sung lines; estimate USD 0.8 / min -> a 20 s song is about 27 yen at the estimate, the exact rate comes from the invoice per MANA-6A "actual cost x 1.08"). *A cappella* = the plan's global styles ask for "a cappella, solo vocal, no instruments" and `avoid` lists drums / guitar / synth; to be verified on a real generation (not done here: ¥0). Fallback engines already in the repo: Runware ACE-Step (`music.client`, `runware-music`) with vocal / instrumental split.
* **Voices**: **stock singer voices only** (a short list: 4-6 styles the server maps to plan styles / ElevenLabs library voice ids); the singer is chosen with a small row in the preview (not built in the prototype). **No voice cloning, no "sing like <person>"**: the lyrics prompt is checked for real-person names and the plan is built by the server (the user never writes the plan / style text). The member's own seed voice (half-moon IVC) is **not** used for songs.
* **Moderation**: the lyrics text goes through the existing `moderateText` (`@obolo/ai`, as `song.service.ts` already does with `CONTENT_FLAGGED`) before any paid call; plus the client pre-check; plus the normal report / unsend on the message. A flagged text never reaches the provider.
* **Cost / mana**: `quoteMaking(model 'elevenlabs-music', units = seconds)` -> price card in the preview (`マナ 2.0 / 12.0`), `startMaking` charges up front (monthly -> gem buckets, idempotent on the job key), `failMaking` gives it back (a failed generation costs nothing), `completeMaking` records the real cost for the 8 % audit. Mock price in the prototype: 0.2 mana per second (not a real number).
* **Limits**: <= 30 s and <= 100 characters per song; 6 songs / hour / user and 3 concurrent jobs (so a loop cannot burn mana); the normal message rate limit also applies to the send.
* **Async**: the job survives leaving the screen (the preview window is only a view of the job; a ready song waits in a "できたうた" tray in アイテム, 24 h, then is deleted and the hold is settled).

### 8.4 Dance system (`lib/chatstage/song.ts`, tested)
| dance | chosen when | motion (all bounded; model units, 1.0 = figure height) |
|---|---|---|
| ゆらゆら `sway` | bpm < 88, or feeling = moved / fail | x +- 0.05, roll +- 0.08, yaw +- 0.1, one cycle per 2 beats |
| ステップ `step` | bpm 88-104 | x +- 0.07 over 4 beats, small hop 0.018 each beat, roll +- 0.06 |
| はねる `bounce` | bpm 104-118 (or laugh / surprise < 120) | hop 0.07 on each beat with squash and stretch |
| ふりふり `wave` | bpm 118-134 (or celebrate / magic < 112) | roll +- 0.16 following the level, pitch +- 0.07, x +- 0.04 |
| くるくる `spin` | celebrate / magic at bpm >= 112 | a full turn (yaw 2 PI) every second bar, small hop |
| ぴょんぴょん `pop` | bpm >= 134 (or laugh / surprise >= 120) | hop 0.1 on each beat, alternating roll +- 0.1 |

Inputs: `bpm` and `mood` (from `moodOf(lyrics)`, the same function the 2D chat uses for its effects), the **beat clock** `beatAt(plan, t)` (phase 0..1 per beat) and the **audio level** 0..1 (`levelAt` in the mock; `analyserLevel` of the real audio in production). The beat clock is derived from `bpm` in the message, not detected from audio, so it is exact and costs nothing; the level only scales the energy. Partners dance with a 0.12 s stagger each and alternate direction; the singer's mouth follows the level. Plan generation (`planSong`) is deterministic (hash of the lyrics seeds the melody), so previews and the sent song agree.

---

## 9. アイテム and Bluena
* The items (the Bluena and phone buttons of the row, 5.1): ブルーナ (works: art / songs / bundles from the member's shelf, 1 to 4 cards, sent as `work` messages exactly as today), がぞう (image <= 10 MB, redrawn to JPEG <= 1600 px, `image` message), どうが (<= 60 s / 50 MB, as in ATTACHMENTS.md; the core's video route is still the open item there), later: できたうた (ready songs). Items sent appear as one row in the conversation.
* The receive side keeps its two actions from ATTACHMENTS.md (open; ブルーナにしまう) on the conversation row; a received item is a card row (tap opens the viewer). Not built in the prototype.
* Bluena stays the source of truth for works; the stage never copies them.

## 10. Migration plan
1. **Flag**: `?stage=1` (stored in `localStorage` as `obolo.stage`, like `?core=`), plus a settings switch "あたらしい チャット". Default off. The Moon's chat entry (the place that mounts `MoonChatView`) picks `ChatStage` when the flag is on and falls back to `MoonChatView` if WebGL is unavailable / context is lost twice / the 3D assets fail (the stage must never be a dead end).
2. **Parallel**: both views use the same `ChatApi`, `poll`, upload and attachments; neither knows the other. Server changes (`song` kind, jobs) are additive.
3. **Stable criteria** to make the stage the default: real-device pass (iPhone SE / 15, iPad, a low-end Android: frame time of the stage with 1 and 4 partners, memory, lock / unlock context loss), the keyboard on a real iOS device, 2 weeks of the owner's own use, the song flow on real audio.
4. **Cleanup list** when the stage is the default (nothing is deleted before): `MoonChatView` + `Composer` + `FlatFigure` + `ThreadRail` + `BigBubble` + `TypeLine` + `OwnPreview` + duo / handover code (`lib/moonchat/duo.ts`, `facing`, `reveal*`, `flap`, `motionPlayer` if unused), the per-sticker 2D picture packs and `labPack` assets, `components/moon3d` chat hand-over phases in `lib/moon3d/chatFlow.ts` / `stateMachine.ts`; keep `adapter`, `chunks`, `attach*`, `workCard`, `speech`, `keyboard`, `poll`, `upload`.
5. Productise `lib/chat3d` -> `lib/avatar3d` (CHAT-3D.md step 2) **before** the flag goes to anyone but the owner: the stage's `Stage3d` then becomes a thin layer over it.

## 11. Phases and estimates (one engineer + the owner for feel)
| phase | content | estimate |
|---|---|---|
| 0 (done) | this document, prototype, unit tests, evidence | - |
| 1 | Stage for real chats behind `?stage=1`: ChatApi wiring (1:1 and group), polling, messages / image / work send, log from real paging, unread / read marks, block / report menu, fallback to the 2D chat, productised avatar seams | 6-8 days |
| 2 | Real-device pass + fixes (keyboard, safe area, perf budget, context loss), iPad landscape layout, reduced motion polish | 3-4 days (needs a device) |
| 3 | Song: core-types + migration-free `song` kind, `song_jobs`, moderation + making flow + ElevenLabs job (flag off, test key), polling, preview / send UI on real audio, old-chat "うた" card | 6-8 days |
| 4 | Dance polish on real audio (analyser level, offsets, 2 more dances if wanted), partner emotes from `meta.mood`, stickers -> emotes | 3-4 days |
| 5 | Word-synced body motion (phase 2 of the owner's wish): per-character / per-phrase gesture tags, pointing / nod / surprise on keywords, head turns towards the speaker in groups | 5-7 days |
| 6 | Make default + cleanup list | 2-3 days |
Total to a usable stage with songs: about 4-5 weeks of focused work, of which the stage without songs (phases 1-2) is the first 2 weeks.

## 12. Risks and open questions
**Risks**
* **Real-device performance is unmeasured** (same as CHAT-3D.md): the stage is one live canvas at 390 x 563 css px, dsf <= 2, up to 4 live figures + the self figure; the human shader (OKLab recolour) is the expensive part. Mitigations in the spike doc (baked recolour textures, species LRU). A group of 4 humans + self (5 humans) is the worst case and must be measured first.
* **iOS keyboard** and `visualViewport` behaviour on a real iPhone (floating / split keyboards do not resize the viewport). The design avoids resizing anything, but it is unverified on a device.
* **ElevenLabs Music output**: "a cappella" and a 30 s hard cap are not guaranteed by the API (it can add instruments or run long): the server must trim / re-request and the price must be capped (settle at min(actual x 1.08, max) like the avatar billing). Japanese lyric pronunciation quality is untested here (¥0 rule).
* **Moderation of sung text** is stricter than chat text (it will be *voiced* in a pleasant voice): use the stricter classifier threshold and log flagged attempts.
* **Back-view of a human with a hood / hijab / long hair** is a different silhouette; check each look (the prototype shows one human and one dog-eared head).
* The 2D chat's expressive layer is carried over **in part** (revision 2): the sticker id, the feeling and the marks (sweat, hearts, ...) drive the 3D look (5.3); the manga text effects, mood backdrops and cut-ins are not.
* **Sticker art is 2D only** (the picker thumbnails). Users' own sticker packs map by their `emotion` (the adapter's fallback chain); a new pack id with no entry in the 3D table falls back to its emotion's look, so nothing breaks, but a brand-new sticker has no special 3D motion until a row is added to `lib/chatstage/sticker3d.ts` (or the pack carries its own 3D look in its manifest: proposed).
* **The camera turn hides the keyboard flow**: the avatars are behind the iOS keyboard, so a text send closes the keyboard (the owner's wish to see yourself talk wins over typing several lines in a row). If that is too annoying, the alternative is a picture-in-picture of your face above the field (not built).
* WebGL unavailable / context lost -> fallback to the 2D chat (must be built in phase 1).

**Decided by the owner (revision 3)** - all recommended answers approved:
1. **Sending text closes the keyboard** so the camera can show you. (decided 12.1)
2. **A sliver of the partner's back stays at the left edge** in the turned shot. (decided 12.2)
3. **The 7 stickers for everyone** (+ the emotion-slot reactions); user-made stickers with their own 3D look: later.
4. **Singer voices: 4 stock voices, chosen per song** (a small row in the preview).
5. **The price is shown before generating; the sender pays.**
6. **Songs go to groups from v1** (one job, one price).
7. **No 'できたうた' tray**: the sender waits in the preview.
8. **Sound follows the app's global setting** (the header toggle is a lab tool).
9. **Button order `[phone][Bluena][mic][うたう][keyboard]`; item names ブルーナ / がぞう / どうが.**

**Still open (revision 3)**
* Which sticker-name variant: v3 recommended (5.4); the owner compares with `?stickerlabel=`.
* How large SPEAKING should be (0.52 canvas height now): `COMP.speakFig`; and how much of the partner's sliver (`COMP.swing`).
* Real-device feel of the 0.7 s dolly (software GL only here).

## 13. The prototype (`/lab/chatstage`)
Run: from `apps/web`, `pnpm dev`, open `/lab/chatstage` on an iPhone / iPad (touch) or a desktop browser at phone size. Query: `?scene=group`, `?outcome=ok|fail|short|flagged` (what the mock song job returns), `?mic=fake|real|denied|unsupported` (default `fake`: a scripted recogniser "hears" three takes in turn; `real` = the browser's), `?hist=40` (40 older lines to scroll back through), `?kb=291` (simulate a keyboard of that height), `?reduced=1`, `?sound=0`, `?bar=0` (hide the lab bar), `?safe=0` (no simulated notch). Everything is scripted; nothing leaves the page, no paid service (¥0; the song is a synthesised melody). `?variant=` is gone (the composition is one: partner left, you right).

Scenes (all reachable by tapping, no hidden steps):
* **a. 1:1 stage**: the partner (left) greets with the conversation above their head, typewriter, mouth, their sticker's look (the cat's `happy-talk` hop + sparkle); you (right) from behind.
* **b. Mic**: hold the mic (the lab's recogniser types the words into a dashed row) -> **the camera swings to the partner's side, you see yourself listening** -> release = sent -> your avatar says it with the chosen sticker, the camera returns -> the partner answers (with a look of their own).
* **c. Stickers**: swipe the row; the avatar on screen previews the look; send by keyboard (`[keyboard]` -> field -> send closes the keyboard and turns the camera: the bang-zai hop with sparkle + heart, the jump with lines + sweat).
* **d. Items**: the Bluena button (3 mock works), the phone button (the real file picker, a small test picture in the script), draft with おくる / やめる.
* **e. うたう**: the sing button -> lyrics -> きいてみる -> checking -> generating (spinner) -> ready; **▶ = the camera turns and you sing / dance in front** (mock melody), ■ = it returns; おくる = the song plays with the camera turned, the lyrics run in the conversation, it returns at the end; the partner answers and **sings back** (you and they dance). Failure states by `?outcome=`.
* **f. Group**: 3 partners on the left, you on the right; the mic turn works the same.
* **g. History**: 40 lines; scroll back; a partner line arriving while scrolled back does not move the view and shows the count button; tapping it returns smoothly.
* **i. Keyboard simulation**, **j. reduced motion** (the camera cuts, short fade).

Evidence: `design/spec/moon-core/chat-stage/<viewport>/*.jpg` (**iPhone portrait 390 x 844 dsf 3 first**; then 360 x 780, 430 x 932 and iPad 820 x 1180, dsf 2), `chat-stage/results.json` (tap-size / overflow / keyboard / camera timing / history checks), `chat-stage/flow-390x844.mp4` (the full flow, 71 s, no audio track: the browser recorder has no sound), `chat-stage/dance-sheet-6.jpg` (6 dances, unchanged from the first prototype). Frames: `a` stage, `b` mic (`b1` listening from the front, `b1b` the words, `b2` sent, `b3` returned, `b4` the partner's reply), `c` stickers (`c1` swiped, `c2` keyboard, `c3`/`c4` your avatar in front with the look, `c5`), `d` items, `e` song (`e1` lyrics, `e3` ready, `e4` preview in front, `e5`/`e6` the sent song in front, `e7`/`e8` the partner answers and sings), `f` group, `g` history, `h` failures, `i` keyboard, `j` reduced. Test script: `node scripts/e2e/chatstage.mjs <out> <baseUrl> [viewports] [shot,video]`. Unit tests: `lib/chatstage/{song,speech,flow,layout,follow,sticker3d}.test.ts` (29 tests: lyric checks, song plan, dances, typewriter, the flow reducer, layout invariants and the camera turn, scroll-follow rules, the sticker table).

*All frame timings here are CPU-emulated GL (swiftshader). They say nothing about a real phone.*

### Measured (script `scripts/e2e/chatstage.mjs`, results in `chat-stage/results.json`)
| check | 390x844 | 360x780 | 430x932 | 820x1180 |
|---|---|---|---|---|
| tap targets (buttons, fields) < 44 px, in 39 screenshots each (the sticker row is one 68 px tall swipe strip) | 0 | 0 | 0 | 0 |
| element outside the viewport / horizontal overflow | none | none | none | none |
| canvas rect before / during the simulated keyboard (291 / 269 / 322 / 354 px) | identical | identical | identical | identical |
| conversation above the keyboard field / the field above the keyboard | yes / yes | yes / yes | yes / yes | yes / yes |
| camera turn in, mic hold -> front (in-page ms to k >= 0.99; target 700) | 542 | 418 | 357 | 787 (iPad, slowest render) |
| preview play -> front / stop -> back (ms) | 547 / 525 | 529 / 480 | 467 / 446 | 297 / 256 |
| song send -> front / song end -> back (ms) | 426 / 540 | 482 / 565 | 464 / 574 | 255 / 509 |
| reduced motion: the turn (ms; a cut) | 0 | 0 | 0 | 1 |
| history, 40 lines: a partner line while scrolled back moves the view | no (200 -> 200) | no | no | no |
| ... the count button appears / count | yes / 1 | yes / 1 | yes / 1 | yes / 1 |
| ... tap on it returns to the newest | yes | yes | yes | yes |
| sticker picked by swiping the row (to the 5th) | `jump` | `jump` | `jump` | `jump` |
| console errors (other than the missing `icon-*.png` of the dev server) | none | none | none | none |
The return after a line you said waits for the line (the avatar keeps speaking: 1.4-6 s) and then eases back in about 0.5 s; the "turn out" times of the mic path in `results.json` include that wait. Scene at idle (cat partner + human self): 6 draw calls, 23.7 k triangles, 12 textures, 6 programs (the mark sprites add one program and no more than 2 draw calls while shown). **All of this is software GL in headless Chrome: frame times and the video's low frame rate are meaningless; counts and layout checks are exact.** Not measured: a real iPhone / iPad (frame time, memory, the real iOS keyboard with `visualViewport`, the real speech recogniser), a long list on a real device.

### Check -> fix -> re-check log
Revision 1 (first prototype): see git history (log overlay, command window, back view bottom-centre).
Revision 2 (owner review):
1. First render of the new composition: your avatar was seen in profile (facing the partner). -> `yaw = -(PI - 0.5)`: back 3/4.
2. The turned camera showed your avatar in profile too. -> your avatar **turns to face the camera** during the turn (`selfYawAt`, eased with the camera); the camera orbit ends at "direction to the partner + 0.7 rad", the partner is out of frame but a sliver of their back stays (over the shoulder).
3. The partner answered while the camera was still on you (their marks showed at the screen edge). -> the partner answers only after the camera is back (`whenBack`).
4. Mark sprites sat at world offsets, so in the turned shot they floated away from the head. -> offsets along the camera's right vector.
5. In keyboard mode the dock's measured height was 6 px (absolutely positioned children), so the conversation was not shortened. -> the keyboard dock is in flow; the e2e checks conversation-above-dock and dock-above-keyboard.
6. Reduced motion: re-keying the canvas host deleted the canvas. -> a separate fade overlay.
7. Small glyphs on 44-48 px painted buttons (the old `BtnArt` sizes the glyph in a 100-unit box) -> scaled up for the keyboard row and the "new" button.
8. A tall conversation cut the last row hard at the bottom when scrolled back. -> the bottom edge fades while scrolled back.
9. The 8 x 8 test picture made an empty-looking row. -> a 160 x 100 picture in the script.

Revision 3 (owner review: labels, frontal partner, composition; evidence `chat-stage/<viewport>/k1-listening|k2-speaking|k3-singing|s-label-v1|v2|v3`, results `results.json` -> `comp`):
1. First composition: partner and you both fitted to the width, the partner 250 px; the conversation 54 %. -> the partner's size is solved from the room under a 38 % conversation (295 px at 390 x 844), you are a small back view cropped at the right edge.
2. The speaking camera showed a huge chunk of the partner at the left edge (swing 0.42) or none (0.58 / 0.7). -> 0.5 for SPEAKING (a sliver), 0.58 for SINGING, +0.2 for groups.
3. Sticker captions (v1): the chosen icon's red ring crossed the caption; v2: the ring was clipped by the row's bottom edge. -> the medal centre moved up / the row taller (v1 88 px, v2 92 px).
4. Group of 3 at the new size: name plates fell under the sticker row, the cat was half off the left edge. -> feet 30 px higher in groups, centres 0.17 / 0.36 / 0.55, scales 0.85 / 0.75 / 0.65.
5. Heads touched the live bubble (head top = conversation bottom). -> head tops 14 px (LISTENING) / 0.045 canvas heights (SPEAKING) below it; unit-tested per viewport.
Measured (software GL, in-page): turn in 0.41 / 0.41 / 0.54 / 0.49 s (390 / 360 / 430 / 820), preview / song to the SINGING shot 0.43-0.55 s, reduced motion 0 s; no element under 44 px, no overflow, the canvas does not move with the keyboard, the mic and the sticker row are never covered (`elementFromPoint`), history rules unchanged, no console errors.


---

## 14. Revision 4: three sticker kinds (感情 / スタイル / わざ)

Owner decision (approved): the chat becomes lively through **combining two simple choices**: *how you look* (スタイル) and *what you do* (感情 or わざ). Nothing in revisions 1-3 is removed; old ids and old messages keep working.

| kind | what it is | where it lives | in the product now |
|---|---|---|---|
| **感情ステッカー** (emotion) | the existing 7 (ふつう, うれしい, おどろき, ばんざい, とびあがり, はじける, くるりん) + the emotion slots; a *look* (body reaction, mouth, marks) | `lib/chatstage/sticker3d.ts` (unchanged), art = the old pack | yes |
| **ダンス** ("おどる" emotion stickers) | the six dances of `song.ts` as stickers: ゆらゆら, ステップ, はねる, ふりふり, くるくる, ぴょんぴょん (`dance-sway` ... `dance-pop`); on a text message a short dance (2.8 s), in a song a loop on the beat | `waza/catalog.ts` | yes (after the emotions in the row) |
| **わざステッカー** | a choreographed action of 0.4 .. 4 s from a script (ジャンプどげざ: jump very high, come down, land in a bow); unlimited growth over time | `waza/library.ts` + `waza/data/*.json` (section 16) | yes, 10 shipped; the row marks them with a **gold frame and a small star** (later: category tabs 感情 / わざ / 最近) |
| **スタイル** (style) | a modifier of how *your* character looks for that one message: 7頭身, ちび, でか, ちっちゃ, ふとい, ほそい, ムキムキ ... | `waza/style.ts` (section 18) | **ふつう only** (a const); the six test styles only behind `?styles=test` (production of the others waits for the profile work) |

* **Free combination**: `{style, sticker}` are two independent ids. Any style with any emotion / dance / わざ. The style row sits **above** the sticker row; both are above the mic row.
* **Per message, temporary**: the sender sees the combination in the **front-view camera turn** (the same turn as for speaking; it also turns while you *pick*, as a preview); the receiver's partner avatar plays it while the message plays (typewriter + reaction), then eases back to normal (0.1 s ease; instant with reduced motion). Nothing is stored on the profile.
* **Fallbacks (never nothing)**: an unknown sticker id (an older or a newer client) plays the emotion of `meta.slot` / the message's mood; an unknown style id, or a test style without the flag, plays ふつう (`resolveSticker`, `resolveStyle`, `playOf`; tested).
* **UI** (390 x 844, measured in `waza-results.json`): style row 44 px (36 px chips + 4 px padding = 44 px hit), sticker row 52 px (V3 chips, 44 px hit), mic row unchanged: the new stack costs **44 px** (limit ~100). To pay for it the conversation share of the screen went from 38 % to 35 % (`CONV_FRAC`); the partner's figure is ~280 px (was ~295). At 360 x 780 and 430 x 932 / 820 x 1180 the same rows fit (layout invariants in `rows.test.ts` + `layout.test.ts`). The style row scrolls sideways when it does not fit (edge fade, the chosen chip is scrolled into view); the sticker row swipes as before (mic slide steps through it as before).
* **Preview**: picking a sticker or a style turns the camera to your front for the length of the reaction (+ 0.5 s) and plays it with the chosen style, then returns; tapping the stage or the conversation ends it early (same as `speak`).

## 15. Message schema (proposal; apps/core is NOT edited in this revision)

The combination rides in the existing opaque `meta` (<= 2048 bytes) of a chat message, so **no server migration** is needed; old clients read `slot` and ignore the rest.

```ts
// lib/chatstage/waza/message.ts (buildMeta / parseMeta / playOf), shape for core-types/chat.ts
type StageMeta = {
  v: 2;
  mood?: string;      // the 2D chat's mood of the words (last fallback)
  slot?: string;      // the EMOTION id an old client plays (always set when `sticker` is: oldSlotFor(sticker))
  sticker?: string;   // emotion id | 'dance-sway'..'dance-pop' | a わざ id (a-z0-9-, 2..32)
  style?: string;     // style id; absent = ふつう (never stored)
  song?: { v: 1; bpm: number; seconds: number; dance?: string; mood?: string; lines?: [number, number][]; perf?: { sticker?: string; style?: string } };
};
```
```ts
// zod shape (ZOD_SKETCH in message.ts): unknown keys are kept (.passthrough()) for forward compatibility
z.object({ v: z.literal(2), mood: z.string().max(24).optional(), slot: z.string().max(32).optional(),
  sticker: z.string().regex(/^[a-z][a-z0-9-]{1,31}$/).optional(), style: z.string().regex(/^[a-z][a-z0-9-]{1,31}$/).optional(),
  song: z.object({ v: z.literal(1), bpm: z.number().min(60).max(200), seconds: z.number().min(1).max(30), dance: z.string().max(32).optional(),
    mood: z.string().max(24).optional(), lines: z.array(z.tuple([z.number(), z.number()])).max(12).optional(),
    perf: z.object({ sticker: z.string().optional(), style: z.string().optional() }).optional() }).optional() }).passthrough()
```
* **Where it goes**: `packages/core-types/src/chat.ts` (`metaField` stays opaque; add a `chatStageMeta` refine on `text` and `song` kinds that validates the shape above and the byte limit), `apps/core/src/chat/*` (`sendMessage` stores `meta` as is; `checkRefs` needs nothing: a sticker / style is not a media reference), `lib/core/chat/types.ts` (the DTO already carries `meta`). The server does **not** need to know the わざ list: ids are opaque strings validated by shape. A moderation rule is not needed (no free text).
* **Receiver rules** (`playOf`, tested): sticker = `meta.sticker` if this client knows it, else `meta.slot`, else the mood's emotion, else ふつう / neutral; style = `meta.style` if in this client's list, else ふつう. Songs: `song.perf` has the same two ids; `bpm` + `seconds` drive the beat clock, so **both phones play the same performance** (pure function, section 17).

## 16. わざ script spec (version 1) and the mass-production gate

A わざ is one JSON document (`WazaScript`, `waza/types.ts`); the runtime is a pure function `sampleWaza(script, t, {reduced, speed, amp}) -> { pose, mouth, marks, cam }` (`waza/sample.ts`, no three.js, no DOM) and `validateWaza(script)` (`waza/validate.ts`) is the acceptance gate. **Anything that passes the gate is safe to ship**; a generator (a text description -> JSON) only has to output this format and retry until the validator is happy.

```jsonc
{ "v": 1, "id": "jump-dogeza", "ja": "ジャンプどげざ", "dur": 3.9,          // 0.4 .. 4 s; ja <= 8 characters
  "expr": "sad",                                                         // the emotion an old client / a fallback plays
  "tracks": {                                                            // keyframes [t, value, ease?]; ease of the earlier key
    "y":         [[0,0],[0.4,0,"out"],[1.25,1.0,"in"],[2.05,0,"inOut"],[3.9,0]],
    "sy":        [[0,1],[0.4,0.72,"out"],[0.6,1.2],[2.2,0.55],[3.2,0.62,"inOut"],[3.9,1]],
    "bodyPitch": [[0,0],[1.9,0.35,"in"],[2.4,1.15,"backOut"],[3.2,1.15,"inOut"],[3.9,0]],
    "headPitch": [[0,0],[2.5,0.55,"out"],[3.2,0.55,"inOut"],[3.9,0]] },
  "mouth": [[0.6,1.5,"wide"],[2.5,3.3,"small"]],                         // [from, to, state] held mouth states
  "marks": [{"k":"dust","at":2.05,"dur":0.6,"size":1.4}],                // flat sprite props, no glow: heart sweat lines anger sparkle tears blush dust zzz star
  "sfx":   [[0.4,"boing"],[2.05,"thud"]],                                // WebAudio synth ids: whoosh thud boing sparkle pop sad ding slide tada snore gasp flutter
  "cam":   { "follow": 0.55, "zoom": [[0,1],[1.25,1.3],[3.9,1]], "orbit": [[0,0],[2.4,0.8],[3.9,0]] },   // optional camera hint
  "loop": { "beats": 4 },                                                // optional: may repeat on the beat while singing
  "finish": true }                                                       // optional: may be played again as the FINISH of a song
```
* **Channels** (all optional, units are fractions of the avatar's own height so animals and humans share the numbers; the amplitude is therefore automatically scaled by avatar height; a style's size multiplies on top): `x`, `y` (up), `sx`, `sy` (squash / stretch about the feet), `lean` (roll of the whole figure about the neck), `spin` (turn about the vertical axis), `bodyPitch` / `bodyRoll` (tip forward / sideways about the **feet**: a bow, a fall), `headPitch` (+ = down) / `headYaw` / `headRoll` (the **head only**: done in the avatar's vertex shader, section 18). Easing: `linear in out inOut backOut backIn bounceOut step`.
* **Gates** (every one has a unit test with a deliberately bad script, `waza.test.ts`): **version / id / name**; **duration 0.4 .. 4 s**; **structure** (>= 2 keys, increasing times inside 0..dur, <= 40 keys per channel, <= 160 in all, known channels / easings / marks / sfx / mouth states); **bounds** per channel (`BOUNDS`: x +-0.45 = stays on stage, y 0..1.1, sx / sy 0.4..1.5, lean +-0.8, bodyPitch / bodyRoll +-1.6, head +-0.9, camera zoom 0.8..1.6, orbit +-1.2); **rest-to-rest** (every track starts at t = 0 and ends at t = dur at rest, whole turns of `spin` count as rest, so scripts chain and the song player can cut between parts without a pop); **ground**: sampled at 240 Hz, the lowest point of the body (a stick from the feet to the head top, tipped by bodyPitch / bodyRoll, lifted by y, scaled by sy) never goes below -0.02 (a bow after the landing stays above the floor); **speed** (`MAX_RATE` per channel: catches teleports and impossible spins); **marks / sfx counts** (<= 8 each); **loop** (`beats` 2..8). Reduced motion: a quarter of the movement, no spin, no camera hint (`sampleWaza(..., {reduced:true})`, tested).
* **Camera hint** (only for the figure the camera is turned to, plus the partner at rest): `follow` = how much of the figure's jump the camera rises with, `zoom` = dolly out about the look point, `orbit` = an extra swing round the figure (a bow reads best from the side). Needed because a jump of a full body height leaves the frame otherwise.
* **Props**: marks are the old chat's flat sprites (+ `dust`, `zzz`, `star`), billboarded beside the head on the screen's side, or at the feet for `dust`; staggered pop-in, no glow.
* **Sound cues** are synthesised (`StageSound.sfx`) and silent when the app's sound setting is off.
* **Shipped (10)**: `jump-dogeza` ジャンプどげざ (jump very high, come down and land in a bow: squash, pitch forward, sink, head down, dust, camera follows + swings to the side), `spin-pose` くるくるポーズ (2 turns, a cool pose, sparkle; may finish a song), `zukkoke` ずっこけ (slip, fall sideways, stars, get up), `doya` ドヤとうじょう (step back, dash in, skid, chin-up pose, sparkle; may finish a song), `hirahira` ひらひら (leap, flutter down like a feather with a sway and a slow turn), `bikkuri` びっくりとびのき (jump back, lines + sweat, return), `guts` ガッツポーズ (three pumps, loopable, may finish a song), `nemunemu` ねむねむ (sleepy nods, yawn, zzz, wakes with a start), and two of my own: `jitabata` じたばた (a tantrum: stamping hops, anger marks; loopable) and `ojigi` ていねいおじぎ (a polite bow, blush; may finish a song).
* **Lab**: `/lab/chatstage/waza` (picker, scrubber, cat / dog / human, the test styles, reduced motion, sound, loop; the panel shows the validator verdict). `?bar=0` hides the panel. Evidence: `chat-stage/waza-sheet-cat.jpg`, `waza-sheet-human.jpg` (all 10 at 5 moments each), `style-sheet-cat.jpg`, `style-sheet-human.jpg`.

## 17. Singing with stickers (song + sticker rules)

In the song flow the dance is **not fixed**. The うたう preview, once the song is ready, shows the **same two rows over the panel**: the style row and the sticker row, which starts with **おまかせ** (= the automatic dance by tempo and mood, the default and exactly the old behaviour), then the six dances, the emotions and the わざ. While the preview plays, a change restarts it with the new choice; before it plays, a change plays the sticker once in the front-view camera.

`planPerformance(songPlan, {sticker, style})` (`waza/perform.ts`) -> a `Performance`; `performanceAt(perf, t, {level, reduced, side, amp, delay})` is a pure function of (ids, bpm, seconds, t): **the receiver sees what the sender saw** because the message carries only ids + bpm + seconds. The audio drives the beat clock (`bpm` from the message, as before) and the mouth (the singer's mouth follows the level; held mouth states of a わざ are not used while singing).

| the singer picks | what plays |
|---|---|
| おまかせ (default) / nothing | the dance chosen by tempo + mood, looping on the beat for the whole song (as before) |
| a ダンス sticker | that dance loops on the beat for the whole song |
| an emotion sticker | its reaction repeats on the beat (every 2 / 4 / 8 beats, the first that holds the whole reaction) over a light beat bounce; its marks pop at each repeat |
| a わざ (0.4 .. 4 s) | **INTRO at the start** (t = 0, normal speed; a little faster in a short song, skipped if it cannot fit); then the song's dance, faded in over 0.3 s; **optionally a FINISH** at the end when the script has `finish: true` and the song is long enough (>= 2 x the わざ + 2 s), the dance fading out before it; a **loopable** わざ (`loop.beats`) instead **repeats on the beat grid** (stretched to the bar when that is within 0.6x .. 1.7x, else played as an intro) |
| a style (any of the above) | applies **throughout** the song; it comes in with the camera turn and eases back to ふつう after |

Everyone who is not the singer dances the song's own (automatic) dance, as before; partners start 0.12 s later each. The sound cues of a わざ play at 70 % volume under the song. Camera: the singing composition of the current singing state; a わざ' camera hint (follow / zoom) applies on top. Reduced motion: small sway, a quarter-size reactions, no spin. Unit tests: `perform.test.ts` (rules above, determinism, bounds for every わざ at 84 / 112 / 150 bpm, reduced motion, sound cues).

## 18. Style morph (free, no new asset) and its limits

A style is `StyleParams {head, bodyH, bodyW, bodyD, shoulder, legW, size}` applied in the **vertex shader** of every material of the avatar (`patchStyle`: a string patch of `vec4(position, 1.0)` like the mouth decal's patch; animal3d's one material, human3d's body / hair shells / ears / hair hulls; idempotent, re-run every frame because the human rebuilds hair materials when its colour changes). The model is cut at the **neck (y = 0.58)**: the **head band** is scaled **uniformly** about the neck (so the face, the sunglasses and the mouth decal are never distorted: the decal reads the *unwarped* position) and may rotate alone (the わざ' head channels); the **body band** is scaled in height (about the feet), width and depth, the **legs** (below y = 0.2..0.38) get their own thickness, and the **shoulders** a bell-shaped extra width (the rough ムキムキ approximation); a smoothstep blend of +-0.05 joins the bands (a test checks there is no gap or tear). `size` normalises the final height (`scaleOf`): a 7頭身 is a small head on a long body *at the same height*, ちっちゃ is 0.7, でか is 1.15.

| style (test) | head | body H | body W / D | shoulders | legs | size |
|---|---|---|---|---|---|---|
| ふつう (product) | 1 | 1 | 1 / 1 | 0 | 1 | 1 |
| 7頭身 | 0.70 | 1.5 | 0.85 / 0.85 | 0 | 0.8 | 1 |
| ちび | 1.35 | 0.7 | 1.1 / 1.1 | 0 | 1 | 0.85 |
| でか | 1 | 1.1 | 1.15 / 1.15 | 0 | 1 | 1.15 |
| ちっちゃ | 1.1 | 1 | 1 / 1 | 0 | 1 | 0.7 |
| ふとい | 1 | 1 | 1.4 / 1.3 | 0 | 1.2 | 1 |
| ムキムキ | 0.88 | 1 | 1.2 / 1.15 | 0.55 | 1.2 | 1 |
| (ほそい: defined, not offered yet) | 1 | 1.08 | 0.68 / 0.75 | 0 | 0.8 | 1 |

**Limits (all clamped, `STYLE_RANGE`, tested)**: head 0.6..1.5, body height 0.6..1.6, width / depth 0.6..1.5, shoulders 0..0.8, legs 0.6..1.4, size 0.65..1.2 (so the figure stays inside the three compositions: the speaking shot frames a 1.0 figure); **feet stay on the ground** (y is only scaled about 0; a test checks y = 0 -> 0 for every style); **normals are not re-computed** (a strong non-uniform scale shades slightly off; invisible at these ranges); the **ムキムキ is a silhouette trick** (a broad robe line), not muscles (needs real geometry later); **hair / ears of the human follow the head** (checked in `style-sheet-human.jpg`); a very wide ふとい human robe can clip its own arms (not seen at the shipped values); morphs are per avatar (uniforms), so a group with four stylised figures costs nothing extra. Styles ease in / out at 9 / s (`lerpStyle`), instantly with reduced motion. The product list is the const `PRODUCT_STYLE_IDS = ['futsuu']`; `?styles=test` switches to `TEST_STYLE_IDS` in the lab only.

## 19. Revision 4: what was built, how it was checked

* New: `lib/chatstage/waza/{types,sample,validate,library,style,catalog,message,perform}.ts` + `data/*.json` (10 わざ), `lib/chatstage/rows.ts`, `components/chatstage/WazaLab.tsx`, `app/lab/chatstage/waza/page.tsx`, `scripts/e2e/chatstage-waza.mjs`. Changed (chat-stage files only): `stage3d.ts` (per-figure style, head / body-tip poses, marks with side / size, camera hint), `StageComposer.tsx` (StyleRow, PerfRows, glyph chips, gold frame + star for わざ, lilac frame for dances), `ChatStage.tsx` (sticker kinds, styles, previews, singing with stickers), `audio.ts` (`sfx`), `marks.ts` (dust, zzz, star), `layout.ts` (`styleH`, `CONV_FRAC` 0.35), `script.ts`, `ChatStageLab.tsx` (`?styles=test`). The old 2D chat and the human / animal 3D asset files are untouched; `lib/chat3d` is reused read-only.
* Unit tests (`pnpm vitest run lib/chatstage`): 82 tests: format gates (good and deliberately bad scripts), sampler continuity (<= each channel's speed limit at 120 Hz), bounds / ground for every わざ, reduced motion, style maths (feet, uniform head, neck joint, clamps, fallbacks), combination rules for songs (intro / finish / repeat / dance / emotion, determinism, every わざ x 3 tempos), message meta (build / tolerant parse / receiver fallbacks), old ids, rows and layout invariants.
* E2E (`chatstage-waza.mjs`, software GL, **iPhone portrait 390 x 844 @3x first**, then 360 x 780, 430 x 932, 820 x 1180 @2) with `chat-stage/<viewport>/w*.jpg` and `chat-stage/waza-results.json` (tap sizes, overflow, row geometry, `elementFromPoint` on the mic / rows, console errors, the sticker / style / song state at each shot). Shots (time-frozen with a test hook so a slow software renderer shows the intended moment): `w0` product style row (ふつう only), `w1` test styles + sticker row, `w2` after a real swipe, `w3` わざ chips with gold frame + star, `w4a-d` style x わざ preview in the front camera (ちび x ジャンプどげざ crouch / apex / bow; ムキムキ x くるくるポーズ), `w5a-b` keyboard with both rows, sent with でか x ドヤとうじょう, `w6a-b` **receiver's view** (the partner cat jumps and bows with the ちび style), `w7a-e` singing: rows ready (おまかせ first), くるくる + ムキムキ preview, わざ intro, the dance between, the finish, sent, `w8a-b` the partner sings back with a わざ intro and ムキムキ. Videos: `chat-stage/waza-flow-390x844.mp4` (the whole flow), `chat-stage/waza-dogeza-cat-human-390x844.mp4` (ジャンプどげざ on the cat, on the human, and the human with ちび).
* **Check -> fix -> re-check**:
  1. First render of the style morph: a single-mesh animal and the multi-part human both had to take the warp. -> one string patch at `vec4(position, 1.0)` of every ShaderMaterial, re-applied per frame (new hair materials); verified on cat and human (`style-sheet-*`).
  2. ジャンプどげざ from the front read as a lump (the body tips toward the camera). -> the camera hint gained `orbit` (swing to the side during the bow) and `zoom`.
  3. A full-height jump left the frame / hid the ground. -> `follow` (the camera rises with the figure) at 0.55 and `zoom` 1.3 so the figure still rises on screen and the shadow shows how high.
  4. In the singing preview the style chip did not move and the plate still named the automatic dance. -> `pickSongStyle` updates the shared style, the plate names the chosen sticker; the style row scrolls the chosen chip into view.
  5. The partner's わざ was played while the camera was turned (a stale preview hold): the e2e waits for the camera to return before the receiver shots.
  6. Screenshots of a slow renderer missed the moments (apex showed the bow). -> a test-only freeze hook (`__stageApi.freeze(age)`).
  7. Scrolled-out style chips counted as "outside the screen" in the check. -> clipped by their row, excluded.
* **Remaining / not done**: no real-device pass (software GL only); the わざ list is shown in one row (category tabs 感情 / わざ / 最近 are the next step once the list grows); the ムキムキ is only a silhouette; normals are not re-lit for strong styles; `apps/core` is not edited (section 15 is the proposal); sound cues are synth stand-ins (no designed SFX); the mic slide still steps through the whole 23-chip row (a long slide for a わざ; a tab filter would fix it); in a group the partners' styles are not shown at the name plates.

## 20. Revision 5: skinned avatars on the stage
Avatars are `SkinnedMesh`es with the common 27-bone rig (CHAT-3D.md section 12). What the stage does with the skeleton:
* **Idle**: the skeleton's idle clip (chest breathing, hip shift, arm and tail drift) replaces the manual bounce. Talking / listening: the head bone nods and rolls with the voice (`talk3` pitch / yaw / roll go to the head, not the whole figure).
* **Stickers** (`rigEmoteOf` in `sticker3d.ts`): hop / bigHop / burst / jolt play the rig `bounce` (ear flick, hip lift), `nod` plays `nod`; the body transforms of `reactionAt` stay on the root. The rig `wave` emote is now arm up-and-out (x -0.8, z 0.45) with the forearm waving; since the sleeve / armpit skin pass (ANIMAL-RIG.md "Sleeve skin") the sleeve follows like a wing, so a wave move plays `wave` (sheep and the still-legacy cat / dog GLBs: `bounce`).
* **Dances** (`lib/chatstage/boneDance.ts`, pure function of dance, time, beat, side; tested): three clips on top of the unchanged root `dancePose`: swing (arms against each other about x, chest twist, tail wag: sway, step), cheer (both arms up-forward on the beat, ears and tail flick: bounce, spin, pop), wave (one arm up and twisting, alternating: wave). Arms: cheer raises to -0.85 and the waving arm to -1.2 about x with z <= 0.1 (since sleeve round 5 the robe sleeve is a clean closed tube with a ball joint at the shoulder and the torso has its own closed flank shell, ANIMAL-RIG.md "Sleeve / armhole REBUILD, round 5": no hole opens in the garment when the arm rises; the torso stays put); sheep 15 % (clasped arms, no cut); `LEGACY_SLEEVE_SKIN` is empty (all GLBs rebuilt; the fox GLB gets the cut with `build.mjs` after the fox mouth cleanup lands). Reduced motion: none.
* **Waza**: unchanged (body transforms on the root, head in the vertex shader). Hook: `Actor.bones` / `Avatar.setBoneAdd`.
* Lab: `?kinds=koala,deer,sheep,wolf` sets the partners (and you as the 4th); `scripts/e2e/chatstage-skin.mjs` produces the evidence (idle, talking, emotes, waza, dances, group, video, perf); `window.__stage.skin()` reads skinned count, bone bytes and the JS update ms.

### 20.1 Numbers and checks (software GL, iPhone portrait 390 x 844 dsf 3 first; evidence in `chat-stage-skin/`)
* Unit tests: chat3d + chatstage + animal3d-rig = 170 pass (was 82 in chat3d / chatstage; new: `avatarSkin.test.ts`, `boneDance.test.ts`). `tsc` on the changed dirs: clean.
* e2e `chatstage.mjs` and `chatstage-waza.mjs` run at 390 x 844, 360 x 780, 430 x 932 (dsf 3), 820 x 1180 (dsf 2): no tap-size / overflow / outside findings (`e2e-*-390-results.json`, `-820-`); camera turn in 365 ms, out 1158 ms.
* 1:1 stage: 4 draws (2 figures + 2 shadows), 21,985 tris, bone textures 2 x 2.3 KB; group of 4 figures: 8 draws, 44,344 tris, 9.2 KB of bone textures, 4 programs. JS update of all avatars (clips, head / bone layers, poses): 0.36 ms (2 figures), 0.48 ms (4). The draw count did not change (one draw per figure); the triangle count is unchanged. Software-GL frame times (106 / 161 ms) are fragment bound and mean nothing for a device.
* List (20 messages): one skinned snapshot avatar per species, 12 unique keys, 8 memory hits, 1 draw per snapshot; room scenario 4 draws 43.9k tris (`chat3d-measure-390.json`).
* Visual parity (before = plain Mesh bind pose, after = skinned idle): sunglasses, mouth decal, recolour, looks identical in the 1:1, close-up, group and song shots (`before-after-parity.jpg`). The idle pose differs by a small breathing / hip shift.
* Bone QA (`bone-qa-*.jpg`, lab `/lab/chat3d?scenario=close&kind=X&preset=full&det=1`, `__chat3d.bone(name, [x,y,z])`): (old skin) outward arm raise opened the sleeve into a flat cape at any angle; forward raise > 0.55 showed sleeve shards. Re-checked after the sleeve skin pass: `chat-stage-sleeve/` (before / after sheets, mp4 grids, real-stage iPhone 390 shots).

* **Sleeve / armpit holes, round 5** (owner: hollows / broken triangles around the armpit on almost every character): the armhole region of the 7 free-arm animals and the fox is now generated geometry (sleeve tube + ball-joint dome + torso liner shell, `scripts/profileart/rig/armhole.mjs`, details and the hole numbers in ANIMAL-RIG.md). Checked on the real stage at iPhone 390x844 dsf 3 with the partner in front (poses rest, cheer, forward 1.3, up 2.2, side 1.2, single arm, dances bounce / wave) in `chat-stage-sleeve/round5/stage-iphone390-<animal>.jpg`; cheer is back at -0.85, the dance wave at -1.2.

* **Sleeve / torso wall, round 6**: the torso side wall now follows the robe's real flank contour (diameter grows toward the hem), cuff patches are robe / trim texels only, off-colour flank scraps are removed, the elbow blend is wider (smoother bends in the wave / salute). Details, causes and numbers: `ANIMAL-RIG.md` "Sleeve / torso WALL, round 6"; evidence `chat-stage-sleeve/round6/`.
* **Shoulder position, round 7**: the arm joint of all animals moved from [0.15, 0.57] to [0.16, 0.62] (natural shoulder at the robe yoke line); see `ANIMAL-RIG.md` "Shoulder position, round 7" and `chat-stage-sleeve/round7/`.
* **Shoulder, rounds 8 / 9**: joint per animal at the hood line (y 0.66, x = robe shoulder edge + 3 cm) with a shoulder-cap chest weight; see ANIMAL-RIG.md.
* **Material match, round 10**: smoother torso wall texture and restored sleeve fold shading from the old texels; see ANIMAL-RIG.md.
* **Robe restoration, round 11**: hood / collar and robe back restored to the original (keep line, liner width / top / texel); see ANIMAL-RIG.md.
