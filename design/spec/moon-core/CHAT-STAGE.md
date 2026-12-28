# Chat as a stage (みたてのチャット): design + interactive prototype

Owner idea (approved to design and prototype): the chat is not a chat-app list of bubbles. It is a **stage** in the way a classic turn-based RPG battle is staged (inspiration for the *composition* only: the partner stands in front of you, your own back is at the bottom, a message window and a command window sit under the scene). Nothing is taken from any existing game: no assets, fonts, sounds, wording or frame shapes. The look is the Moon's own (night sky, moon ground, cream brush-painted windows, crescent marks).

Everything in this document is **new files only**: `apps/web/lib/chatstage/*`, `apps/web/components/chatstage/*`, `apps/web/app/lab/chatstage/page.tsx`, `scripts/e2e/chatstage.mjs`, this file and `chat-stage/` (evidence). The existing 2D chat (`components/moonchat/*`, `lib/moonchat/*`, `apps/core/src/chat/*`) and the 3D spike (`lib/chat3d`, `components/chat3d`, CHAT-3D.md) are read-only here. Prototype = mock data, WebAudio-synthesised stand-in sounds, **no network, no paid service, no call to any music / voice provider (¥0)**.

Related: CHAT-3D.md (mouth states, motion, shared renderer), MOON-UI.md (the Moon chat screen), ATTACHMENTS.md (pictures / videos / works in chat), MC-NOTES.md (chat server), MANA-6A.md (mana wallet, holds, settlement).

---

## 1. Verdict and the decisions this document makes

| question | answer |
|---|---|
| Is the stage a good fit for this product? | **Yes.** It gives the chat a place and a pace of its own (the partner is *there*, you speak to them), the 3D avatars finally carry the conversation (mouth, nod, dance), and the "commands" give singing and sending things a natural home. It is also fast to use: one tap for しゃべる, the keyboard opens at once, the line is on screen the same frame. |
| New view or rebuild the Moon's 2D chat? | **New view in new folders, behind a flag, old chat stays as the fallback** (owner decision, recorded here). The stage reuses the whole back end and the screen-independent logic; it does not touch `MoonChatView`. |
| Composition (revision 2, owner review) | The **conversation is a scroll area above the heads** (the upper ~54 %), as in the old chat. **Partner(s) on the LEFT, you on the RIGHT seen from behind**, both lower on the screen, turned a little towards each other. When you speak or sing the **camera swings round to the partner's side** and your avatar turns to face it, so you see yourself from the front (mouth, sticker reaction, dance); afterwards it returns. Same 3D model everywhere, one scene, one camera, one WebGL context (sections 3, 4). |
| Group chat | Partners stand in a row on the LEFT (2-4, smaller), you on the right; only the speaker's mouth moves, their name plate turns cream. |
| Song | New message kind `song` (lyrics text + audio + seconds + bpm + dance + per-line times), generated **asynchronously by the server** (ElevenLabs Music is already wired in `packages/ai`), paid in mana through the existing making flow, moderated, <= 30 s, preview before send, stock singer voices only (section 8). The prototype uses a synthesised test melody. |
| Dance | 6 dances (ゆらゆら, ステップ, はねる, ふりふり, くるくる, ぴょんぴょん) chosen **deterministically from tempo + feeling of the words** (so both phones show the same dance), driven by the beat clock and the audio level. Pure functions, unit-tested. |
| Body motion that follows words | **Started (revision 2): the sticker you pick (and the partner's sticker, or the feeling the 2D mood rules find in the text) plays a 3D look: body reaction, mouth style, small flat marks (section 5.3).** Per-phrase gestures remain phase 5. |
| Bottom UI | **The old chat's**: big mic (hold / tap), a swipeable sticker row over it, and the button row `[phone][Bluena] [MIC] [うたう] [keyboard]`. The four-command window of the first prototype is gone (section 5). |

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

### 3.1 iPhone portrait 390 x 844 (design target; 360 x 780 and 430 x 932 are the same layout scaled)
```
y 0-47     safe area (status bar)
y 47-91    header: [<] name (or group name) [sound]                       44 px, buttons 44 x 44
y 91-456   CONVERSATION (scroll area, over the sky; 54 % of the screen height down to y 456)
             newest line at the bottom, just above the heads; older lines flow up; the top edge fades
y 456-~640 the heads / shoulders of the avatars (the canvas runs under everything: bodies continue behind the UI)
             partner(s) LEFT (feet y ~597), you RIGHT, back 3/4 view (feet y ~663)
y 640-710  STICKER ROW (swipeable, 68 px)  - the old chat's carousel
y 710-798  BUTTON ROW: [phone][Bluena] [MIC 88] [うたう][keyboard]  56 px buttons, 10 px gaps, mic centred
y 798-844  home-indicator safe area (34)
```
* One WebGL canvas covers the whole stage below the header (`stageBox`: `top = safeTop + 44`, `height = h - top`); it is sized once per width and never by the keyboard. The conversation, the sticker row and the buttons are DOM over it; only the conversation and the controls take touches (the canvas area under the heads has a tap-to-skip).
* `convBottom = 0.54 h` (0.50 on iPad), the heads' tops are 10 px below it, so the lines read as sitting over the characters. The camera is a horizontal camera whose height is solved so that this is true at every size (`camHeightFor`); the distance fits the **width** of the row (`fitDistance`: partner 0.38 left of the middle, you 0.36 right, both 0.38 wide + ears).
* **Keyboard open** (`kb` / `sing` / `preview`): the bottom UI rises by the keyboard inset (`useKeyboardInset`), the conversation shrinks to what is left above it (never below 120 px); the avatars are behind the keyboard, which is why sending closes the keyboard (5.2).
* 360 x 780 / 430 x 932: the same stack scaled by width (buttons 52 px below 380 px width). **iPad 820 x 1180**: the same layout, the bottom UI capped to 620 px centred, the conversation 50 %.
* **Group** (`?scene=group`, 2-4 partners): a row on the left (scale 0.9 / 0.8 / 0.7), name plates under the feet (cream = the speaker), you on the right. While the camera is turned the plates are hidden. More than 4 partners: the 4 most recent speakers are on stage, the others a count chip (not built).
* **Conversation rows** (`Timeline.tsx`): the old chat's `BrushPlate` plates (partner: dark `rgba(24,19,56,.86)` with a grey-lilac line; yours: violet `rgba(78,64,140,.92)` with a lavender line; a take being heard: dashed). **Partner rows sit 16 px left of the centre, yours 16 px right** (a small shift, not chat-app alignment); max width 330 px; the newest row is a little larger (18 px). Group rows carry the speaker's name above the plate. Songs: a note mark + "10びょう ステップ" + the lyrics line by line while it plays. Works / pictures: a small card.
* **Scrolling** (`lib/chatstage/follow.ts`, the old chat's rules, tested): at the bottom the view follows the newest line (and the typewriter growth); **scrolled back it never moves**, a partner line that arrives is counted and a round button with the old chat's crescent mark and the count appears at the bottom right (44 px; tap = back to the newest, smooth); your own new line always returns you to the bottom. The old `きろく` overlay is **removed**: the history is this scroll area (production: `ChatApi.messages` paging when the top is reached, as the old chat's `loadOlder`).

### 3.2 Avatars: composition and the back view
* Same `loadAvatar(spec)` as for partners. Rest pose: partner(s) a little behind (z -0.2) turned 3/4 towards you (yaw +0.7..0.9); you in front (z +0.32), `yaw = -(PI - 0.5)`: **seen from behind and a little from the left**, looking towards the partner. Your avatar's `y` is solved so that its head sits 3 % below the partners' heads although it is nearer the camera (`stagePlan`). All numbers are `stagePlan()` in `lib/chatstage/layout.ts` (tested: partner left of you, you nearer, facing each other, the heads' band).
* From behind expressions are invisible, so at rest you only see body motion (a sticker picked in the row makes your avatar play its reaction once: a small preview even without the camera turn). The face is seen in the **turned** shot (3.3).

### 3.3 The camera turn (when you speak or sing)
* **Triggers** (reasons that hold the camera turned; the last one leaving sends it back): `mic` (the mic is held / latched: you see yourself listen, the mouth pulses with the words as they arrive), `speak` (your line is sent: the avatar says it, the sticker's look plays, until `max(speech seconds, look length) + 0.4 s`, 1.4-6 s), `preview` (the song preview is playing), `song` (your song is sent and plays). Sending text closes the keyboard first (the avatars are behind it) and then turns; the partner answers only after the camera is back.
* **Move** (`camAt`, `turnK`): the camera orbits your avatar from the rest shot (behind, +z) to a shot on the partner's side (`turn`, `az = direction to the partner + 0.7 rad`), the radius, height, look and fov blended, **0.7 s with a smooth ease** (`TURN_S`; measured 0.42-0.5 s in-page, section 13). Your avatar **turns to face it** (`selfYawAt`, same ease): you see yourself front 3/4 with the mouth. The partner is out of frame at the left edge (a sliver of their back is visible: it reads as "over their shoulder"; they are never in the way). The framing puts your head 2 % below the rest heads' band and your figure at 0.41 of the canvas height (cap 0.5), so it fits 390 x 844 with the mic row under the chest.
* **Skippable**: tapping the conversation or the stage ends the `speak` hold at once (the camera returns) and skips the partner's typewriter. **Reduced motion**: the camera cuts (no swing, no extra yaw) with a 0.2 s dark fade over the canvas; sticker motion is 25 %, the mouth stays shut for lines (listening still pulses are off), no spin.
* The composer stays usable throughout: nothing in the bottom UI moves during the turn; the conversation does not move either (the camera is the only thing that moves).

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
* **Sticker row** = the old chat's carousel maths (`lib/moonchat/stripSel`), the old art (`labPack('e01')`: ふつう, うれしく, おどろいて, ばんざい, とびあがり, + the two other motion stickers in the repo, はじける and くるりん; round head-and-shoulders thumbnails, 2D). What each one does in 3D is section 5.3.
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

**Decisions needed from the owner**
1. **Sending text closes the keyboard** (so the camera can show you): OK, or keep the keyboard open and skip the turn for typed lines (the turn only for the mic and songs)?
2. **The partner on the left of the frame in the turned shot** (a sliver of their back, "over their shoulder"): keep, or hide them completely (fade out during the turn)?
3. **The sticker row has 7 stickers today** (3 default + 2 samples + 2 code stickers); the 3D table also has the 8 emotion slots for received messages and for text-found feelings. Which should be in the picker for everyone? Should a sticker be allowed to carry its own 3D look (manifest) when users make stickers?
4. Singer voices: how many stock voices, and may the voice be chosen per song? (recommended: 4 styles, a small row in the preview).
5. Song price display: show the price before generating (recommended; shown at the *ready* step in the prototype, the quote should be shown before the job starts), and who pays for a song the recipient never plays? (recommended: the sender, as with any making).
6. Should a song be sent to **groups** (everyone dances; one job, one price) or 1:1 only in v1? (recommended: both, it is one message).
7. Is the "できたうた" tray (ready songs wait 24 h) wanted, or must the sender wait on the preview window?
8. Is "おとを だす / けす" in the header the right place, or should sound follow the app's global setting only?
9. Confirm the item names: ブルーナ / がぞう / どうが (the Bluena and phone buttons) and the order `[phone][Bluena][mic][うたう][keyboard]`.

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
