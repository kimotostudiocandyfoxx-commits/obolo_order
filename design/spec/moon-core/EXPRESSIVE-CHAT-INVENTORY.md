# Expressive chat: what exists, what to reuse, what to build (inventory and recommendation)

Status: read-only investigation, 2026-12-20. Nothing was changed in app code, `apps/api`, story code or `design/story-voices.json`. Nothing was run on a real iPad: every performance statement below is taken from the specs and code comments, not measured by me.
Branch read: `claude/solar-system-home-planets-ew766y`. Paths are relative to the repo root. "Old API" = `apps/api` (NestJS, `dachi` tables). "New core" = `apps/core` + `packages/core-types/src/chat.ts`.

---

## One-page summary (English)

**The good news.** The expressive chat the owner remembers is real and mostly still in the code. It is not one system but four layers, and three of the four are pure client code that does not care about the old API:

1. **Mood and effects brain** (`apps/web/lib/talk/chatFx.ts`, `beatRecipe.ts`, `director.ts`, `chatCamera.ts`, `mangaType.ts`, `brushType.ts`): text in, "what to play" out. Regex rules, no model, no network, free. Has the L1/L2/L3 ladder, gag faces, arm swaps (muscle/demon/robot/rune), mood backgrounds, cut-in bands, camera grammar, manga typography, "viewer dials" (ギャグ/演出 つよめ/ふつう/ひかえめ). **Shipped** in the current `/moon` talk (`components/dachi/DachiThread.tsx` -> `components/talk/TalkScene.tsx`).
2. **Mouth sync** (`apps/web/lib/rig/lipsync.ts`): Japanese kana -> 8 mouth shapes (visemes) over the voice length, pure maths, tested. Figure-independent. Shipped as a library; the drawing side differs per figure.
3. **Voice reading**: three separate things exist. (a) **Stock voice bank** (`lib/voicebank`, 12 cute voices, pitched up, toon): the phone makes the sound from static files, **¥0 per message, nothing stored**; it needs a server-made "reading" (kana) per message and is behind a switch (`BANK_VOICE`). (b) **Mini voice** (animal-like blips made on the phone, ¥0, no server). (c) **Cute voice** (real text-to-speech, Fish): **costs mana** (about 0.1 for 10 characters, 0.4 for 40, 0.9 for 100, 2.5 for 300), built only for under-13 members who are not recorded.
4. **The figure that acts** — this is the weak spot. The three figure drawers are: (i) painted stills with eye/mouth patches (story cast, old looks), (ii) the **4.3-head WebGL rig** ("live" mode, `components/talk/LiveFigure.tsx`) which is **lab-only in practice**: the API returns no rig, only 8 fictional sample faces exist, and it was never checked on a real iPhone/iPad; (iii) the **per-user 2D chibi** (`lib/user/chibi2d.ts`) which is **material only** (`CHIBI2D_ENABLED = false`), a single flat picture with **no mouth, no eyes-closed, no expressions**.

**Measured fact that changes the question.** The owner's reference chibi (`apps/web/public/lab/chibi2d/e01.webp` ... e12) is **about 2.7 heads tall** (hair top to chin is about 270 px of the 736 px figure), not 4.3. The spec calls it "about 4.3", but the 4.3 rig body (`/rig/member-43`) is a different, taller body (5.5 heads if measured from the hood top). So the red-robe chibi the owner likes is already a "3-head-ish" figure.

**Recommendation in one line.** Do not reuse the old chat screen and do not rebuild the brain. Build a **new thin chat view for the Moon** (pure renderer: message + speaker figure + mood meta), **reuse the pure logic files untouched** (import them, never edit them), and add **one new figure drawer for the flat chibi** (body motion + flat overlays + a simple mouth overlay). Put voice reading last, as a tap-to-play button on the stock voice bank, cached, not mana-priced.

**Why not the 4.3 rig for the chat.** It needs per-user faces from a pipeline that is not in production, and its body art is 4.3-only. Re-drawing for 3 heads means new body art. The flat chibi already exists for all test people at about ¥6 each.

**Effort (one engineer, with Claude):** Stage 1 about 5-7 days, Stage 2 about 4-6 days, Stage 3 about 4-6 days. See section (e).

**What not to touch:** `TalkScene.tsx` (3,424 lines), `DachiThread.tsx` (1,219 lines), `apps/api` dachi code, story expression code, `design/story-voices.json`.

---

## 日本語のまとめ（やさしい日本語）

**いい知らせ。** むかし作った「気持ちで動くチャット」は、ちゃんと今もコードの中にあります。4つの部品でできていて、そのうち3つは「画面の中だけで動く部品」なので、古いサーバーがなくても使えます。

1. **気持ちを決める頭脳**（`lib/talk/chatFx.ts` など）：言葉を読んで「うれしい」「おどろき」などを決め、吹き出しの効果、ギャグ顔、腕の差しかえ（マッチョ・悪魔・ロボ・ルーン）、背景、カットイン、カメラを選びます。ことばのルールだけで動くので、**お金はかかりません**。今の `/moon` のチャットで**実際に動いています**。
2. **口パク**（`lib/rig/lipsync.ts`）：ひらがなから口の形を8種類つくります。どの人物にも使えます。
3. **声の読み上げ**は3種類あります。
   - **声のバンク**：うちの可愛い声12種。スマホが音を作るので **1通0円**。ただし、読みがな（かな）をサーバーで作る必要があり、今はスイッチが切ってあります。
   - **ミニ声**：動物っぽい「ぷぷぷ」という音。0円。
   - **かわいい声（本物の読み上げ）**：**マナがかかります**（10文字で0.1、40文字で0.4、100文字で0.9、300文字で2.5）。13歳未満の人向けに作ったものです。
4. **動く人物**がいちばん弱いところです。
   - 4.3頭身の動く体（ライブ）：**研究室だけ**です。本物のメンバーの顔を作るしくみが本番に入っていないので、本物の人は動きません。
   - 一人ひとりの2Dちび絵（e01〜）：**材料だけ**で、まだ使われていません。**1枚の絵なので、口も目も表情もありません。**

**大事な発見。** オーナーが気に入っている赤いローブのちび絵（e01〜e12）は、測ってみると**約2.7頭身**でした。4.3頭身ではありません。4.3頭身の動く体は、別の背の高い体です。だから「3頭身の体」はもうあります。

**おすすめ。** 古いチャット画面をそのまま使わず、また頭脳を作り直すこともしません。**月用の新しい薄いチャット画面**を作り、古い頭脳（気持ちの判定、効果、口パク）は**書き換えずに「読み込むだけ」**にします。足りないのは「平らなちび絵を動かす部品」だけなので、それを新しく作ります。声は最後に、「▶ボタンを押したら読む」形にして、バンクの声を使います（0円）。

**4.3頭身を3頭身に変える場合。** 気持ちの判定・口パク・演出の頭脳は**そのまま使えます**。変わるのは「絵の部分」だけです。動く体（リグ）を使うなら、3頭身の体を**描き直す必要**があります。平らな絵のまま動かす方法なら、描き直しは**いりません**。

**日数のめやす。** 第1段階（吹き出し＋文字の演出＋口と表情）5〜7日、第2段階（カットイン・ギャグ）4〜6日、第3段階（声）4〜6日。

**さわらないもの。** `TalkScene.tsx`（3,424行）、`DachiThread.tsx`、`apps/api` のダチのコード、物語のコード、`design/story-voices.json`。

---

## (a) Inventory: every sub-feature

Status words: **shipped** = reachable by real users today (the `/moon` ダチ talk, some behind a tester/cosmos-after switch, noted); **lab** = only in `/lab/*` or `/kakunin-*` pages; **broken** = known not working; **missing** = does not exist.

| # | Sub-feature | Status | Where it lives | Old-API dependency | Risk |
|---|---|---|---|---|---|
| 1 | **Text input** (typing, send, voice dictate, hold-mic) | shipped (old Moon) | `components/talk/TalkComposer.tsx` (298 lines), `components/dachi/HoldMic.tsx`, `TapVoice.tsx`; send wiring inside `DachiThread.tsx` lines ~431-530 (`getApi().sendDachiMessage`) | Send path is old API. The composer UI itself is presentational. | Composer is tied to the old send body (`spoken`, `mini`, `stage`, `kept`, `work`). Re-use the look, not the wiring. |
| 2 | **Mood / expression selection** (`moodOf`, `strongOf`, `fxPlan`) | shipped | `apps/web/lib/talk/chatFx.ts` (337 lines): 12 moods, 11 regex rules (`RULES`, line ~89), `MOOD_FX`, `MOOD_COLOUR`, `MOOD_SHOUT`, `fxPlan()` (line 184), `isLong`, cut-in spacing `CUT_GAP`. Also `packages/shared/src/talk.ts` `ruleBeats()` (line 176): per-sentence face + motion (6 faces: normal/smile/surprised/thinking/sad/shy). | None for the logic. The optional model call (see below) is old API. | Low. Pure functions, tested (`chatFx.test.ts`). |
| 2b | **Expression from a model** (sentence faces, motion, bubble shape, camera hint, punch word) | shipped (server side) | `packages/ai/src/talkBeats.ts`: one Haiku-class call at send time (`temperature 0`, `maxOutputTokens 520`, text cut to 600 chars, 2.5 s timeout in `apps/api/src/dachi/dachi-voice.service.ts` line 503, rules as fallback). Result stored in the old message (`work_json.faces`) and returned as `DachiMessageView.faces`. | **Yes**: runs in `apps/api`, only when the message is spoken (mini/bank). Plain text messages use `ruleBeats` at read time (line 649). | The model call is not needed for a good first version; the rules are free and instant. Core `meta` (2,048 bytes) can hold the result if a model call is added later. |
| 3 | **Escalation ladder L1/L2/L3** (face layer, arms layer, backdrop, particles, entrance, sound, intensity budget) | shipped | `lib/talk/beatRecipe.ts` (`beatRecipe`, `budgetOf`, `Ladder`, `FaceKind`, `ArmKind`, `Backdrop`), drawn by `components/dachi/BeatLayer.tsx` (546 lines, `useBeat`, `BeatBackdrop`); repeat-avoidance memory in `localStorage 'obolo.fx.beatRecent'`. Also the 1/2/3 "line level" in `lib/talk/chatStyle.ts` `lineLevel` (line 133) and `lib/talk/poseLevel.ts`. | None | Medium: `BeatLayer` places overlays using `lib/talk/figureBox.ts` (measures the picture's opaque pixels for head/neck/shoulder rows), so it works on any flat picture but was tuned on the old stills. Needs a look on the chibi. |
| 4 | **Gag faces** (gag mouth, heroic eyes, tears, ガーン lines, sweat, blush) and **gag marks** (sweat/anger/shock/lines/heart + ガーン/ずこー words) | shipped, art partly **broken** | Logic: `chatFx.ts` `GAG_OF`; art list `lib/talk/chatfxArt.ts` (comment says the gag-face art was "微妙 — repainting, the vector face meanwhile"; only `fx-heroic-eyes` and `fx-tears` are painted). Assets `public/ui/chatfx/*.webp`. | None | Gag faces are drawn over the face by position; on a 2.7-head chibi the face is much larger, so they must be re-fitted. |
| 5 | **Arm swaps** (muscle thumbs/ok/peace/flex/fist/crossed, demon, robot, rune) | shipped | `beatRecipe.ts` triggers (`T.demon`, `T.robot`, `T.rune`, ...) -> `BeatLayer.tsx` draws painted arms from `public/ui/chatfx/arm-*.webp` at the shoulder row from `figureBox.ts`. | None | Arms are painted for the old stills' shoulder width and skin/sleeve tint. On the chibi (small body, big head, red sleeves) they may look wrong. Test in the lab before promising. |
| 6 | **Mood backgrounds** (celebrate / storm(sad) / love / surprise / magic / laugh) | shipped | `BeatBackdrop` in `BeatLayer.tsx`; painted plates `public/ui/chatfx/bg-*.webp`; style plates `/talk/style/mood/bg-<kind>.webp` (`chatStyle.ts` line 125 `STYLE_MOODS`). Brush-style rooms in `components/talk/BrushRoomMotes.tsx`. | None | Low. Backgrounds do not depend on the figure. Needs the Moon's 3D/2D background decision (the plaza is 3D). |
| 7 | **Cut-ins** (anime band with bust-up crop, comic cut-in with 6 variants, gold storm, RPG cut-in) | shipped / lab mix | Plan: `chatFx.ts` (`cutIn`, `cutStyle`), `comicCut.ts` (panel/focus/gaan/pop/split/zoomin). Draw: `components/dachi/ChatFx.tsx` (`cutBandOf`, bust-up from `figureBox.headOf`), `components/talk/StyleFx.tsx` (manga cut-in), `components/talk/RpgCutIn.tsx` (RPG, needs the paid "divine/manga" painted poses), `components/player/stage/AnimeCutIn`, `components/brushui/InkCutIn.tsx`/`InkGoldCutIn.tsx`, `components/meadow/cutin/*`. Gallery `/lab/cutin-gallery`. | None | Medium. Bust-up crop uses the speaker's opaque pixels, so a chibi works, but a 2.7-head chibi crop is mostly head: it will look different (probably better). RPG cut-in needs painted L1-L3 poses which only exist as paid sets / samples. |
| 8 | **Camera grammar** (shot/reverse-shot, close-up, wide two-shot, punch, drama camera for long lines, group spotlight) | shipped | `lib/talk/chatCamera.ts` (+ `direction.ts`, `camRig.ts` spring camera, `speakerPush.ts`, `speakerZoom.ts`, `groupLayout.ts`); driven inside `TalkScene.tsx`. | None | Medium: written for a side-by-side 2D stage with two figures. In the Moon the chat figure is one big chibi (plus maybe the viewer). The grammar must be cut down to "push in on the speaker, pull back". |
| 9 | **Manga / brush typography** (kanji big, kana small, ！？ big and tilted, moved words, phrase breaks, ink strokes) by 演出 level | shipped | `lib/talk/mangaType.ts`, `lib/talk/brushType.ts` (BudouX phrase breaks via `lib/story/phrases`), draw `components/talk/ChatLyric.tsx` (445), `BrushLyric.tsx`, `StyleFx.tsx` `ImpactText`, `RuneText.tsx`, `BubbleFx.tsx` (text FX sparkle/shake/fade/pop/rune/confetti). Style choice `chatStyle.ts` (`live` / `brush` / `anime` / `divine` / `manga`). | None. Styles are saved on the server (`GET/PUT /me/chat-style`, old API) with a localStorage copy. | Low-medium. The text components take plain strings and colours. The Dela Gothic font is loaded from Google Fonts (`StyleFx.tsx` line 12): check the app's font policy. |
| 10 | **Mouth sync** | shipped (library) / lab (rig) | `lib/rig/lipsync.ts` (214 lines, tested): `track(text, dur)` -> `LipTrack`, `mouthAt(track, t)` -> `{a,b,k,amp}` blend of two visemes, `audioDriver()` (audio loudness driven), `nodAt()`. Bank voice also exposes `mouthOf()` (`lib/voicebank/bank2.ts`). Draw side: `Figure.tsx` (story stills: open-mouth patch at `mouthBox`, `lib/story/sprite-mouths.json`), `LiveFigure.tsx` (rig face windows). | None | The maths is reusable as is. **Each figure needs its own drawing of the 8 shapes.** The flat chibi has none. |
| 11 | **Speaker figure: painted stills with patches** | shipped | `components/talk/Figure.tsx` (412 lines): breath, sway, blink patch, mouth patch, idle gestures, reactions (hop/lean/nod/tilt/sway/shrink). `packages/shared/src/talk.ts` `TalkLook` / `TalkExpression` (needs pictures per face, eyes-closed and mouth-open patches). Story cast: `lib/story/expression.ts` (character-specific regex rules: KIMORIN, MONBAN, ...), `sprite-mouths.json`, `sprite-layers.json`, `lib/story/motion.ts`. | Looks come from the old API (`TalkLook`). | Story rules are character-specific (MOON-UI §3.1 says so too). Do not reuse them for users. |
| 12 | **Speaker figure: 4.3-head WebGL rig ("ライブ")** | **lab** | `components/talk/LiveFigure.tsx` (354), `lib/rig/{rig,gl,anim,poses}.ts`, `lib/talk/livePose.ts` (pose/face picking), spec `design/spec/chat-v2.md`, `member-look.md`. Assets `public/rig/member-43/*` (2,211 files, ~58 MB; faces: 256 files, 5.5 MB, **fictional sample faces p1..p8 only**). Lab `/lab/chat-live`, `/lab/rig`. | `TalkLook.rig` must come from the API; **the API returns none** ("本番では ... rig を返さない", chat-v2.md §4). Sample switch `localStorage['obolo.liveRigSample']='1'`. | High. Needs the member-look pipeline (per-user face ≈ ¥10 + hood-down head ≈ ¥10) which is not in production. 4.3-only art. "Not checked on a real iPhone/iPad" (chat-v2.md §8). Hood-down variant has no mouth/blink yet. |
| 13 | **Speaker figure: per-user 2D chibi** | **material only (off)** | `apps/web/lib/user/chibi2d.ts` (`CHIBI2D_ENABLED = false`, `pickChibi2d`), spec `design/spec/chibi2d.md`, files `public/lab/chibi2d/e01..e12, d03, d05` (+ `-t` thumbs), lab `/lab/chibi2d`. One 512x768 webp with alpha, 55-69 KB each (thumb 17-21 KB). Cost about ¥6 per user (¥65.9 for the 12 test people). | None yet (no record stores it; `look.head3d.chibi2d` is "to add"). | **No mouth, no eyes-closed, no expression variants, no layers.** Slight three-quarter turn. Glasses/hair differ per user, so a mouth position must be measured per user. |
| 14 | **Voice reading: stock voice bank** | shipped behind a switch | Client `lib/voicebank/{bank2,play,synth,kana}.ts` (+ `components/dachi/BankVoiceSettings.tsx`), banks `public/voice/banks/<voice>.mp3/.json` (12 voices, 0.5-0.55 MB each + 18 KB json, cached after the first load). Shared `packages/shared/src/bankVoice.ts`. Server `apps/api/src/voice/bank-reading.ts` + `assets/voice-bank/reading.py` (OpenJTalk, kuromoji fallback) makes the **reading** at send time and stores it in the old message (`work_json`). Spec `design/spec/voice-chat.md`. | **Yes** for the reading. `kana.ts` on the phone only reads kana; kanji/latin/digits become stand-in babble. | Needs a kana reading source in the new core (not built). Intelligibility measured: 34% character error on the phone build, worse for words outside the 143-word list (about 40%): it is "cute character speech", not clear TTS. Real iPhone sound not checked. |
| 15 | **Voice reading: mini voice** | shipped | `lib/voice/miniVoice.ts`, `miniVoicePrefs.ts`, shared `miniVoice.ts`; plan made from the words on each phone. | None (the spec travels in the message) | Low; babble blips, not words. |
| 16 | **Voice reading: real TTS ("cute voice")** | shipped for a narrow group | `packages/shared/src/cuteVoice.ts` (price), `apps/api/src/dachi/cute-voice.service.ts`, Fish provider (`FISH_API_KEY`), UI switch `CUTE_VOICE_WORDS` in `DachiThread.tsx`. Audio stored as media (two MP3s, 12 months). | **Yes** (provider call, storage, mana) | Costs mana and storage. Only for members who are not recorded (under 13 etc.). Not an "ordinary user" feature. |
| 17 | **Reactions / stage extras** (reaction bar, 見せ場 stage wish, hand-over of works, kept works) | shipped | `components/talk/StageFx.tsx`, `chatFx.ts` `stagesLeft/useStage`, `HandOver.tsx` | Yes (stage wish is a field of the old message body) | Out of scope for stage 1. |

### What the data looks like on each side

**Old side (what the client expects).** `DachiMessageView` in `packages/shared/src/dachiVoice.ts` line 269: `id, fromMe, senderId, character, kind('voice'|'work'|'text'|'file'), audioUrl, seconds, text, work, sound, file, face (one TalkFace), faces (TalkBeat[] per sentence: face, motion, in, shape, br, punch, cam, sfx), mini, bank {spec, reading{kana, accent}}, stage ('gag'|'drama'), read, createdAt, reply(ies), cute`. The renderer (`TalkScene` `TalkItem`, line 114) wants: `id, who, text, face?, motion?, faces?, voice?, mini?, bank?, card?`.

**New core (what is stored).** `packages/core-types/src/chat.ts`: message `kind` text|image|voice|work|system, `text` <= 2000, `seq`, `createdAt`, and **`meta`: opaque JSON, at most 2,048 bytes** (MC-NOTES §5: "expression, mouth, mood"; the server returns it unchanged). There is no `faces`, no `bank`, no `stage`, no kana reading, no style. That is fine: **nothing in the pure brain needs to be stored**, because mood/beats/recipe are computed from the text on the viewing phone (rules, free, deterministic). Only the things that cost money or cannot be recomputed need `meta` (see the adapter below).

**Performance facts available** (all from docs/code, not measured here):
- Brain: regex over one string per message. Negligible.
- Painted effect art: `public/ui/chatfx` + `talk/style` + `talk/sfx` = 139 files, about 22 MB total in the repo; loaded per use, not all at once.
- Old stills: two small image patches per figure; a few tens of KB.
- Rig ("live"): one WebGL2 canvas per figure, up to 30 fps while moving / 20 fps while breathing, max 4 live figures (`LIVE_MAX`), standing-view first load about 1.7 MB for 2 people (chat-v2.md §6). **Not verified on iPad.**
- Flat chibi: one 512x768 webp (55-69 KB) or thumb (17-21 KB). The cheapest figure by far.
- Voice bank: 0.55 MB per voice, one-time, cached; the sound is rendered offline into a buffer per message (CPU on the phone, no network).
- The old `TalkScene` is a 3,424-line component with many timers and a per-frame camera spring (`camRig.ts`). It has an adaptive "film tier" (`CineFx.tsx`, `lib/player/adaptiveQuality`). Putting it behind a 3D plaza on the same iPad is the real performance risk, not any single effect.

---

## (b) Recommendation per sub-feature

| Sub-feature | Decision | Reason |
|---|---|---|
| Text input | **WRAP BEHIND AN ADAPTER** (new small composer reusing `TalkComposer` visuals if it is presentational; sends through the core chat client) | The old send body is wired to old-API features. The core client (`lib/core/chat/chatClient.ts`) is the new path. |
| Mood / expression selection (rules) | **REUSE AS IS** (import `moodOf`, `strongOf`, `fxPlan`, `ruleBeats`) | Pure, tested, free. Zero old-API ties. |
| Expression from a model | **REBUILD LATER (optional)**, as a core-side or client option; start without it | Rules already give faces/motions. A Haiku-class call per message adds cost and latency (2.5 s timeout today). If wanted: compute at send, store the beats in `meta` (a 6-sentence beat list is about 300-600 bytes; fits the 2,048 limit). |
| Ladder L1/L2/L3 + gag faces + arms + backdrops | **REUSE AS IS for the logic** (`beatRecipe`, `chatFx`); **WRAP the drawing** (`BeatLayer` pieces) behind the new renderer | The recipe is figure-independent. `BeatLayer` draws by `figureBox` measurements, so it can accept the chibi picture, but each overlay must be eyeballed on the chibi. Gag-face art is already flagged "repainting": plan to use the vector fallback. |
| Cut-ins | **REUSE AS IS for planning**; **WRAP** the draw components (`AnimeCutIn`, `InkCutIn`, comic variants) | All take a face picture + colour + word. Feed the chibi's head crop. |
| Camera grammar | **REBUILD (small)**: keep `chatCamera`/`camRig` maths where possible, but write a one-figure version (push-in, pull-back, punch, drama) | The old grammar is for two figures side by side. |
| Typography | **REUSE AS IS** (`mangaType`, `brushType`, `ChatLyric`/`BrushLyric`) | Text in, styled text out. Only check the web font policy. |
| Mouth sync | **REUSE the maths AS IS** (`lipsync.ts`); **REBUILD the mouth drawing for the flat chibi** | The viseme track is figure-independent. A flat chibi has no mouth parts. |
| Gag arms | **WRAP**, and prove on the chibi in the lab first | Painted arms were tuned to the old stills. |
| Voice reading | **WRAP the existing stock voice bank** behind a play button; **REBUILD only the reading source** | See (d). |
| 2D chibi figure | **REBUILD as a new "flat figure" renderer** (new code, new file); keep `chibi2d.ts` untouched as the picture picker | See (c). |
| 4.3-head rig ("ライブ") | **LEAVE ALONE** (do not reuse for the Moon chat now) | Lab only, no production face source, 4.3-only art. Keep it as a later option. |
| Old chat screen (`DachiThread` + `TalkScene`) | **DO NOT REUSE as a screen; DO NOT EDIT** | See (f). |

### The adapter boundary (keeps old code untouched)

The Moon chat view imports **only pure modules** and never imports `DachiThread`, `TalkScene`, `getApi`, `useAuth`, `apps/api` types.

```
 new core chat (apps/core)              pure old brain (import, never edit)        new code
 ───────────────────────────            ───────────────────────────────────        ─────────────────────────────
 message {id, seq, kind, text,    ──►   moodOf / strongOf / fxPlan (chatFx)
           createdAt, meta}             ruleBeats (shared/talk.ts)           ──►   ExpressiveChatView (new)
 thread member {name, chibi url,        beatRecipe / budgetOf                        props:
           mouth box, voice id}   ──►   track / mouthAt (lipsync)                      { message, speaker, plan }
                                        mangaType / brushType runs                  ├ TypographyLayer (reuses ChatLyric/BrushLyric)
                                        planCut / chatCamera (pure parts)           ├ FlatFigure (NEW: chibi + motion + mouth)
                                                                                    ├ FxOverlays (recipe → pieces)
 meta (≤ 2,048 B): optional       ──►   readBeats-like checker (new)                └ VoiceButton (stock bank)
```

Contract, in plain words:

1. **Input to the renderer** (the only thing it knows): `{ message: {id, text, kind, createdAt, meta}, speaker: {id, name, colour, figure: {url, thumbUrl, headBox?, mouthBox?}}, settings: {gag, show, style}, now }`.
2. **A small mapper file** (new, e.g. `apps/web/lib/core/chat/expressive.ts`) turns a core message into a `FxMessage` (`{text, kind, seconds, fromMe, stage}`) for `fxPlan`, and into a plan object `{mood, textFx, gag, cutIn, recipe, beats}`. If `meta.beats` / `meta.mood` is present and valid it wins; otherwise the rules decide (deterministic from the text, so every phone shows the same thing). Unknown or oversize meta is ignored, never an error.
3. **Memory** the brain keeps (last cut-in time, beat repeat memory) moves from `localStorage`-in-component to a tiny per-thread object owned by the new view.
4. **The old code is only read.** If a file needs a change to be importable (for example it pulls a React hook), copy the pure function into a new file and leave a note; do not edit the original.
5. **Meta layout proposed** (all optional, all derived data, never trusted): `{ v:1, mood?, beats?: [{f:'smile',m:'hop'}...], level?: 1|2|3, voice?: {id:'momo', p:6, s:1.3, c:0, kana?:string} }`. The kana reading, if stored, is the largest part (about 3 bytes per kana, so 240 morae ≈ 720 bytes). Still inside 2,048 bytes together with the beats; longer messages simply skip voice.
6. **What the new core must add** (outside this document's scope, flagged): nothing for stage 1. For stage 3: a place for the kana reading (either in `meta` as above, or computed on the phone with a bundled reading dictionary, see (d)).

---

## (c) 3 heads vs 4.3 heads

### What the reference picture actually is

Measured on `apps/web/public/lab/chibi2d/e01.webp` (512 x 768, opaque pixel rows 16..752): hair top about row 16, chin about row 285-290, boots end at row 752. So head (hair top to chin) is about 270 px and the whole figure about 736 px: **about 2.7 heads**. The spec text `design/spec/chibi2d.md` says "≈ 4.3 heads"; that number comes from the member-look rig (`design/spec/member-look.md` §1), which defines "head" as the **skull height** and says that measured from the hood top the same body is **about 5.5-5.9 heads**. The e01..e12 pictures are a different, much more compact figure. This is an inference from one eyeballed measurement, not a tooled one: please have the owner confirm with the picture side by side with the rig.

Three different bodies are therefore in play: the 3D plaza body (about 2 heads, Jupiter scale), the owner's chibi picture (about 2.7 heads), and the old rig body (4.3 by skull / 5.5 by hood). The chat figure is the chibi picture.

### What depends on the ratio, and what does not

| Part | Depends on the head-to-body ratio? |
|---|---|
| Mood rules, beats, ladder, recipe, typography, cut-in planning, camera maths, lip-sync tracks, voice | **No.** They only read text and settings. |
| Cut-in bust-up crop, arm-swap and gag-face placement | **Only through measured pixels** (`figureBox.ts` measures head/neck/shoulder rows of whatever picture it gets). Works on any ratio, but the *art* (painted arms, face overlays) was drawn for a taller figure and needs re-fitting. |
| The WebGL rig (`lib/rig`) and its face windows, pose library, hood-down head | **Yes, completely.** The rig is the 4.3-head painted body cut into parts (2,211 files). A 2.7-head figure is a different drawing, so it needs its own cut body. |
| Per-user faces (member-look) | **Yes** (fitted to the rig's face windows, ~¥10 + ¥10 per user). Not in production. |

### Recommendation

**Do not rebuild the expression system. Do not stretch the 4.3 rig onto the chibi. Add a flat-figure drawer.**

1. **Primary path (recommended): "flat chibi + code motion + overlays".** Use `chibi2d.webp` as is. Motion in code: breathing, bob while talking, squash/stretch, hop/lean/tilt/sway (the same names as the old `Figure.tsx` reactions), shadow. Expression through flat overlays (sweat, heart, sparkle, anger mark, tears, blush marks) and the existing beat recipe. Mouth: a small vector mouth overlay (closed/small/open/round shapes from the 8 visemes) drawn on the painted mouth. This needs two numbers per user, `mouthBox` (centre and width of the painted mouth) and maybe `eyeBox`, which are measured **once when the chibi is made** (the pipeline already has a vision check step costing about ¥0.5; one more small call, or a landmark step on the front head it starts from). Because the chibi has a face about 40% of the figure's width, an overlay mouth is large enough to read on an iPad. **Risk: a vector mouth over a painted face can look pasted-on.** Prove it on e01..e12 in the lab (`/lab/chibi2d`) before wiring; fall back to "no mouth, body bob only" (also what MOON-UI.md §3 allows).
2. **Secondary path (only if the owner wants a real moving face):** have the chibi *cut into parts once* (shared body drawn once for all users, per-user face painted once), as the 4.3 rig does. That is a new asset project (new body art, new rig file, a face-fit step, per-user cost around ¥10-¥20), plus production of the member-look pipeline. Not recommended for the first release.
3. **Do not use the 4.3 rig for the Moon chat now.** Keep it in the lab. If the owner later prefers the taller body, nothing in the new renderer prevents it: `FlatFigure` and the existing `LiveFigure` can sit behind the same `speaker.figure` prop.

Answer to the owner's literal question: *"Is a new expression system needed if the ratio changes?"* **No.** The system that picks expression, mouth shapes, effects and voice does not care about the ratio. **Only the drawing of the face/body does.** The 4.3 rig cannot simply be adapted to a 2.7-head picture; the flat approach avoids the need.

---

## (d) Voice reading

**What exists** (three pieces, see table rows 14-16).

| Option | Per message cost | Where audio lives | Latency | Who has it |
|---|---|---|---|---|
| Stock voice bank (cute pitched voices, 12) | **¥0**: reading is made once by the server (CPU only); the phone synthesises from static bank files | **Nowhere**: no audio is stored; each phone renders on demand | First use downloads one bank (~0.55 MB), then renders a short line offline in well under a second (not measured on iPad) | Shipped behind `BANK_VOICE` / cosmos-after / tester switch |
| Mini voice (blips) | ¥0 | Nowhere | instant | Shipped |
| Real TTS "cute voice" (Fish) | about **0.1 mana per 10 chars, 0.4 per 40, 0.9 per 100, 2.5 per 300** (`cuteVoiceMana` test table) = provider cost (Fish $15 per MB of text bytes, about 3 bytes per Japanese character) + a small mood model call + CPU + 12 months of storage, passed through the one mana price rule (÷(1-3.6% fee) × 1.08, whole tenth up, minimum 0.1) | Server media storage (two MP3s per message, kept 12 months) | Provider round-trip, seconds | Only members who are not recorded; not built for ordinary users |

**What the owner described** ("a lightly processed voice reads the sent message") matches the **stock voice bank**: it was built exactly as 1.3x speed, +6 semitones, toon, 12 designed voices, tunable per member (pitch 0-10, speed 1.0-1.6, character). It was made for the old ダチ chat and has **no new-core integration**.

**Gaps for the new core.** (1) The kana reading is produced server-side in `apps/api` (OpenJTalk/kuromoji). The new core has no equivalent. Options: (i) port the small reading step into the core (same code, new home); (ii) compute on the phone with a bundled reading dictionary (`apps/web/public/dict` is 3.7 MB in 2 files; I did not verify that it is a reading dictionary or that any web code loads it, and `lib/voicebank/kana.ts` only mentions kuromoji as the server's tool); (iii) accept the babble fallback for kanji (`kana.ts`), which is cute but not clear. Recommendation: **(i) port the reading step into the core (known to work, ¥0 CPU)**; check (ii) later as a way to avoid a server step. (2) the member's voice choice (`sys.bank_style`) lives in the old profile; the Moon chat needs the speaker's voice settings from the new profile (or a default voice per user derived from their id, since "one voice id per friend" is enough at first). (3) Intelligibility is modest (see voice-chat.md: 34% character error on the phone build); it will sound like a cute character, which suits the plaza but must not be the only way to read a message.

**Recommended default.**
- **Off by default, tap a ▶ button on the message** (the bubble/typography stays the main thing). No auto-play in the plaza (noise, surprise, and several friends at once).
- Stock voice bank only, **¥0, no mana**. Rendered on the viewer's phone, **cached in memory per message id** for the session (no network, no storage).
- **Rate-limit on the phone**: one voice at a time; cap reading at the existing 240 morae (`BANK_MAX_MORAE`); the existing sender cap of 300 voiced messages a day (`BANK_VOICE_PER_DAY`) is a server rule that should be mirrored by the new core only if voice becomes a stored field.
- **Mana only for real TTS** (cute voice), if ever offered, priced by the existing `cuteVoiceMana` (about 0.9 mana for a 100-character message, 2.5 for 300). Do not put real TTS in stage 3. Revisit when the owner wants a "premium voice" product.
- Sender setting 〔声でおくる〕 (on/off) already exists in concept; keep it as "my messages may be read aloud" (default on), so a person can opt out.

---

## (e) Staged plan

Estimates are for one engineer working with Claude, calendar days including a lab pass and fixes; they assume the new core chat client and mock (`lib/core/chat`) are in place (they are). They do not include the Moon 3D screen.

### Stage 1: minimal expressive bubble (5-7 days)
- Moon chat view (new files only), data from `lib/core/chat/chatClient.ts` / `chatMock.ts`.
- Tap friend -> latest line bubble; second tap -> chat. Thread list of core messages; text composer sending through the core client.
- **Typography effect**: `mangaType`/`brushType` runs through `ChatLyric` or `BrushLyric`, one line at a time.
- **Mood from rules** (`moodOf`, `fxPlan`, `ruleBeats`) -> `textFx` + one beat layer (L1/L2 only) + mood backdrop plate.
- **Flat chibi figure** (`chibi2d` pick; thumb for the plaza card, full for chat): breathing, talk bob, reactions (hop/lean/tilt/nod) from the beat's `motion`, flat overlay marks (sweat/heart/sparkle/anger).
- **Mouth**: `track()`/`mouthAt()` driving a vector mouth overlay prototype on the 12 lab chibis; owner judges in the lab; if it looks pasted-on, ship with the bob only.
- Lab page `/lab/moon-chat` with the 12 test friends and a scripted conversation; iPad check of frame time with the 3D plaza behind.
- Exit test: the same line shows the same mood on two phones; no import of `DachiThread`/`TalkScene`/`getApi`.

### Stage 2: cut-ins and gags (4-6 days)
- Cut-in bands and the 6 comic cut-ins fed by the chibi head crop (`figureBox.headOf`).
- Gag faces (vector fallback) and arm swaps on the chibi; drop any that do not look right (arms are the likely casualty).
- One-figure camera grammar (push-in/pull-back/punch/drama) over the plaza view.
- Viewer dials (ギャグ/演出) and the "viewer's ceiling" rule; reduced-motion behaviour.
- Optional model beats stored in `meta` (a send-time call), only if rule faces feel too flat.

### Stage 3: voice (4-6 days)
- Reading source decision ((d) gap 1), `meta.voice` field, ▶ button, stock bank play with cache, mouth driven by `mouthOf()` timings.
- Per-friend default voice; per-person settings later.
- iPad/iPhone sound check (never done: see voice-chat.md "まだのこと").

---

## (f) Risks and what NOT to touch

**Do not touch**
- `apps/web/components/talk/TalkScene.tsx` (3,424 lines) and `apps/web/components/dachi/DachiThread.tsx` (1,219 lines). They are one tangled screen (timers, camera spring, story casts, groups, voice, kept works, blocking/reporting). They are also what the shipped `/moon` uses today (`components/atelier/MoonHome.tsx` line 3, `components/onboarding/DachiVoiceStep.tsx`). Any edit risks the shipped Moon and the onboarding voice step.
- `apps/api` dachi/voice services, tables and `packages/shared/src/dachiVoice.ts` message shapes.
- `lib/story/*` (character-specific expression rules, sprite mouth boxes) and `design/story-voices.json`.
- `components/talk/LiveFigure.tsx` and `lib/rig/*` (lab rig; leave it working for the lab).
- `lib/user/chibi2d.ts` (keep as the picture picker; extend with a new file if a record shape changes).

**Risks**
1. **Importing "just one function" from a big file drags the old screen in.** Import only from the pure files listed in (b). If a pure function lives inside a component file, copy it.
2. **Flat chibi motion may feel stiff** next to the 4.3 rig. Mitigated by effects and camera; confirmed only by the lab.
3. **Per-user mouth/eye position** must be measured when the chibi is generated (new step, about ¥0.5 per user, or a landmark step). Without it the mouth overlay is a guess.
4. **iPad performance with the 3D plaza behind a rich 2D chat** is unmeasured (M1-IPAD-CHECK covers the plaza only). Effect layers add overdraw: keep the "one beat layer" budget (`budgetOf`) and test with `?cinetier`-style pinning.
5. **Voice**: kana source missing in the new core; intelligibility modest; never checked on a real phone.
6. **Gag-face art is already known "微妙"** and arm art was tuned for other figures.
7. **Old data** (messages in `dachi_messages` with `faces`/`bank`) is not migrated by this plan; the new core starts empty of expression meta, which is fine because everything is recomputed from text.
8. **Style purchases** (divine / manga painted poses) are paid sets tied to the old API; leave out of the Moon first release.

---

## (g) Owner questions (with recommended answers)

1. **Reuse the old chat screen, or build a new one?** Recommended: **new thin screen; reuse the old brain by importing it, never editing it.**
2. **Which figure for chat: the flat red-robe chibi (about 2.7 heads) or the 4.3-head moving body?** Recommended: **the flat chibi**, with code motion and overlays. It exists for the 12 test people at about ¥6 each and avoids a new body drawing.
3. **Is a vector mouth on a painted face acceptable, or do you want a repainted mouth per expression?** Recommended: **try the vector mouth in the lab first**; if it looks pasted-on, ship without a mouth (body bob only) and add painted mouth patches later (about ¥6 per extra picture per user).
4. **Should we measure each person's mouth/eye position when their chibi is made?** Recommended: **yes** (about ¥0.5 per person, one more step in the existing chibi pipeline).
5. **Voice reading: on by default?** Recommended: **off; a ▶ button on each message; stock cute voices; ¥0 per message; no mana.**
6. **Should real text-to-speech (mana priced) be offered?** Recommended: **not in the first release.** If later: show the price before sending (about 0.9 mana per 100 characters).
7. **Do you want the model to choose expressions (extra cost, about a second of delay at send), or are rule-based expressions enough for v1?** Recommended: **rules for v1**; add the model only if faces feel flat.
8. **Keep the "ギャグ / 演出 つよめ・ふつう・ひかえめ" viewer dials?** Recommended: **yes** (they are the viewer's safety cap and already work), defaulting to ふつう on the Moon to protect the iPad.
9. **Keep the paid "divine / manga" painted-pose styles in the Moon?** Recommended: **no, leave them out of the first release.**
10. **OK to measure the chibi's head count again with a proper tool and put the real number in `chibi2d.md`?** Recommended: **yes**, so nobody builds for 4.3 by mistake.
