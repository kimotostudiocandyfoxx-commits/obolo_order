# Official sticker shop: design (2026-12-20)

**Status:** DESIGN + data-format groundwork only. Nothing is built into the chat or the core; **no paid call, no image generation, 0 yen spent**. Code added: `apps/web/lib/motionsticker/script.ts` (+ `script.examples.ts`, `script.test.ts`; 23 tests green with vitest 2 / tsc strict).
Builds on `MOTION-STICKERS.md` (sheet format, limits, defaults), `STICKERS-DESIGN.md` (klein edit, gates), `M2-NOTES.md` + `DECISIONS.md` #7, #12, #14 (mana, fee, margin). Fictional / synthetic faces only, never real people's photos.

## 0. 日本語まとめ（やさしく）
- **ユーザーが自由に作るのはやめる。** 運営が、たくさんの「公式ステッカー」を高品質で作り置きする（おこり方×いろいろ、笑い方×いろいろ）。
- 公式ステッカーは **「台本（sticker script）」** で動く。台本＝どの絵をいつ見せるか、文字をいつ・どう出すか（ドン！と出す、1文字ずつ、大きさ）、カメラ（寄る・引く・揺れる・コマ割りのカットイン・色味）。**台本は1回だけ運営が書き、全員で共有**。ふつうのチャットアプリより演出が強くなる。
- **自分の顔**は、買った（解放した）ときに画像生成で入れる。同じ人・同じステッカーは1回だけ生成して保存（再利用）。
- **枚数は固定しない。値段は全部 ¥8 で統一**（8円を超えるステッカーは作らない）。1枚あたりの「作る原価」の上限は約¥7.14（決済手数料3.6%と8%の上乗せを引いた額）。キー絵1枚あたりの見積り（¥0.161×リトライ1.5倍）で計算すると、**キー絵は最大27枚**まで。枚数が少ない（4〜8枚）ステッカーは原価が安く、その差額（利益）が、作り直し・品質チェック失敗・返金を支える。少ない枚数でも、動きはコード（拡大・揺れ・文字演出）で補うので高品質にできる。
- 最初の無料の3つ（ふつうに話す／うれしく話す／おどろいて話す）は今のまま。ローンチは約60個（10感情×6）。
- 先に決めたいこと（第9章）：顔データの法務、価格、顔を変えたときの作り直し、など。**法務は私は決めません（第7章はリストだけ）。**

## 1. Concept and why
| Why | How the design answers it |
|---|---|
| **Quality control** | Free-form user stickers gave odd shapes and uneven art. Official stickers are authored once by us, QA'd once on a neutral reference character, so every buyer gets the same craft; the per-user step only swaps the face/figure identity. |
| **Safety / moderation** | No user-supplied picture, prompt, text or motion enters a sticker. The only user input is *their own already-registered profile face* (already screened at profile creation) plus their typed chat line, which is rendered as plain text by our own code. This removes the whole "moderate user-made stickers" problem (MOTION-STICKERS §5.4) and the face-swap-of-others problem (only the account's own registered head is ever used). |
| **Brand** | One consistent look + direction language (zoom, cut-in, slam text). Stickers are the Moon chat's signature, not a generic emoji pack. |
| **Money** | A small, honest, cost-plus price in mana (DECISIONS #7, #14), one sink for monthly mana that otherwise expires. |
| **Differentiation** | Text and camera are part of the sticker (a "sticker script"), so one tap gives a staged beat: ゴゴゴ + push-in + red tint + shake. |

## 2. The sticker script (data format)
Code: `apps/web/lib/motionsticker/script.ts` (types, `validateStickerScript`, `keyAt`, `zoomAt`, `clipMs`, `COST_BUDGET_YEN`, `MAX_KEYS`, `estimateCostYen`, `SHEET_BUDGET`, `SCRIPT_LIMITS`). Pure; no UI; strict (unknown fields are errors).

### 2.1 Principles
- **Script = same for everyone; sheet = per user.** The script holds the *layout* of the sheet (`keys`, `cols`, cell size), never its URL. `user_stickers` stores the per-user sheet URL.
- **Frame-count agnostic (owner 2026-12-20).** The picture timeline is a list of **steps**; each step shows one **key picture** (index into the sheet) for `ms` (default `1000/fps`) and says how to reach the next one: `cut` (hold, then switch), `cross` (crossfade), or `tween` (code in-between: the key picture is moved/squashed/stretched/rotated by `xf`, eased by `ease`). The same key can appear many times. So a sticker can be 4-8 generated pictures with the *code* (tween, squash/stretch, shake, zoom, text staging) doing most of the motion, or up to 27 (the cost cap, section 2.2). `fps` is per sticker (4-24); per-step `ms` gives per-frame durations.
- **The 6x4 sheet is just a 24-key packing** (`colsFor(24) = 6`), kept because the 3 free defaults use it. Any other count uses a near-square grid (`rows = ceil(keys/cols)`), so the size follows the frame count. There is ONE size budget per sticker (section 2.2). `MOTION_LIMITS` in `spec.ts` is unchanged and still governs the free default sheets.
- **Cues are time-based** (ms from script start): text, camera, optional sound.
- **Accessibility / reduced effects:** `reducedKey` = the one key picture to show; with effects reduced, the chat shows that picture + the message as plain text and ignores `steps`, `camera`, `sound`, text modes. Same fallback when the reader does not know the script version (`v` mismatch), when the sheet failed to load, and for the "only ~6 animate at once" cap. Tint is capped (alpha <= 0.35, >= 250 ms, <= 3 cues) and shake (<= 4 % of stage width, 4-16 Hz, <= 900 ms total): nothing can flash more than 3 times a second.
- **Versioning:** integer `v` (now 1). Readers refuse unknown `v` and show the fallback. Additive changes (new enum value, new optional field) bump `v` only when old readers would mis-render; the catalogue stores the script as JSON text so old versions stay playable (`sticker_scripts.v`).

### 2.2 One flat price, one cost budget (owner 2026-12-20: every official sticker costs exactly ¥8)
No tiers. The validator estimates what a script costs to make and **rejects any script over budget**, so a sticker that would cost more than ¥8 cannot exist in the catalogue.
- Price rule (M2): `ceil(cost / (1 - 3.6 %) x 1.08)`. Inverting for ¥8: **max generation cost = 8 x 0.964 / 1.08 = ¥7.14**.
- Estimate (`estimateCostYen`) = `keys x ¥0.161 x 1.5 (assumed retry factor) + ¥0.161 (face-fit preview) + ¥0.4 (vision QA)` = `keys x 0.2415 + 0.561`.
- Cap: 27 keys -> 6.52 + 0.56 = **¥7.08 (fits)**; 28 keys -> ¥7.32 (rejected). **`MAX_KEYS = 27`** (`COST_BUDGET_YEN`, `COST_MODEL` in code; if Runware's price or the measured retry factor changes, the cap moves with the constants).
- **Fewer keys is allowed**: the price stays ¥8, our cost falls (4 keys ~¥1.5, 8 keys ~¥2.5, 12 keys ~¥3.5). That gap is deliberate healthy margin: it pays for retries above the 1.5 assumption, QA failures, the free previews and refunds on failed jobs, so the average catalogue stays profitable even when a few stickers run hot.
- **Size budget per sticker:** sheet file <= 400 KB (the same cap as the free defaults), decoded <= 12 MB (a 6x5 sheet of 256x384 cells = 11.8 MB, the largest a 27-key sticker needs); cell <= 256x384. Script length <= 2.5 s, <= 48 steps, <= 12 text cues, <= 10 camera cues, <= 4 sound cues, literal effect word <= 8 chars.
The three free defaults (pack `default`, 24 keys, 6x4) are unchanged and are free, not sold.

### 2.3 Schema (summary; the TypeScript is the source of truth)
```
StickerScript { v:1, id, title:{ja,en?}, emotion, pack,
  sheet:{keys, cols, cellW, cellH}, fps(4-24), loop, durationMs(<=2500, >= clip), reducedKey,
  steps: KeyStep[]  { key, ms?, blend?:'cut'|'cross'|'tween', ease?, xf?:{dx,dy ±0.15, sx,sy 0.7-1.4, rot ±20} },
  text:  TextCue[]  { t, dur, from:'message'|'literal', literal?(<=8), mode:'fade'|'pop'|'type'|'slam'|'rise'|'shakeIn',
                      split:'none'|'char'|'word'|'line', staggerMs?, scale 0.6-3, weight 400|500|700|900, pos:{x,y 0-1}, align?, tilt?(±15) },
  camera: CameraCue[] { kind:'zoom'{scale 0.8-2.5 (absolute), focus} | 'shake'{amp<=0.04, hz 4-16} | 'hold'{<=400ms, freezes steps+camera}
                      | 'cutin'{shape:'bars'|'diag'|'circle', scale, focus} | 'tint'{color, alpha<=0.35} | 'pan'{to},  t, dur, ease? },
  sound?: {t, sound:<bank id>, gain 0-1}[] }      // sound: LATER, our own bank only, off when reduced
```
Push = `zoom` with scale > 1; pull = scale < 1. Easings: linear, easeIn, easeOut, easeInOut, backOut, elasticOut, steps. The message text is always the user's own line (`from:'message'`; at least one cue must show it); `literal` is a fixed effect word of the sticker.

### 2.4 Three examples (all pass `validateStickerScript`; same objects as `script.examples.ts`)
**angry-A** (6 keys: tween squash/stretch + zoom + red tint + hit-stop + shake):
```json
{"v":1,"id":"angry-a","title":{"ja":"ぷんぷん詰め寄り","en":"Stomp-up fury"},"emotion":"angry","pack":"daily",
 "sheet":{"keys":6,"cols":3,"cellW":256,"cellH":384},"fps":12,"loop":false,"durationMs":2400,"reducedKey":5,
 "steps":[{"key":0,"ms":300},
  {"key":1,"ms":250,"blend":"tween","ease":"easeIn","xf":{"dy":0.04,"sy":0.92,"sx":1.06}},
  {"key":2,"ms":250,"blend":"tween","ease":"backOut","xf":{"dy":-0.06,"sy":1.1,"sx":0.95}},
  {"key":3,"ms":400,"blend":"cross"},{"key":4,"ms":500,"blend":"cut"},{"key":5,"ms":700,"blend":"cross"}],
 "text":[{"t":300,"dur":2100,"from":"message","mode":"slam","split":"none","scale":1.4,"weight":900,"pos":{"x":0.5,"y":0.78},"align":"center"},
  {"t":700,"dur":900,"from":"literal","literal":"ゴゴゴ","mode":"shakeIn","split":"char","staggerMs":60,"scale":1.8,"weight":900,"pos":{"x":0.18,"y":0.22},"tilt":-8}],
 "camera":[{"kind":"zoom","t":0,"dur":900,"ease":"easeIn","scale":1.7,"focus":{"x":0.5,"y":0.3}},
  {"kind":"tint","t":300,"dur":1200,"color":"red","alpha":0.22,"ease":"easeInOut"},
  {"kind":"hold","t":1000,"dur":160},{"kind":"shake","t":1000,"dur":400,"amp":0.02,"hz":12},
  {"kind":"zoom","t":1600,"dur":700,"ease":"easeOut","scale":1,"focus":{"x":0.5,"y":0.5}}]}
```
**laugh-B** (12 keys at 10 fps, two keys held 200 ms, tail hold; chars pop in one by one; steps abbreviated here, full list in code):
```json
{"v":1,"id":"laugh-b","title":{"ja":"おなかを抱えて爆笑"},"emotion":"laugh","pack":"daily",
 "sheet":{"keys":12,"cols":4,"cellW":256,"cellH":384},"fps":10,"loop":false,"durationMs":2500,"reducedKey":4,
 "steps":[{"key":0},{"key":1},"...",{"key":5,"ms":200},{"key":6,"ms":200},"...",{"key":11},{"key":11,"ms":700,"blend":"cross"}],
 "text":[{"t":150,"dur":2300,"from":"message","mode":"pop","split":"char","staggerMs":40,"scale":1.2,"weight":700,"pos":{"x":0.5,"y":0.8},"align":"center"},
  {"t":400,"dur":1200,"from":"literal","literal":"ぎゃはは","mode":"rise","split":"word","scale":1.6,"weight":900,"pos":{"x":0.8,"y":0.25},"tilt":6}],
 "camera":[{"kind":"zoom","t":0,"dur":500,"ease":"backOut","scale":1.25,"focus":{"x":0.5,"y":0.4}},
  {"kind":"shake","t":500,"dur":600,"amp":0.012,"hz":9},{"kind":"tint","t":400,"dur":900,"color":"gold","alpha":0.18},
  {"kind":"zoom","t":1500,"dur":800,"ease":"easeInOut","scale":1,"focus":{"x":0.5,"y":0.5}}]}
```
**default-talk** (FREE default, unchanged: 24 keys, 6x4, 12 fps, loop, no camera, text just fades in):
```json
{"v":1,"id":"default-talk","title":{"ja":"ふつうに話す"},"emotion":"neutral","pack":"default",
 "sheet":{"keys":24,"cols":6,"cellW":256,"cellH":384},"fps":12,"loop":true,"durationMs":2000,"reducedKey":0,
 "steps":[{"key":0},{"key":1},"...",{"key":23}],
 "text":[{"t":0,"dur":2000,"from":"message","mode":"fade","split":"none","scale":1,"weight":500,"pos":{"x":0.5,"y":0.85},"align":"center"}],"camera":[]}
```
(In the real files `steps` is the full list; `uniformSteps(24)` builds the default one.)

## 3. Catalogue structure
- **Emotions (10 + neutral):** happy, laugh, angry, sad, surprised, shy, thinking, love, smug (+ neutral for the free defaults). Existing 8 chat slots map 1:1 (`SLOT_NAMES`); `love` and `smug` are new.
- **Variants:** letter suffix per emotion: `angry-a` ... `angry-f`; each variant is a different *way* (angry: stomp-up, silent glare, table-flip puff, pout, dark aura, finger-point). Laugh: belly, tears, snort, silent-shake, evil, giggle. Ids are `<emotion>-<letter>` (<= 40 chars, lowercase); the Japanese title is the display name.
- **Packs:** 'default' (3 free), then themed packs of 6 (one per emotion at launch: "ふだん", "ぷんぷん", "ゲラゲラ" ...), purely for browsing. **No rarity, no gacha, no ranking, no "popular" sort**; shelf order is fixed by us (emotion order, then letter).
- **Launch size:** ~60 = 10 emotions x 6 variants. Mix by key count, e.g. ~30 with 4-8 keys, ~24 with 9-16, ~6 with 17-27; all ¥8.
- **Ops authoring pipeline (reuses `scripts/stickers/make.mjs` gates + `motion-pack-defaults.mjs` key-pose logic):**
  1. Write the script JSON (validator in CI) and a one-line pose list per key ("hands on hips, glare, mouth closed").
  2. Render the **base animation once** on a neutral reference character (klein edit from the reference chibi, ~¥0.16/key) -> approve by eye in `/lab/moon-chat`.
  3. Freeze it as the template: per key a prompt + seed + base picture. Per-user render (section 4) re-runs each key as an edit with the *user's* chibi as reference, same prompt, so poses stay.
  4. Head-size normalisation, skin normalisation, hold/tween handled by script (not baked), pack sheet, `checkMotionSheet`-style size check + cost estimate.
- **QA checklist per sticker:** script validates; reduced picture is a clean standing pose (the existing defaults' posters were crouching); loop seam if `loop`; text never covers the face at its `pos` (check at 4 text lengths: 1, 8, 24, 60 chars; long text shrinks/wraps by rule); no cue exceeds the safety limits; 3 synthetic faces (hood/no hood, glasses, dark/light skin) render with all gates passing.
- **Known QA gaps to close before S3 (from MOTION-STICKERS / STICKERS-DESIGN):** (1) the **hood-peek** (hood slightly raised behind the head) is not caught by the red-pixel gate: add a ~¥0.3-0.5 vision check or human spot check; (2) the **eyes-open gate** is calibrated for e01/e03 only (needs `EYE_POS` per face): for per-user faces eye position must be *detected*, not tabulated. Do not ship per-user generation without both.

## 4. Per-user personalisation: cost model
Inputs (measured, `STICKERS-DESIGN.md`/`MOTION-STICKERS.md`): FLUX.2 klein 9B KV edit via Runware **¥0.161 per 512x768 picture**; 2-5.5 s each; **24 pictures took 25 tries for 2 users (~1.04x, weak gates)**; plan on 1.3-2.5x with the stricter gates (hood-peek, eyes) and unseen faces. Mana price rule (M2): `ceil( cost / (1 - 3.6%) x 1.08 )`, in 0.1 mana. Platform sells stickers itself, so the **8% "market fee" of seller sales (DECISIONS #12) does not apply** (no seller); the card-fee share + 8% margin are already inside the mana formula.

Per-sticker cost = keys x ¥0.161 x retry factor + face-fit preview (¥0.161) + vision QA (~¥0.4) + storage (negligible). Price = **¥8 flat for every sticker.**

| keys | retry 1.3 | **retry 1.5 (budget assumption)** | retry 2.0 | retry 2.5 |
|---|---|---|---|---|
| 6 | ¥1.8 | **¥1.9** | ¥2.5 | ¥3.0 |
| 8 | ¥2.2 | **¥2.4** | ¥3.1 | ¥3.8 |
| 12 | ¥3.1 | **¥3.5** | ¥4.4 | ¥5.4 |
| 16 | ¥3.9 | **¥4.4** | ¥5.7 | ¥7.0 |
| 24 | ¥5.6 | **¥6.4** | ¥8.3 (over) | ¥10.2 (over) |
| 27 (cap) | ¥6.2 | **¥7.1** | ¥9.1 (over) | ¥11.2 (over) |
Arithmetic: 6 keys at 1.5 = 6 x 0.161 x 1.5 = 1.45, + 0.161 + 0.4 = ¥2.01 (table rounds with the same overheads). Budget ¥7.14 = what ¥8 of mana leaves after the card-fee share and the 8 % margin.

**Does ¥8 work? Yes, as one flat price, with the cap enforced.** A 27-key sticker uses the whole budget at retry 1.5 (zero margin beyond the formula's 8 %); retry above 1.5 on such a sticker would lose money, which is why the cap is derived with a 1.5 factor and why most of the catalogue should sit at 4-16 keys (cost ¥1.5-4.4: margin ¥3-6 per sale on top of the 8 %). That surplus is the reserve for retries, QA failures, free previews and refunds. Measure the real retry factor in S2/S3 and lower `MAX_KEYS` automatically if it exceeds 1.5 (constant in code). Monthly (subscription) mana that would expire anyway means the user effectively pays nothing out of pocket.

**Cheaper options, honestly evaluated**
| option | cost | verdict |
|---|---|---|
| **A. Key pictures only (this design)**: generate K keys per user, in-betweens by code | K x 0.161 | **Chosen.** Few keys + hold/tween/camera/text staging; code in-betweens are free, deterministic. Risk: code tween on a flat chibi looks cheap if overused (MOTION-STICKERS noted squash/stretch alone looks cheap) -> use `xf` sparingly, always combined with a real key change. |
| B. All 24 frames generated | 24 x 0.161 = ¥3.9 raw, ¥6.7 at 1.6 | Rejected: 2-3x the cost and per-frame flicker (identity/hood drift) rises with every extra picture. |
| C. **Face/head layer composited on shared body frames** (render the body once per sticker; per user only head/face pictures) | heads only: K_h x 0.161, e.g. 4-6 | **Not for the main line.** Saves little when K is already small; a klein *edit* is priced per image, and a smaller head crop probably prices the same or ~¥0.1 (unknown, not measured). It needs head tracking per frame (position/tilt/scale), hair/neck/hood seams, and the earlier open-mouth head composite was the source of artifacts. Use only for **face-only stickers** (body static, only expression changes: e.g. 3-key blush/wink), where it is robust and cuts cost ~40 %. Test in S2. |
| D. Cheaper model | unknown | klein 4B `@4` is ¥0.17 (dearer); no cheaper edit model measured. Re-evaluate in S2 with a price list, not before. |
| E. Lower resolution (384x576) | ~same price likely | The price did not drop in the 768x1152 vs 512x768 data (¥0.30 vs ¥0.161: it scales with pixels), so 384x576 might be ~¥0.1: measure in S2 (the sheet cell is only 256x384 anyway; generating at 512x768 is wasteful). **Potential 30-40 % saving, unmeasured.** |

- **Storage:** one sticker sheet 0.1-0.6 MB + poster. R2 ~US$0.015/GB-month = ~¥2.25: a 0.4 MB sticker = ~¥0.001/month. 100 owned stickers = 40 MB = ~¥0.1/month. Negligible; **not charged to the user's storage meter** (see 5, open question 5).
- **Failure and refund:** same rule as making (DECISIONS: charge at start, **full refund to the same bucket on failure**). A job fails if any key fails its gates 3 times (max 3 tries per key; hard spend cap per job = keys x ¥0.161 x 3). Refund is automatic, idempotent.
- **Idempotent flow:** `quote` (price 8, face_version, cache hit?) -> `POST /v1/stickers/:id/purchase` with `Idempotency-Key` (user+sticker+face_version) -> mana charged (monthly then gem, M2 `postTx`), `sticker_jobs` row `queued` -> worker renders -> gates -> `ready` (sheet in R2, `user_stickers` row) or `failed` -> refund. Replays return the same job. A second tap while queued returns the same job; a purchase of an already-owned sticker (same face_version) is refused `ALREADY_OWNED` and charges nothing.
- **Cache:** key = `(sticker_id, script_v, template_rev, face_hash)`. Same face + same sticker = generated once, ever (a re-buy after "delete" or a device change re-serves it). If the user changes their profile face (`face_hash` changes) existing stickers stay on the old face until re-rendered (open question 4).
- **Queue / latency:** 12 keys x ~4.5 s at 4 in parallel ~15-25 s; 36 keys ~45-70 s. UI: "つくっています(~30秒)" with the chat still usable; push/ in-app notice when ready. Global concurrency cap (e.g. 4 jobs), per-user 2 queued.
- **Daily limits:** per user 10 purchases/day, 6 free face-fit previews per user per day (1 picture each, cached per sticker+face; max ~¥1/day/user); global daily spend ceiling with a kill switch (config), alert at 70 %.

## 5. Shop UX in the Moon
- **Where:** the chat sticker arc (the fan of stickers next to the composer) ends with 「もっと」 -> opens the **shelf** (a calm sheet, no ranking: fixed order by emotion). Second entry: the Bati/Bluena shelf ("ステッカー" section), same content. No pop-ups, no countdowns, no "limited".
- **Preview with the user's own face before paying:** tapping a sticker shows (a) the *neutral-reference* animation instantly (free; it is the base animation with the text/camera staging playing, so the buyer sees the staging for real), and (b) button 「わたしの顔で見る」 = 1 low-res klein picture of key 0 with their face (¥0.16, free to the user, 6/day/user, cached). The paid result is not guaranteed identical in every key, so the label says 「ためし1枚」.
- **My stickers:** live in Bluena as a **wardrobe** ("わたしのステッカー"); **not Works, do not count toward the 8888** (they are bought assets, not made works; they have their own display and no posting). They are not postable, not sellable, not transferable (mana is own-service only, #14).
- **The arc picks favourites:** the user drags up to ~8 owned stickers into the arc (fixed order = the user's own). Default arc = the 3 free ones. No usage ranking is shown to anyone.
- **After sending (owner 2026-12-20, "chat shows my character right after I send"):** camera goes round to the partner's first-person view so the sender sees their own sticker + text staging as the partner will; replaying history stops on a message and replays that sticker (relies on `script`, not on a recording).

## 6. Core / API sketch (consistent with M2)
Tables (new migration after `0003_money.sql`, all money rows carry `test`):
```
sticker_catalog  (id text pk, emotion, pack, keys int, title_ja, title_en, template_rev int, status 'draft'|'live'|'retired', sort int, created_at)
sticker_scripts  (sticker_id, v int, script jsonb, sha256, primary key (sticker_id, v))     -- immutable; new version = new row
user_stickers    (user_id, sticker_id, face_hash, script_v, template_rev, sheet_media_id, poster_media_id, status 'ready'|'stale', price_tenths, making_job_id, created_at,
                  primary key (user_id, sticker_id, face_hash))
sticker_jobs     (id, user_id, sticker_id, face_hash, state 'queued'|'running'|'ready'|'failed'|'refunded', price_tenths, cost_micro_yen, keys_done int, tries int,
                  idempotency_key unique, making_job_id, error, created_at, finished_at)
```
Reuse M2: the charge is a `making` job (`model: 'sticker'`, `units: 1`; ONE fixed price row in `modelCosts.ts`: 80 tenths = 8 mana, not the cost formula), `complete`/`fail` via the existing internal routes; outputs go through `media` (register, probe, stored once per (owner, sha256)), so quota/storage code needs no change. Endpoints: `GET /v1/stickers/catalog`, `GET /v1/stickers/:id/script`, `POST /v1/stickers/:id/quote`, `POST /v1/stickers/:id/preview` (free, limited), `POST /v1/stickers/:id/purchase`, `GET /v1/me/stickers`, `PUT /v1/me/sticker-arc`. The worker is the same kind of internal caller as the generators (`x-service-token`). A message carries `meta.slot = sticker_id`; a receiver without it falls back id -> same emotion -> neutral -> chibi (existing chain in `lib/moonchat/stickers.ts`).

## 7. Legal / safety list for the owner (flag only; NOT decided here)
1. **Face data of minors**: the profile face is biometric-adjacent image data; under-15 accounts exist (friends-only forced). Parental consent? Age gate for buying (mana already restricted by age rules?)
2. **Consent text**: explicit, specific consent that the registered face is processed by an image-generation provider to make stickers; separable from profile-image consent. Withdrawal path.
3. **Provider data use**: Runware / the FLUX model terms: is the input image retained, logged, or used for training? Need a written no-training / short retention answer, region, sub-processors. Do not send faces to any provider without it.
4. **Only your own face**: technically the only reference is the account's registered head image; no upload field at all; one head version active at a time. No face-swap of other people; no group/other-person reference.
5. **Account leaves / deletion**: delete `user_stickers`, generated sheets (R2), job rows' face references, and the face-hash cache entry; ask the provider for deletion if they retain. Not served to others after deletion (partners' chat history shows a fallback picture for deleted users?). Retention of purchase *ledger* rows is separate (money records).
6. **Others see my face in a sticker** when they receive it: it is the same visibility as the profile chibi; confirm that "friends see my chibi" consent covers it, and that a blocked/removed friend's stickers vanish from the viewer.
7. **Parent / guardian note** for minors (purchase and face use); and **prepaid-instrument** rules for mana spend on digital goods (already L8) + consumer-law display of price/refund; "digital content, refund on failure only".
8. **Provider output risk**: a face model can produce unflattering or sexualised variants of a real face: automated vision gate + report button on the sticker + takedown path; no mean/shaming sticker themes in the catalogue (angry stickers are cartoonish, no humiliation/violence aimed at the face).
9. **Cost of mistakes** is ours (refund) but harm to a minor's image is not: keep S2 on synthetic faces; real faces only after 1-3 are answered.

## 8. Phased plan and spend gates
| phase | what | effort | spend |
|---|---|---|---|
| **S0 (done now)** | this doc; `script.ts` types + validator + tests | 0.5 d (done) | ¥0 |
| **S1** | author **6 official stickers** for the 2 existing chibis (e01, e03) by hand through the existing klein pipeline (2 emotions x 3 variants, mix of 4-12 keys); a small `script` player in `/lab/moon-chat` (text modes, zoom/shake/tint/cut-in, reduced fallback); owner reviews on the iPad | 4-6 d | ~¥15-30 (6 stickers x 2 chibis x ¥1-2.5), **gate G1: owner OK before any run** |
| **S2** | face-fit pipeline test on **synthetic faces only** (10 faces incl. hood/glasses/skin range): per-key edit with template, vision QA (hood-peek), eye detection (replace `EYE_POS`), measure real retry factor, low-res cost check (E), face-only composite test (C) | 4-5 d | ~¥100-200 (10 faces x 6 stickers x ~¥2), **gate G2: legal items 1-3 answered for any real face; S2 itself synthetic only** |
| **S3** | shop + purchase on `core-test` (tables, quote/purchase/job/refund, preview, my-stickers in Bluena, arc picks), test money only | 6-8 d | test-env generations only, ~¥50; **gate G3: re-check MAX_KEYS against S2's measured retry factor** |
| **S4** | catalogue growth to ~60, then by theme packs; ops cadence ~2-3 stickers/day/person | 15-20 d for 60 (incl. QA) | base animations ~¥1-3 each (~¥150 for 60) + per-sticker QA by eye; **gate G4: real-money launch only after legal 1-8 and M4/M5 order (DECISIONS #19: M5 after legal)** |
Nothing in S0-S4 runs a paid call without its gate being approved by the owner.

## 9. Open questions for the owner (recommended answers)
1. ~~Tiers and prices~~ **ANSWERED (owner): ¥8 flat for every official sticker; nothing that costs more than ¥8 to make is designed** (validator cap 27 keys). 価格は全部¥8で確定。
2. **Launch count and mix** ~60 (mostly 4-16 keys)? *Rec: yes, start with ~20 live and grow weekly so QA keeps up.* 最初は約60個。おすすめ：まず20個から。
3. **Free face preview** (6 per user per day, ¥0.16 each from us)? *Rec: yes, it is the best conversion tool and capped at ~¥1/day/user.* 顔つきお試し1枚は無料でよいか？ おすすめ：はい（回数制限つき）。
4. **When the user changes their profile face**: old stickers keep the old face until the user taps 「作りなおす」; re-render free once per sticker or at half price? *Rec: half price (so a face change cannot be farmed at our cost), first re-render within 7 days of buying free.* 顔を変えたとき、作り直しは半額でよいか？
5. **Do stickers count toward the 8888 works / storage meter?** *Rec: not Works; not on the storage meter (cost ~¥0.001/month each).* ステッカーは8888枠・保管料に入れない、でよいか？
6. **Camera cues vs motion-sensitive users**: ship with a global 「うごきをへらす」 that equals reduced effects, default ON when the OS asks for reduced motion? *Rec: yes.* OSの「視差効果を減らす」設定に従うか？ おすすめ：はい。
7. **Legal gate (section 7 items 1-3)** before any real face is sent to the provider, and are under-15 accounts allowed to buy at all? *Rec: synthetic only until answered; under-15: free defaults only for now.* 実在の顔を外部に送る前に法務確認、15歳未満は無料の3つのみ、でよいか？
8. **Sound** (cues exist in the format, off at launch): add a small own sound bank later, or never? *Rec: later, own bank, default off.* 効果音は後回し、でよいか？
