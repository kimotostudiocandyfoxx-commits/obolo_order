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
| Back-view self avatar | The same 3D model as everywhere, turned 180 degrees (`root.rotation.y = PI`), placed nearer the camera and lower, so only head and shoulders show above the message window. One scene, one camera, one WebGL context (section 4). |
| Group chat | Partners stand in a row (an "enemy row"); only the speaker's mouth moves, their name plate turns cream. Your back view is bottom centre. |
| Song | New message kind `song` (lyrics text + audio + seconds + bpm + dance + per-line times), generated **asynchronously by the server** (ElevenLabs Music is already wired in `packages/ai`), paid in mana through the existing making flow, moderated, <= 30 s, preview before send, stock singer voices only (section 8). The prototype uses a synthesised test melody. |
| Dance | 6 dances (ゆらゆら, ステップ, はねる, ふりふり, くるくる, ぴょんぴょん) chosen **deterministically from tempo + feeling of the words** (so both phones show the same dance), driven by the beat clock and the audio level. Pure functions, unit-tested. |
| Body motion that follows words | Phase 2 (owner agreed). Today: mouth (typewriter pace), talk sway, nod on send. |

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
y 47-91    header: [<] name (or group name) [sound] [きろく]         44 px, buttons 44 x 44
y 91-654   STAGE  (one canvas, 563 px at 390 x 844)
             partner(s): standing, feet at ~64 % of the stage height, 1.0 figure = ~300 px tall
             you: back view, bottom-left, head + shoulders (the feet are under the windows)
y 654-746  MESSAGE WINDOW  (92 px, 3 lines of 17 px; speaker's name on the frame)
y 754-818  COMMAND WINDOW  (64 px: しゃべる / うたう / アイテム / とじる, each >= 48 px tall, one crescent cursor)
y 818-844  home-indicator safe area
```
* The stage is the whole screen behind the windows; the windows float over its lower part.
* Commands are a **single row of four** (>= 72 px wide each at 360). At <= 340 px they become two rows of two. The cursor (crescent) marks the chosen command; tapping a command acts at once (no "select then confirm").
* 360 x 780 / 430 x 932: same stack, stage 489 / 625 px tall; the camera distance is computed from the aspect (`fitDistance`) so the figure always fits.
* **iPad 820 x 1180 (dsf 2), portrait**: the same layout; the windows are 112 px high and capped by the screen width (full width; a max-width of 640 px centred is a later polish). Landscape iPad / desktop: same stack with the stage taking the left 60 % and the windows in a right column is the intended variant (not built; the camera plan already takes any aspect).
* **Side-by-side variant** (`?variant=side`): partner left, you right, both turned 3/4 towards each other (you seen from the side-back). Same windows. Offered to the owner as an alternative; recommended default stays the back view (more "you speak to them", simpler to read at 390 px).
* **Group** (`?scene=group`, 2-4 partners): a row, scale 0.92 / 0.82 / 0.7 for 2 / 3 / 4 partners, name plates under the feet; the speaker's plate is cream (others night-blue) and only that mouth moves; you are bottom centre. More than 4 partners: the 4 most recent speakers are on stage, the others are a count chip "+3" in the header that opens the member list (not built).

### 3.2 Back-view self avatar: how
* Same `loadAvatar(spec)` as for partners (human or any of the 8 animals), `root.rotation.y = PI`. The mouth decal sits on the front of the head, so from behind nothing needs hiding. Tail / ears / hair / robe are the real model: a dog's ears and a cat's tail show naturally from behind.
* Placement (single partner): x -0.2, z = 0.3 x camera distance (nearer), y -0.34, scale 0.82. Group: bottom centre, y -0.68, scale 0.8. Tuned on screenshots of 390 x 844; the numbers are `stagePlan()` in `lib/chatstage/layout.ts` (unit-tested for the invariants: partner centred, self in front and turned away, group in order).
* From behind, expressions are invisible, so the **self avatar uses body motion only**: a nod (emote) on send, and a dance amplified x 1.7 (it is read from behind and is the nearest figure).

### 3.3 Visual style (original, moon themed)
| item | value |
|---|---|
| sky | flat `#241c4a`, 26 star dots (cream, 55 % alpha), a far moon disc `#f4ecd2`; no gradient glow, no bloom |
| ground | flat `#cdc4e6` curved horizon at 64 % of the stage, crater ellipses `#b1a6d4`; each figure has a flat translucent ellipse shadow in the 3D scene |
| windows | `BrushPlate` (the chat's own hand-painted wobbly outline), fill night `rgba(29,22,51,.95)`, line cream `#fff4d8`, radius 14, a small crescent on the top-left corner, the speaker's name as a tab on the frame |
| text | cream on night, 17 px / 1.55 in the message window, font `Kaisei Decol` -> `M PLUS Rounded 1c` (the chat's `FONT`); input fields cream with night text, 16 px (no iOS zoom on focus) |
| cursor | a night crescent on a cream pill (the chosen command) |
| motion | typewriter 55 ms / char, pause 220 ms on 、。！？, a crescent "more" mark while text is arriving; no screen shake, no flash |
| UI language | plain, short Japanese, hiragana-first: しゃべる, うたう, アイテム, とじる, きろく, きいてみる, おくる, なおす, やめる, もどる, とばす; no emoji, no "AI", no rankings |
| icons | drawn in SVG (back chevron, list, sound, paper plane, music note, crescent) |

---

## 4. How the 3D stage is built

### 4.1 One scene, one camera, one context
`Stage3d` (lib/chatstage/stage3d.ts) wraps the spike's `SharedRenderer` (its renderer / scene) and renders **all figures into one visible canvas with one perspective camera** (fov 30): partners at z = 0, you at z = 0.3-0.5 x camera distance and rotated. Depth testing sorts them, so your back can overlap the partner's arm (as in the screenshots) without any tile / scissor tricks. Draw calls: 1 per animal, 3 per human, +1 shadow each (cheap `CircleGeometry`). Measured in the prototype (software GL, so only the counts matter): section 13.
* The canvas has `alpha: true`; the sky and ground are an SVG behind it (cheap, resolution independent, themable per planet later).
* DPR is capped at 2 for the live canvas (as the spike recommends), MSAA stays on for the small canvases only.
* Mouth: `Avatar.lipsync.feed(level)` drives the decal; the **level source** is pluggable: the typewriter envelope (`speechLevel`, a message without audio talks too), or the song level (`levelAt` in the prototype, `analyserLevel(AnalyserNode)` of the real audio in production).

### 4.2 Typewriter + mouth
`planSpeech(text)` gives the time each character appears (55 ms, +220 ms after punctuation); the message window shows `shownAt(plan, t)` characters; `speechLevel(plan, t)` is a syllable bump per character, silent on pauses and after the last character. **Tapping the window or the stage skips to the full text** and closes the mouth. Own lines are instant (no typewriter). Reduced motion: partner lines are instant too and the mouth stays closed.

### 4.3 Group
Only the speaker has `level > 0`; every other figure idles (idle breathing from the spike). The name plate of the speaker turns cream. Scripted order in the lab; in production the speaker is the sender of the message being shown, in arrival order.

### 4.4 What to add when productising (two small seams)
1. `Avatar.setPlacement({x,y,z,yaw,scale})` + `Avatar.setExtra(pose3)` (the prototype overrides `root` / `pivot` transforms after `avatar.update()` by reaching into `root.children[0]`).
2. The spike's emotes use the 2D convention for `y` (**negative = up**) but `applyPose` writes it unflipped into a y-up scene, so `hop` dips *down*. The stage flips `y` for `avatar.pose` (see `Stage3d.place`); fix it once in `applyPose`.
Baked recolour textures, species LRU and shader pre-compile (CHAT-3D.md section 4) are required before more than ~4 live figures per screen.

---

## 5. Windows and the command flow

State machine (`lib/chatstage/flow.ts`, a pure reducer, unit-tested): `menu` -> `talk` | `sing` -> `preview` | `item` -> `bluena` | `log` | `closed`; "back" always goes one step up; a successful send returns to `menu`.

```
menu ── しゃべる ──> talk (composer; stays open after each send: quick reply)
     │
     ├─ うたう ───> sing (lyrics) ──きいてみる──> preview (checking > generating > ready | failed | short)
     │                                           ready: ▶ play / なおす / おくる
     ├─ アイテム ─> item: ブルーナ -> bluena (works row) | がぞう / どうが -> OS picker -> draft -> おくる | もどる
     ├─ とじる ───> leaves the stage (the chat list)
     └─ [きろく] (header) -> log overlay
```
* **しゃべる**: the message window shrinks to the partner's last line, the composer (cream field, 16 px, grows to 3 lines, send button 48 px, close) replaces the commands. Enter sends on desktop (not while composing Japanese: `isComposing` is checked), the button on phones. **The composer stays open after sending**, so a quick back-and-forth never goes through the menu.
* **うたう**: lyrics field (<= 100 characters, shown as `23/100  10びょう`), "きいてみる". Problems are one short line: ことばを いれてね / ながすぎるよ / リンクは うたえないよ / ばんごうは うたえないよ.
* **アイテム**: 4 big buttons. ブルーナ opens the **existing** Bluena sheet (prototype: 3 mock works); がぞう / どうが open the OS picker (`<input type=file>`; the prototype calls the real `checkFile` rules), then a draft row (thumbnail, おくる / やめる). Nothing attaches by surprise (the ATTACHMENTS.md rule: no auto-send for attachments).
* **Cursor / keyboard**: arrow keys move the cursor on desktop / iPad keyboards; touch has no hover state (tap = act).
* Only one window at a time; the stage behind it never changes size (4.1, 7).

---

## 6. きろく (log window)
A full-height `MoonWindow` over a dim layer: the whole conversation, oldest first, scrollable; partner left (cream bubble), you right (lavender), songs with a note mark and "12びょう ゆらゆら", works with the title, pictures / videos as one line. Opens from the header button (44 px), closes with the back chevron. In production it **is** the existing message list (`ChatApi.messages` paging, newest at the bottom, load older on scroll-up) rendered in the stage's style; no new data. The stage itself only ever shows the **latest** line of each speaker, which is what makes it feel like a scene and not a timeline.

## 7. Speed rules, keyboard, safe area, accessibility, sound
* **Sending <= 1 s**: the line is committed to the message window in the same React commit as the tap (measured in the prototype with the software renderer running: section 13), the server call is made in parallel with the optimistic entry (the 2D chat already does this with `sendKeyOf`), failure shows a retry on the entry in the log and a short line in the message window. **Quick reply**: the composer stays open. **Skippable**: tap = skip the typewriter; とばす button during a song (the message window turns into the lyric line, the command window into one big とばす).
* **No keyboard jump**: the stage canvas is **sized once per width** from the layout viewport and is never resized by the keyboard (`maxH` per width in `ChatStage`); the bottom panel is lifted by the keyboard inset (`useKeyboardInset`, `visualViewport`), covers the lower part of the unchanged scene, and the message window compacts to ~64 px while the field is focused. Verified by script: canvas rect before / after the simulated keyboard is identical (section 13). **Not verified**: a real iOS keyboard (needs a device pass; see risks).
* **Safe area**: header sits at `env(safe-area-inset-top)`, the panel pads `env(safe-area-inset-bottom)` (the lab takes `safeTop` / `safeBottom` query values to simulate 47 / 34 px).
* **Accessibility**: every control is a real `<button>` / `textarea`, >= 44 px (checked in every screenshot by the script), `aria-label`s in Japanese, the message window text is mirrored into an `aria-live="polite"` region (the typewriter text itself is `aria-hidden`), `role=menu` on the commands, text contrast cream on night (> 12:1), lavender on night for secondary text (about 8:1); colour is never the only signal (the speaker is also named on the frame).
* **Reduced motion** (`prefers-reduced-motion`, or the app's own "ひかえめ" setting): partner text appears at once, the mouth stays closed, dances shrink to a small sway (`dancePose(..., reduced)`: roll <= 0.04 rad, no hop), no spinner rotation, no panel slide.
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
* The four items: ブルーナ (works: art / songs / bundles from the member's shelf, 1 to 4 cards, sent as `work` messages exactly as today), がぞう (image <= 10 MB, redrawn to JPEG <= 1600 px, `image` message), どうが (<= 60 s / 50 MB, as in ATTACHMENTS.md; the core's video route is still the open item there), later: できたうた (ready songs), スタンプ (the existing sticker packs -> a 3D emote). Items sent appear as one line in the message window ("つきの えほんを おくったよ") and a card in the log.
* The receive side keeps its two actions from ATTACHMENTS.md (open; ブルーナにしまう) on the log card; **on stage** a received item shows as a small "おくりもの" chip above the message window (tap opens the viewer). Not built in the prototype.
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
* The 2D chat's expressive layer (marks, sweat drops, backdrops, 12 moods) is not carried over in v1; the stage keeps `meta.mood` -> emote + mouth only.
* WebGL unavailable / context lost -> fallback to the 2D chat (must be built in phase 1).

**Decisions needed from the owner**
1. Back view (recommended) or side-by-side as the default composition? (both are in the prototype: `?variant=side`).
2. Singer voices: how many stock voices, and may the voice be chosen per song? (recommended: 4 styles, a small row in the preview).
3. Song price display: show the price before generating (recommended; shown at the *ready* step in the prototype, the quote should be shown before the job starts), and who pays for a song the recipient never plays? (recommended: the sender, as with any making).
4. Should a song be sent to **groups** (everyone dances; one job, one price) or 1:1 only in v1? (recommended: both, it is one message).
5. Is the "できたうた" tray (ready songs wait 24 h) wanted, or must the sender wait on the preview window?
6. Is "おとを だす / けす" in the header the right place, or should sound follow the app's global setting only?
7. Keep or drop the きろく button on the header in favour of swipe-up on the message window? (button is clearer; swipe is faster).
8. Confirm the item names: ブルーナ / がぞう / どうが (and later できたうた, スタンプ).

## 13. The prototype (`/lab/chatstage`)
Run: from `apps/web`, `pnpm dev`, open `/lab/chatstage` on an iPhone / iPad (touch) or a desktop browser at phone size. Query: `?scene=group`, `?variant=side`, `?outcome=ok|fail|short|flagged` (what the mock song job returns), `?kb=291` (simulate a keyboard of that height), `?reduced=1`, `?sound=0`, `?bar=0` (hide the lab bar), `?safe=0` (no simulated notch). Everything is scripted; nothing leaves the page.

Scenes (all reachable by tapping, no hidden steps):
* **a. 1:1 stage**: the partner greets (typewriter, mouth moves, a synthesised syllable blip per character), you in back view, command window, message window.
* **b. しゃべる**: composer, a send appears in the same frame, nod, the partner replies after 0.75 s, the composer stays open; closes with the chevron.
* **c. アイテム**: ブルーナ (3 mock works), がぞう (real file picker, 8 x 8 test picture in the script), どうが; draft row with おくる / やめる.
* **c'. うたう**: lyrics -> きいてみる -> checking -> generating (spinner) -> ready (▶ plays the mock melody; your avatar dances; price and balance) -> おくる -> your avatar **and** the partner dance, the lyrics run in the message window, とばす skips; afterwards the partner answers and **sings back** (mouth follows the song level, you dance as a listener). Failure states by `?outcome=`.
* **d. Group**: 3 partners in a row, speaker highlighted, scripted turns.
* **e. きろく**: the log overlay.
* **f. Side-by-side variant**, **keyboard simulation**, **reduced motion**.

Evidence: `design/spec/moon-core/chat-stage/<viewport>/*.jpg` (iPhone portrait 390 x 844 dsf 3 first; then 360 x 780, 430 x 932, iPad 820 x 1180), `chat-stage/results.json` (tap-size / overflow / keyboard checks, send latency), `chat-stage/flow-390x844.mp4` (the full flow, no audio track: the browser recorder has no sound), `chat-stage/dance-sheet-6.jpg` (6 frames of each of the 6 dances). Test script: `node scripts/e2e/chatstage.mjs <out> <baseUrl> [viewports] [shot,video]`. Unit tests: `lib/chatstage/{song,speech,flow}.test.ts` (15 tests: lyric checks, cap never exceeded, deterministic plan, level / beat clock, all 6 dances reachable and bounded, reduced motion small, typewriter and mouth envelope, flow reducer, layout invariants).

*All frame timings here are CPU-emulated GL (swiftshader). They say nothing about a real phone.*

### Measured (script `scripts/e2e/chatstage.mjs`, results in `chat-stage/results.json`)
| check | 390x844 | 360x780 | 430x932 | 820x1180 |
|---|---|---|---|---|
| tap targets (buttons, fields, menu items) < 44 px, in ~29 screenshots each | 0 | 0 | 0 | 0 |
| element outside the viewport / horizontal overflow | none | none | none | none |
| canvas rect before / during the simulated keyboard (291 / 269 / 322 / 354 px) | identical | identical | identical | identical |
| tap on おくる -> line committed in the message window (in-page, `performance.now`) | 6 ms | 6 ms | 7 ms | 6 ms |
| console errors (other than the two missing `icon-*.png` of the dev server) | none | none | none | none |
Scene at idle (cat partner + human self): 5 draw calls (cat 1, human 3, partner shadow 1), 23.6 k triangles, 11 textures, 5 programs (the human and the animal shader differ). The partner's mouth, your dance and the reply song were seen in the frame-stepped screenshots and the video. **All of this is software GL in headless Chrome: frame times and the video's low frame rate are meaningless; counts and layout checks are exact.** Not measured: a real iPhone / iPad (frame time, memory, iOS keyboard, audio under the ringer switch).

### Check -> fix -> re-check log
1. First render: your avatar filled a third of the screen (too near, hair only). -> moved to z = 0.3 x distance, scale 0.82, y -0.34: head + shoulders, left of centre.
2. First command button wrapped to two lines ("しゃべ / る") and the crescent shrank to a dot. -> `nowrap`, `flex: none` on the crescent, smaller padding.
3. Group: your avatar hid the first partner; rows were small. -> tighter row spacing (0.52 per figure), you bottom centre and lower.
4. Side variant cut both figures at the screen edges. -> camera fits a wider row for `side`.
5. The song preview row wrapped ("10びょう ス / テップ"). -> `nowrap`, shorter price line, narrower buttons.
6. The log window showed no entries (the `BrushPlate` content box has no height, an absolutely positioned child collapsed). -> explicit pixel height from the viewport.
7. Dances were barely visible on your back view. -> `amp` 1.7 for the self figure.
8. Second pass (all viewports): at 360 px the preview row text overlapped the なおす button and the crescent clipped the first command -> dance name hidden below 380 px, text ellipsis, `clamp()` font size, smaller button padding; on the iPad the windows were full width and tiny -> panel max width 620 px and a 20 px message font.
9. `chat3d`'s 2D y convention (up = negative) made hops dip in 3D. -> flipped in `Stage3d.place`, noted for the productised avatar (4.4).
