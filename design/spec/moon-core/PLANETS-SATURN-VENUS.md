# PLANETS-SATURN-VENUS: 土星 (Saturn) and 金星 (Venus), design memo

Status 2026-12-29. **Design memo only: no code, ¥0, no image / 3D generation.** Written so the owner can answer §6 and the order in §5 can start when Jupiter and Mercury are fully wired. File references are repo-relative (`W/` = `apps/web/`, `S/` = `apps/api/` (old, frozen), `C/` = `apps/core/`, `T/` = `packages/core-types/src/`).

## 日本語のまとめ (オーナー向け)

- 土星と金星は、**世界の絵・名前・額縁・乗りもの(バティの形)・2Dの絵・昔のコードは、すでにかなりできています**(特に `design/spec/planet-saturn.md` と `planet-venus.md`、2026-12-19 に世界とマイ○○の形まで決定済み)。ただし**新しいコア(`apps/core`)は木星と水星しか通しません**。土星・金星は DECISIONS #4 で止めてあります(作りかけは置いたまま)。
- 土星=**声**(`voice`)、金星=**ラジオ**(`radio`)。ブルーナにしまう流れ・友だちに送る流れは、木星/水星と同じ「1作品=1行」の仕組みにそのまま乗せます。
- 足りないもの: ①コアが音声の作品(声・ラジオ)を受けられない(`C/src/works/create.ts` は絵と曲だけ)、②「バティに乗る」見た目(RIDER)が木星と水星だけ、③土星=「つぶやきの星」(物語・昔のコード)と「音楽の星」(ピッカーの文)と「声」(設計)で言葉がバラバラ、④金星のライブ放送は設計では「しない」が昔のコードにはある、⑤法務(声・音楽の権利、年齢)。
- **おすすめ**: 順番は **木星・水星を最後までつなぐ → 星の共通ひな型を取り出す → 土星(先) → 金星(後)**。土星は「その場で聞く・短い」ので軽く、金星は長い音声・続きから再生・保存代が要るので後。最初の公開は **18歳以上だけ**に開き、声や音楽の権利の確認(§6)が終わるまでは本番のお金・公開は止める。
- 追加の画像代は、設計どおりなら**1星あたり約¥340(上限¥400)**。この文書の作成では¥0。

---

## 1. Inventory: what is ALREADY decided / existing

### 1.1 Names, colours, roles (decided)

| Item | Saturn 土星 | Venus 金星 | Source |
|---|---|---|---|
| Kind (work) | `voice` 声 | `radio` ラジオ | `T/planets.ts` `planetOfKind`; `W/lib/planet/planets.ts` |
| Make tool | ボイス魔法 | ラジオ魔法 | `W/lib/planet/planets.ts`, `design/DECISIONS-LATEST.md` §1 |
| Centre / oshi | マイレコード / 推しレコード x8 | マイドーム / 推しドーム x8 (renamed from マイホール 12/19) | same |
| Member colour (`planetColor`) | たまご `#F2CF7A` | コーラル `#F2A58E` | `W/lib/planet/planets.ts`, `design/DECISIONS-LATEST.md` §5c |
| Enjoy mode `consumedAt` | `tap`: plays to the END on the tap card, then auto-collects; swipe skips | `later`: 3 s taste on the card, the show is enjoyed in rooms / on the Moon | `design/spec/planet-saturn.md`, `planet-venus.md`, DECISIONS-LATEST §3 |
| World (owner 12/19) | A "Ring Dunes": golden sand dunes, Saturn rings in the sky; the home = **giant vinyl record with gramophone house at its centre, variant D (turntable + tonearm boardwalk)** | A "Cloud Terrace Radio Town": apricot cloud tops, sunset, paper pennants on antennas; the home = **tube radio with a dome top (variant a)** | DECISIONS-LATEST §1b; both specs |
| Palette | butter gold, sand cream, apricot, soft lilac, warm brown; wipe `#fcdf7b #fbefc7 #ecbe62 #fbd361 #fce99c #fbd363` | apricot, rose, cream, coral, warm brown; wipe `#fbd48d #fbf5d9 #faae65 #fac379 #fbeccb #fabc73` | `W/lib/planet/planets.ts` `paint` |
| Winged frame | **mic-grille ring** (rec. A; B cassette reel, C waveform rim). Must not be a record (Mercury's) | **radio dial** (decided v1.1; rec. look A: cream dial, red pointer, wave arcs) | DECISIONS-LATEST §1; `W/components/frame/planets/{saturn,venus}.ts` |
| Placeholder oshi words (8) | 朗読 / ASMR / アフレコ / 声劇 / モノマネ / ナレーション / 早口ことば / ボイスメモ | 深夜ラジオ / 恋バナ / お悩み相談 / 雑談 / 推し語り / 怖い話 / 勉強ラジオ / おやすみ | `W/lib/planet/planets.ts` `oshiWords` |
| Limits | tap card 60 s (longer plays whole in rooms); 5 s for-sale teaser; optional creator-written captions | up to 60 min per show (rec.); **no live**, recorded only; resume position per listener (rec. yes) | both specs §8 (owner answers pending except the world and home) |
| Template counts | 88 inside, 8 oshi, 88 per oshi, 88 h outside, 8 growth stages (1, 3, 6, 11, 20, 33, 55, 88) | same | `W/lib/planet/planets.ts` `CAPS`, `T/planets.ts` `GROWTH_THRESHOLDS` |
| Showtime | `dunes` background, ring sofa; 15 s chorus per post | clouds-sunset background, speaker sofa; 15 s per post | `W/lib/planet/planets.ts` `showtime`/`sample` |

### 1.2 Status flags (what the code says)

- Both are `available: false` in `W/lib/planet/planets.ts` (Saturn `explore: false`, Venus `explore: false`); `T/planets.ts` `releasedPlanets = ['jupiter','mercury']`; core answers `PLANET_NOT_OPEN` for Venus/Saturn (`C/test/plaza.test.ts` L140, L203).
- **DECISIONS #4** (moon-core/DECISIONS.md): every planet except Jupiter and Mercury is paused until Moon<->Jupiter and Moon<->Mercury are complete; Saturn/Pluto/Venus slices stay as parked lab work, "not deleted, not extended". `OWNER-JA.md` L62 says the same. **This memo is design only and respects that.**
- Moon compass (`MOON-UI.md` L8-25): Saturn (マイレコード) is **down**, reserved, not shown in release 1; Venus has no direction yet (DECISIONS #18: decided when each planet resumes).
- Core DB already allows the planet ids (`plazas_planet_chk` in core migration `0000_init.sql` L124 lists all 8), so no schema change is needed to *name* them.

### 1.3 Assets that already exist (do not regenerate)

| Asset | Path | Note |
|---|---|---|
| Sky/picker globes (GPT-Image, 768 px) | `W/public/planet-picker/` (Saturn "pastel stripes + record-groove rainbow ring", Venus "gold-peach clouds + little dome"); `design/spec/planet-picker.md` §3 | Saturn `GLOBE_SCALE` 1.36, Venus 1.06 (`W/lib/planetPicker/config.ts`) |
| Painted home boards (3 directions each) | `design/style-ac/planetmini/p3boards/out/{saturn,venus}-{a,b,c}.webp`; round 2 `p3r2/out/sat-*`, `ven-*`, sheets `p3r2/sheets/{saturn,venus}-r2-sheet.jpg` | owner chose from these |
| Home objects (mine / ride / seat) | `design/cast/home-objects/{saturn,venus}-{mine,ride,seat}.{jpg,png}`, `W/public/ac/objects/*.webp` | 2D style-AC set |
| Sky / stage / flow / sample art | `W/public/ac/sky/saturn/c0..c6,plate`, `ac/sky/venus/c0,plate`, `ac/stage/{saturn,venus}.webp`, `ac/flow/{saturn,venus}.png`, `ac/sample/{saturn,venus}/p1..p8.webp`; time-of-day `design/cast/home-set/tod/` (Saturn morning/evening/night, Venus morning/day/night) | Venus sky is thinner (one card) |
| Arrival still | `design/cast/arrival/arr-venus.jpg` (no Saturn one found) | |
| Lab ground tiles | `W/public/lab/planet/{saturn,venus}/tex/c-ground.webp, c-bark.webp` | `groundTexDir` in config |
| Bati forms (3D) | Venus: `W/public/lab/planet-mini/venus-cloud.glb`, `bati-venus.glb`; Saturn: ringed ball built from `bati-moon-v2.glb` + ring (`createPlanetMini 'saturn'`), `saturn-front/back.webp` | `rider.form` set; friend kits `ring` (~520 tris) and `cloudseat` (~420 tris) specified in `planet-characters.md`, **not built** in `W/lib/trip3d/friendKits.ts` unless noted by that file |
| Music / sound | `design/bgm/saturn-home-source.mp3`, `design/bgm/saturn-cypher-source.mp3`; ride beats `design/beats/ride/{rsaturn,rvenus}-{ace,minimax}/track.mp3` | no Venus home BGM found; all are lab/source material, licence/origin of the generated tracks must be recorded before use (§6) |
| Voices (story) | `design/story-voices-round40-saturn.json`, `-saturn-sushimon.json`, `-round37-plaza.json`; **do not edit `design/story-voices.json`** | the story calls Saturn 「つぶやきの星」 (day 3, たこ焼きブラザー/シスター, コロリン voice balls) |

### 1.4 Existing code (old API / web, parked)

| Area | Where | What it is |
|---|---|---|
| Saturn old server | `S/saturn/{saturn.controller,saturn.service,plaza.service}.ts`; migrations `0008_saturn_social`, `0011_saturn_plazas`, `0012_saturn_photo`, `0025_saturn_room`, `0057_person_hides_saturn_plazas`, `0060_saturn_plaza_pictures`; tables `saturn_posts` (voice post, `voice_audio_url`, `scope`, `room`), `saturn_plazas` + members (**a chat room, NOT the plaza**, INVENTORY.md L198) | FREEZE |
| Saturn web (old) | `W/components/saturn/*` (KororinWorld, PlazaMap, SaturnLesson), `W/components/planetTemplate/saturn/*`, `W/lib/planetTemplate/saturn.ts`, `W/components/planetHome/SaturnBallScene.tsx` (rolling kororin balls; "Saturn rolling" special rule is explicitly postponed, DECISIONS-LATEST L28), `W/components/player/SaturnRecord.tsx`, lab `/lab/trip-saturn`, `/lab/kororin-slime` | voice "kororin" balls with speech bubbles, 88 h lifetime constant `SATURN_LIFETIME_HOURS` |
| Kororin | migrations `0028_kororin_voice`, `0045_kororin_choice`, `0046_kororin_pic`; `S/look/kororinQa.ts` | member's voice-ball character; old characters (puni, kororin, butterfly) are "open until the owner explains the story" (DECISIONS-LATEST L194) |
| Venus old server | `S/radio/radio.{controller,service}.ts`; tables `radio_shows`, `radio_lives`, `radio_messages` (OLD-SERVER-INVENTORY L94; migration `0033_radio_bluena`) | recorded shows **and live** + messages |
| Venus web (old) | `W/components/venus/{VenusLesson,VenusTutorial,VenusWorld}.tsx`, `venus/radio/{Booth,RadioWorld,ShowArt,WaveSky}.tsx`, `W/components/player/{VenusRadio,VenusShow,VenusInk}`, `W/components/dj/VenusDj.tsx` (DJ with your own saved songs, client 2026-10-12) | story day 7 = Venus lesson (booth mixer) |
| Planet config + PlanetKit | `W/lib/planet/planets.ts` (`PLANETS.saturn`, `PLANETS.venus` complete data entries), `W/lib/planet/{conformance,skyDisc,warp}.ts`, `W/components/planet/{dunes,dome}/*World.ts` + `cloudWake.ts` (Venus cloud wake), `W/components/planetPicker/*`, `W/components/planet/warp/*` | world styles `dunes` and `dome` exist as code stubs; `reef` (Mercury) is the worked example |
| Core | `T/planets.ts`, `T/work.ts`, `C/src/works/*`, `C/src/plazas/*`; Bluena = `collects`, `collect_folders` (migration `0012_bluena_collect.sql`, CONSISTENCY-PLAN F2) | planets list present; only `art` and `song` have a main media mapping |
| Tier rules | `T/profile.ts` `TIER_RULES` (elementary `planets:false`; junior_high / high_school / adult `planets:true`), `W/lib/profile/tier.ts`, `C/src/profile/service.ts` L208 `AGE_RESTRICTED` | nothing planet-specific below the tier flag |
| Shared kind maps | `packages/shared/src/moonWorks.ts` L371-377 `PLANET_WORD`, `HOME_PLACE` (saturn `レコード`, venus `ブース`) | **`ブース` conflicts with マイドーム** (see §2) |

---

## 2. Gaps

| # | Gap | Where | Impact |
|---|---|---|---|
| G1 | Core refuses Saturn/Venus (`releasedPlanets`), and `C/src/works/create.ts` `MAIN_MEDIA` has only `art`, `song` (no `voice`/`radio` audio mapping, no duration cap per kind) | `T/planets.ts`, `C/src/works/create.ts`, `C/src/works/mapping.ts` | no Saturn/Venus work can be made or flown on the core |
| G2 | Rider (user on Bati) exists only for Jupiter (straddle) and Mercury (cavity); Saturn ring-ball and Venus cloud have no mount, pose, seat or QA numbers | `RIDER.md`, `W/lib/rider/*` | the "how the user appears" screen is missing |
| G3 | Naming drift: Saturn = 「つぶやきの星」 (story) vs 「音楽の星」 (`PICKER_WHAT` in `W/lib/planetPicker/config.ts`; wrong, music is Mercury) vs 「声」 (config); Venus `HOME_PLACE` 'ブース' vs マイドーム | listed files | users read contradicting words |
| G4 | Venus **live** radio exists in old code and old DB, but the design says recorded only (spec §8 Q4) | `S/radio`, `planet-venus.md` | must stay off; live = new game rule + moderation |
| G5 | Friend kits `ring` / `cloudseat` and Showtime seats/backgrounds (ring sofa, speaker sofa) are spec only | `planet-characters.md`, both specs | needed for the plaza crowd |
| G6 | New data: resume position per (user, work); audio duration/size per kind; voice-ball (kororin) role unclear after the core rebuild | venus spec §8 Q3; DECISIONS-LATEST L194 | small tables, needs owner OK |
| G7 | Generalised timed-media player (Mercury `lib/planet/songPlayer.ts`) with `full-on-tap` mode and waveform ring (Saturn), dial player with resume (Venus) | both specs §5 | the two genuinely new UI parts |
| G8 | Web "send/post to planet" action (`POST /v1/works/:id/post`) has no caller yet; "keep from room" to core unverified | CONSISTENCY-PLAN F7 / G11 / F2 | affects every planet, so blocks Saturn/Venus too |
| G9 | Legal: voice and music rights, voiceprint/voice-clone consent, 18+ gating, お悩み相談 safety (see §6) | `LEGAL-TODO-JA.md` has nothing voice/music-specific | blocks real launch, not design |
| G10 | Sky: Saturn/Venus show Jupiter's disc as the exit planet; ring meshes for Saturn/Venus rings not done (`SKY-PLANET-LOOK.md` L34-36); colour-blind pair Venus coral vs Saturn tamago needs an icon (`MEMBER-COLOR.md` L88) | listed | small, art + code |
| G11 | Venus has one sky card (`ac/sky/venus/c0`), Saturn has seven | `W/public/ac/sky/` | minor art top-up |

---

## 3. Proposed concepts

Common rules for both: the planet is **data + a player** (`new-planet-recipe.md`); a work is one `works` row (DECISIONS #1); 18+ first launch; everything a user makes goes to **their Bluena first** (made row) and is only *sent* (飛ばす) to the planet deliberately (planet = kind, never chosen); keeping others' work = **collect into Bluena** (final, DECISIONS-LATEST §3), creators never see who kept; sending to a friend = the existing Bluena work-card in chat (`moonchat/BluenaSheet`, F4). Arrival: warp from the sky picker or the Moon (same landing motion as Jupiter/Mercury, and the Moon arrival the owner asked for after the temple rocket; data = `paint.wipe` + a landing shot, no new system).

### 3.1 Saturn 土星 (voice) — options

| | **A. Ring Dunes Record Plaza (REC.)** | B. Echo Canyon relay | C. Whisper Ring (quiet room) |
|---|---|---|---|
| Idea | Voice clips (≤60 s) fly round the gramophone-house record for 88 h; tap = hear it fully, auto-collect; swipe = skip. Oshi records = 8 voice genres. Matches the decided world, home and frame | Same shell, but every clip can get a short **voice reply** that chains (echo / duet) | A calm night variant: ASMR / ねむり / 朗読 only, headphone-first, no autoplay crowd |
| User does | Records or imports a voice clip (made with Bati chat or the app's recorder), picks a cover jacket, optional caption, sends it; listens, collects, visits friends' records | As A + replies | Listens, collects, sleeps to it |
| Content types | voice clip (+ jacket image, optional creator caption) | clip + reply clip | long-ish ambient voice (needs the 60 min of Venus' infrastructure) |
| Risk | low; one new player mode | high: reply chains = harassment/moderation surface, more rules | overlaps Venus "おやすみ" |
| Verdict | **Recommended**; B only as a later "reply" game rule; C stays as an oshi-record word (ASMR) | later | later |

Details for A:
- **Purpose**: the "voice tweet / voice drop" place (story: つぶやきの星; keep that tone and fix the picker word to 声の星).
- **Collect**: tap card plays to the end → auto-collect into Bluena as `voice` (made/collected rows, folders as for art/songs). **Send**: voice card in chat via the existing work-card (plays inline in the chat card, 60 s). **My Tree / other planets**: a voice can be put in a Bluena folder with songs/art and shown in the user's own マイレコード; later "use as the voice of a Mercury song" only as an idea (not now).
- **Appearance (mount)**: the **ringed-ball Bati**; options: (1) *sit in the top dip, legs over the ring edge, hands on the ring* (rec.; matches the finished `createPlanetMini 'saturn'` form and the Mercury "sit in" pose, so most pose tuning is reusable); (2) *stand on the ring like a surf deck* (more dynamic, more clip risk with hems); (3) *hug the ball from behind* (cute, hides the avatar). Rider seat height needs the same height-field + clip QA as RIDER.md §5.
- **Mood**: warm late-afternoon, matte gold, soft lilac sky, wind + far choir hum (no words); wake = curved sound-ripple dabs on sand; Showtime = dunes + ring sofa.
- **Sound**: reuse `design/bgm/saturn-home-source.mp3` as home bed if the owner likes it (origin to confirm); UI sounds shared; voice always starts by explicit tap/auto-play only on the active tap card (never a crowd of voices).

### 3.2 Venus 金星 (radio) — options

| | **A. Cloud Terrace Radio Town (REC. as the shell)** | B. Mailbag / お便り radio | C. DJ Booth maker |
|---|---|---|---|
| Idea | Recorded shows (≤60 min) on cloud tops; 3 s taste on the card, full listening in the rooms/Moon with dial player, ±15 s, speed, **resume**; oshi domes = 8 show genres | Shows invite listeners to send a voice/text "letter" to the host (host reads it in the next show) | A **show maker**: the user mixes a voice intro (Saturn style), their own/AI-made songs (Mercury style) and stickers into one show (old `VenusDj`, `Booth`, `BoothMixer`) |
| Role | the place | social loop | how shows get made |
| Risk | long audio = storage mana, streaming, resume table | moderation of incoming messages; connects to chat | music rights if others' songs are used |
| Verdict | **Recommended as the planet** | later (needs chat rules) | **Recommended as the maker inside A**, limited to the user's own works |

Details for A+C:
- **Purpose**: "my own radio show" — the place where voice and music meet. Venus is the planet that **consumes other planets' content**: a show can contain the user's own Saturn voice clips and Mercury songs from Bluena (own works only at first; collected works of others are NOT embeddable until licence is decided, §6).
- **Collect**: card taste → auto-collect as `radio`; Moon is where the show is listened to and triaged (`consumedAt 'later'`). **Send**: a show card in chat (plays the same 3 s taste, full in the Bluena sheet). **Resume**: stored per user+work (one small table).
- **Appearance (mount)**: the **cloud Bati** (`venus-cloud.glb`, no wings). Options: (1) *sink to the waist in the puffs, hands on the cloud edge* (rec.; same friend-kit idea `cloudseat`, low clip risk, soft); (2) *lie back on a cloud sofa wearing headphones* (very "radio", but the avatar is hard to read); (3) *sit on the dial-shaped cloud with a mic* (cute, needs a prop). Keep it distinct from Jupiter's cloud sofa seat and winged Bati.
- **Mood**: sunset apricot, warm peach sky, paper pennants on antennas (matte, no neon, no glow), soft radio static that tunes into a jingle near a dome; wake = cream cloud puffs (`W/components/planet/dome/cloudWake.ts` exists). Showtime = speaker sofa.
- **Sound**: the radio dial sweep as the UI tune sound; a short station-jingle per oshi dome (generated, own-source only); ride beat `design/beats/ride/rvenus-*/track.mp3` exists as a candidate home bed.

### 3.3 How the two connect to the rest

| Link | Saturn | Venus |
|---|---|---|
| Bluena (collect) | voice kind rows; plays inline in the sheet | radio kind rows with resume position |
| Friends / chat (send) | work-card, inline 60 s playback | work-card with cover + taste; open full in Bluena sheet |
| My ○○ (home) | マイレコード, 88 inside, grows by grooves | マイドーム, 88 inside, grows hall → dome |
| Other planets | voice clips can be used in Venus shows | shows can use own songs (Mercury) and voice (Saturn) |
| Moon | Bluena dome shelf shows voice as round record thumbnails | radio is enjoyed on the Moon sofa (triage: keep in a folder or release) |
| Story | day 3 Saturn home / day 7 Venus lesson exist in the **old** story; they move last (DECISIONS #21) | |

---

## 4. The shared planet template (data-driven)

A planet = one data entry + assets + at most one player (already the rule in `new-planet-recipe.md`; Saturn/Venus entries exist). What the template still needs to be truly data-driven:

| Layer | Needed (present?) | For Saturn/Venus |
|---|---|---|
| Config | `PlanetConfig` (names, kind, colour, `consumedAt`, `sample`, `oshiWords`, `world.style`, `rider`, `showtime`, `growth`, `paint`): present in `W/lib/planet/planets.ts` | done; needs `available` only |
| Core planet table | `releasedPlanets` + per-kind rules (`mainMedia`, `maxSeconds`, `maxBytes`, `consumedAt`): **partly** (`T/planets.ts`); add `kindRules` table beside `planetOfKind` | new data |
| Work kinds | `voice`/`radio` main-media mapping, probe duration at upload (core validates, never converts, DECISIONS #6) | new |
| Player | one timed-media player with modes `sample` (3/5 s), `full-on-tap`, `full-with-resume` | Saturn waveform ring, Venus dial |
| Mount | `rider.form` + `RIDER.md` pose/mount entry + friend kit | G2/G5 |
| World | `world.style` painter, door, growth stages 0/4/8 GLB or procedural, wake, sky | `dunes`, `dome` exist as stubs |
| Frame | one frame file per planet, never repeated | exist as theme files |
| Rooms / Showtime | roomTheme painters, seat, background | specs |
| Gate | server flag per planet + tier minimum (§6 Q1) | new (data) |
| Checks | `planet-check --planet <id>` (`W/lib/planet/conformance.ts`) | run at the end |

### 4.1 Asset list (per planet, to build later)

World ground tile (exists), sky ring/band card(s), home GLB (3 stages 0/4/8 or procedural), 8 oshi homes (procedural), door, word flag/pennant, frame art, friend kit (code), ring/dial player art, room painters (code), Showtime backdrop + sofa, rider seat/pose entry, arrival still + wipe, home BGM + 2-3 UI sounds, picker globe (exists), 8 sample covers (exist).

### 4.2 Cost classes (no spending now)

| Class | Meaning | Typical items | Cost |
|---|---|---|---|
| C0 | code / procedural / data | friend kits, doors, wake, flags, players, room painters, rider pose, config, kind rules | ¥0 |
| C1 | one cheap image | ground tile, sky card, frame, arrival still | ~¥4-8 each |
| C2 | one Tripo GLB | home GLB, sofa | ~¥66 each |
| C3 | growth key stages (0/4/8) | home at three stages | ~¥130 |
| Audio | generated BGM/jingle | per planet | unpriced here; owner to approve; record provider and licence |

Spec totals: Saturn ≈ ¥340, Venus ≈ ¥340 (cap ¥400 per planet, ¥3,000 for all, DECISIONS-LATEST §1); a lot of the C1/C2 art already exists as boards/sets (§1.3), so real new spend may be lower. Runtime cost: voice is tiny; **radio audio storage is the real cost** (about 2.5 mana per GB-month, DECISIONS #7): one 60-min mono 64 kbps show ≈ 29 MB ≈ 0.07 mana/month (estimate; the app export defines the file, DECISIONS #6).

### 4.3 What can only be decided after Jupiter and Mercury are fully wired

1. The rider look for any planet (owner iPad check **D1** in RIDER.md pending) — fixes the mount recipe Saturn/Venus copy.
2. The Bluena item shape (CONSISTENCY-PLAN G8) and the web 飛ばす action (G11): the audio rows reuse them.
3. Mercury's song player and 88 h flying/inside on the core (F8): Saturn/Venus players are modes of it.
4. Per-kind limits and the mana price of audio making/storage once real song numbers exist.
5. Plaza budget on iPad (crowd-budget numbers, `rider/crowd-budget.json`) before adding two more crowds.
6. Moon compass direction for Venus and activation of Saturn "down" (MOON-UI).

### 4.4 Recommended order

1. Finish J/M wiring (G8, G11, F8, rider D1). 2. Extract the **template**: kind rules table + generalised timed-media player + planet gate flag (works for Mercury unchanged). 3. **Saturn** first (short clips, `consumedAt tap`, lightest storage, the world/home decided, rider = Mercury-like sit-in). 4. **Venus** second (long audio, resume table, mana storage, Showtime speaker sofa, DJ-maker restricted to own works). 5. Story day 3 / 7 rebuilt on the new core, with the rest of the story (last).

---

## 5. Safety, age and legal (18+ first launch)

- Tier rules today: `planets:true` for junior high, high school and adult (`T/profile.ts` L167-172). For the first launch the memo recommends a **per-planet minimum tier = adult** for Saturn/Venus (a data flag next to the existing flag set in `C/src/config.ts`), regardless of what the tier table says for Jupiter/Mercury. Under-18 and 15-17 rules (friends-only, guardian flow) stay as decided in DECISIONS-LATEST L149-151 and are not built; do not invent them.
- Voice is personal data and a voiceprint; the story already clones voices (day 2). **Legal items to add to `LEGAL-TODO-JA.md` (all "to confirm", none decided):** L-V1 consent and wording for voice recording/cloning and impersonation ban; L-V2 music in radio shows (own works only vs. other people's songs; JASRAC/NexTone, 著作隣接権, レコード製作者 rights); L-V3 3rd-party voices/jingles used in generated beds (origin of `design/bgm`, `design/beats` tracks); L-V4 the 8-yen sale of voice/radio works (same L6 payout rules); L-V5 お悩み相談 / 恋バナ / 怖い話 shows: crisis notice (support lines), no medical/legal advice claim; L-V6 retention and deletion of audio on退会 (`purgeUser` covers uploaded files already, verify for audio); L-V7 live broadcasting (not planned; if ever, separate review).
- Content safety: every voice/radio work goes through the existing media check and `check_state` hold (ACCOUNT-SAFETY); report button on every work; 18+ adult-only words (ASMR, 恋バナ, 怖い話) need an explicit "not for minors" tag if any minor tier is later opened; no automatic transcription at launch (privacy), captions only if the creator writes them.

---

## 6. Questions for the owner (recommended answers)

| # | Type | Question | Recommended answer |
|---|---|---|---|
| 1 | legal / taste | Open Saturn and Venus at first launch to 18+ only? | **Yes**, adult tier only; widen after the legal review (L-V1..V7) |
| 2 | taste | Saturn = 「声の星」 (fix the picker text 「音楽の星」 and the story word 「つぶやきの星」)? | Use **声の星 / 声をとばす星**; keep "つぶやき" as the tone, not the name |
| 3 | taste | Saturn mount: sit in the top dip with legs over the ring? | **Yes (option 1)** |
| 4 | taste | Venus mount: sink to the waist in the cloud puffs? | **Yes (option 1)** |
| 5 | taste | Venus show maker (booth) uses only the user's own voice and songs? | **Yes, own works only** |
| 6 | money | Max voice clip on the tap card / max show length? | **60 s / 60 min** (as in the specs) |
| 7 | money | Resume position per listener (one small table)? | **Yes** |
| 8 | taste | Live radio? | **No** (recorded only); turn off the old live code paths when Venus resumes |
| 9 | taste | Frames: Saturn mic-grille ring, Venus radio dial? | **Yes** |
| 10 | money | Image/3D spend per planet when the time comes? | **≤¥340 each as specced** after reusing existing boards; ask before more |
| 11 | taste | Home BGM: use `design/bgm/saturn-home-source.mp3` and the ride beats as the starting point, if their origin/licence is clear? | **Yes, after the origin is recorded** |
| 12 | order | Saturn before Venus, both after Jupiter/Mercury are fully wired and the template is extracted? | **Yes** |
| 13 | legal | Kororin voice balls and other old characters: keep, rename, or retire in the new core? | **Retire from the product** until the story is rebuilt (DECISIONS-LATEST L194 stays open) |
| 14 | taste | Moon compass: Saturn down (decided), Venus direction? | **Venus: lower right** (mirrors Jupiter lower-left); decide when it resumes |
| 15 | taste | Colour-blind pair Venus coral / Saturn tamago: planet icon next to the name everywhere? | **Yes** (`MEMBER-COLOR.md` §7) |
