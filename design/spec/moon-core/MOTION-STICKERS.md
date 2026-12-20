# Motion stickers for the Moon chat: delivery format, limits, creation pipeline

2026-12-20. Lab: `/lab/motion-stickers` (apps/web/app/lab/motion-stickers/page.tsx, `?n=20` stress, `?fmt=`, `?distinct=1`, `?reduced=1`). Contract + limits in code: `apps/web/lib/motionsticker/spec.ts` (+ test). Assets: `apps/web/public/lab/motion-stickers/` (0.8 MB total).
**Status of numbers:** everything marked *measured* was measured here on desktop headless Chromium (software rendering, no GPU) with a synthetic sample. Nothing was run on a real iPad; iPad/Safari facts are *docs/search only* and listed in section 7 as "must check".

---

## 1. One-page summary (English)

**Decision.** Motion sticker = **WebP sprite sheet** (a grid of equal frames in one still WebP with alpha, e.g. 6x4 cells of 256x384 = 24 frames) played by a canvas (or CSS `steps()`) with our own clock. **Fallback = the static first frame** (the normal sticker still), and for no-JS/odd cases an **animated WebP** `<img>` of the same clip. Hard limits: **<= 2 s, <= 24 frames, <= 12 fps, cell <= 256x384, file <= 400 KB, decoded sheet <= 10 MB**.

**Why.** It is the only option that is (a) alpha-correct on every browser incl. iPad Safari (a plain still-image decoder, the same path as our current stickers), (b) instantly pausable/skippable/seekable because *we* own the clock, (c) usable as a texture in canvas/WebGL, (d) no video-decoder slots (iOS limits parallel videos), (e) 260 KB for the sample. Its cost is memory (9 MiB decoded per distinct sheet), so only the newest ~6 stickers animate; the rest show the still (0.4 MiB).

**Rejected as primary.** Animated WebP `<img>` (cannot pause/seek, decode cost not controllable, heavy at 512x768: 1.3-1.7 MB); APNG (2.2 MB at 256x384, 16 MB at 512x768); GIF (0.65 MB, 256 colours, 1-bit alpha: ugly edges); WebM VP9 alpha (Safari does not do VP9 alpha per sources found; not verified); HEVC-alpha .mov (Safari only, needs Apple tools to encode, texture bug reports); Lottie (vector only: our stickers are painted bitmaps).
**Interesting but second wave:** *stacked-alpha H.264 mp4* (colour on top, matte below, composited on canvas): 101 KB for the sample, hardware decode, works everywhere H.264 works, **but** every playing sticker is a `<video>` (iOS limits, autoplay rules, CPU alpha compositing in our lab). Keep as the upgrade path for >2 s or larger "special move" stickers shown one at a time.

**Creation.** User gives an image (we run FLUX.2 klein edit variants, ~0.16 yen per picture) or a short mp4 from an AI video tool. Server: sample frames -> key out the background (plain/green) -> crop/scale -> pack sheet -> check limits -> automatic content scan -> only then "available to others". Video generation is the expensive step: **about 60-140 yen per 4-5 s clip** on Seedance (repo's own cost notes); a 6-8 picture "poor man's motion" made with klein edit costs ~1-1.5 yen. Sticker making should therefore be a paid/mana feature (owner already planned paid slots).

**Owner questions (recommended answers):** (1) who pays for generation -> the maker, in mana; (2) can others' faces be used -> no, only your own head/chibi or generic art, scan + reports; (3) are motion stickers visible to everyone at once -> only to friends in the chat; (4) kids -> under-18 makers get still stickers only until moderation is proven. See section 8.

---

## 2. やさしい日本語まとめ（オーナー向け）

**結論：** 動くステッカーは「**パラパラ漫画を1枚に並べた画像（WebP）**」で送ります。アプリがその画像を1コマずつ切り替えて動かします。**うまく動かない時・省エネの時は「最初の1コマ（今のステッカーと同じ静止画）」**を出します。

**決まり（上限）：** 長さ2秒まで／24コマまで／1秒に12コマまで／1コマ 256×384／ファイル400KBまで。

**なぜこれ？**
- iPadのSafariでも、背景がちゃんと透明のまま動く（今の静止画ステッカーと同じ仕組み）。
- 止める・飛ばす・最初に戻す、がすぐできる（アプリが時計を持っているから）。
- 軽い。見本は260KB。20枚並べても画面は60fps（PCで測定。iPadは未測定）。
- 弱点は「メモリ」。1枚あたり約9MB使うので、**新しい順に6枚くらいだけ動かし、古いものは静止画**にします。

**他の形式はなぜダメ？**
- 動くWebP／APNG／GIF：大きい（2MB前後）、止められない、GIFは縁がギザギザ。
- 透明つきの動画（WebM／HEVC）：iPadのSafariでは対応がバラバラで、片方しか動かない。
- Lottie：絵ではなく線の図形用なので、描いたキャラには向かない。
- 「色と透明度を上下に並べたmp4」は小さい（見本101KB）けど、動画を何本も同時に動かすのがiPadは苦手かもしれない。**2秒超の大技を1つだけ出す用の第2弾**にとっておく。

**ユーザーが作るには：** 画像（または、AI動画ツールで作った短いmp4）を渡す → サーバが背景を消す → 大きさ・長さ・容量をチェック → **自動で中身チェック（不適切な画像・他人の顔など）** → OKなら友だちに見えるようになる。通報ボタンで後からも止められる。

**お金：** 画像の別バージョンを作るだけなら1枚 約0.16円。AI動画は1本（4〜5秒）で約60〜140円。なので **作る人がマナで払う**のが現実的です。

**オーナーに聞きたいこと（おすすめ回答つき）** は第8章にあります。**実機iPadで確認が必要なこと**は第7章です。

---

## 3. Candidate formats: comparison

Sample: e01 "happy" chibi sticker (design: apps/web/public/lab/moonchat/stickers/e01/happy.webp), procedural motion (ray burst, 3 bounces, zoom pop, spin-squash), 48 frames at 24 fps = 2.0 s, 512x768 RGBA (frames kept in the scratchpad; generator not committed). Encoded with ffmpeg 6.x (libwebp_anim, apng, gif, libvpx-vp9, libx264/libx265). The sample is *smooth synthetic* motion: real AI-video content with textured/fast motion will be larger for the video codecs (x1.5-3 expected, not measured).

### 3.1 Measured file sizes (2 s)

| Format | 512x768 / 24 fps (48 fr) | 256x384 / 12 fps (24 fr) | Notes |
|---|---|---|---|
| Animated WebP lossy q60 | 1,316 KB | **257 KB** (`sample-anim.webp`) | q80: 1,702 KB @512; lossless 8.6 MB |
| WebP sprite sheet 6x4 | n/a (would be 3072x4608: too big a texture) | **267 KB** (q75, `sample-sheet.webp`, 1536x1536); q85: 365 KB; same sheet as PNG 2,145 KB | 24 frames at 12 fps |
| APNG | 16,042 KB | 2,194 KB | way over budget |
| GIF (256 colours, 1-bit alpha) | 4,544 KB | 645 KB | jagged edges, no soft alpha |
| WebM VP9 + alpha (yuva420p) | 291-413 KB (crf 40/34) | 124 KB (`sample-vp9a.webm`) | alpha in a side stream |
| Stacked-alpha H.264 mp4 (colour over matte, canvas composite) | 270 KB (crf 24, 512x1536 stack) | **101 KB** (`sample-stacked.mp4`) | no native alpha: our own compositing |
| HEVC with alpha (.mov/.mp4) | not producible here (needs Apple VideoToolbox / Compressor; x265 has no alpha in ffmpeg). Opaque HEVC proxy of the same frames: 266 KB | expected ~100-200 KB | Safari only |
| Lottie / dotLottie | n/a | n/a | vector only: cannot carry our painted bitmaps except as embedded PNG frames (= a worse sprite sheet) |
| Frame sequence in a WebGL texture atlas | same as sprite sheet (the sheet *is* the atlas) | 267 KB | needs WebGL; same decoded memory |

Size ceilings we adopt: **<= 400 KB per sticker**. Only the sprite sheet at 256x384, animated WebP at 256x384/12 fps, VP9-alpha, and stacked H.264 fit.

### 3.2 Behaviour matrix

"Meas." = measured here (desktop headless Chromium, software GL). "Docs" = read in docs/search results, **not verified on a device**.

| | WebP sheet + canvas | WebP sheet + CSS steps | Animated WebP `<img>` | Stacked H.264 + canvas | WebM VP9 alpha | HEVC alpha | APNG / GIF | Lottie |
|---|---|---|---|---|---|---|---|---|
| iOS Safari minimum (docs) | still WebP: iOS 14 (animated WebP also 14); canvas: any | iOS 14 | iOS 14 | H.264: all; `requestVideoFrameCallback`: Safari 15.4 (fallback rAF works); inline play needs `muted playsinline` | WebM playback iOS 15+ (software VP9 on pre-iPhone-XS); **alpha NOT supported per 2024 article** | iOS 13 / macOS Catalina (WWDC19 s.506); needs HEVC-alpha encode | all | lottie-web fine, wrong fit |
| Chrome / Android | yes | yes | yes | yes | yes | **no** | yes | yes |
| Alpha quality | full 8-bit (meas. visually ok) | same | full 8-bit | full 8-bit via matte; edge halo risk from yuv420 chroma (not inspected at zoom) | good where it works; black box on Safari (docs) | good on Safari | GIF 1-bit | n/a |
| Size @256x384 2 s | 267 KB | 267 KB | 257 KB | 101 KB | 124 KB | ~150 KB (expected) | 2.2 MB / 0.65 MB | n/a |
| Load + decode of sample (meas.) | 105 ms | 117 ms | 104 ms | 106 ms | 170 ms | not run | not run | not run |
| Draw fps (meas.) | 12.0 (as clocked) | not measurable | not measurable | 23.8 (video rate) | native | - | - | - |
| 20 playing at once (meas., software render) | page 60 fps, 1 slow frame, worst 67 ms | 60 fps, worst 67 ms | 60 fps, worst 17 ms | page 29 fps, 10 slow frames, worst 83 ms (CPU alpha loop) | not run (n=20) | - | - | - |
| 20 *distinct* files (meas.) | page 58 fps, 7 slow frames, worst 150 ms; avg load 611 ms | not run | not run | not run | not run | - | - | - |
| Decoded memory per sticker | **9.0 MiB** (1536x1536x4) while the sheet is alive; 0.4 MiB as a still | same (+compositor layer) | up to 24 frames x 0.39 MiB = 9.0 MiB if the engine caches all frames; engines decode lazily, so usually less (not measured) | video decode buffers + 1 canvas 0.4 MiB; JS heap churn (fixed by one reused buffer) | video buffers | video buffers | big | small |
| Autoplay / loop control | ours (rAF) | CSS only, `animation-play-state` | `<img>` loops by file; **cannot pause/seek**; only swap the node | `<video muted playsinline loop>`; autoplay allowed if muted; low-power mode may block autoplay (docs) | same | same | GIF/APNG like `<img>` | player API |
| Instant pause / skip | yes (own clock, set frame) | pause yes; seek only by restarting animation | no (swap for still / remount) | yes (`pause()`, `currentTime`) but async seek latency | yes | yes | no | yes |
| Inside a 3D / canvas overlay | `drawImage` or texture upload | no (DOM only) | no (DOM only; `texImage2D` of an animated `<img>` gives frame 0 in most engines) | `texImage2D(video)` or canvas; HEVC-alpha as video texture has an open WebKit bug (216354) | video texture (alpha only where decoded) | open bug 216354 | no | canvas renderer |
| Reduced effects (static first frame) | draw frame 0 | position 0 0 | show poster | pause at 0 | same | same | poster | frame 0 |
| Creator simplicity | server packs frames (ffmpeg `tile`) | same | ffmpeg one command | ffmpeg one filter graph | ffmpeg one command | needs Apple tooling | easy | needs After Effects |

Sources (read, not independently verified): WebM on iOS Safari since iOS 15 and the VP9 hardware gap (caniuse WebM, testmuai WebM-Safari guide); "Safari supports VP9 but not VP9 with transparency" and HEVC-alpha + VP9-alpha dual serving (Jake Archibald, *Video with alpha transparency on the web*, jakearchibald.com/2024/video-with-transparency; CSS-Tricks "Transparent video" article: Safari iOS+macOS has no transparency in WebM); HEVC with alpha in Safari on iOS 13 / macOS Catalina (Apple WWDC19 session 506); HEVC-alpha video-texture bug (bugs.webkit.org/show_bug.cgi?id=216354, tested iOS 13.5, status NEW); a Webflow-forum remark "transparency now supported in Safari 17.2" is unclear about which codec and is **not relied on**. A Nov 2025 WebKit bug (302554) says VP9/Vorbis WebM was still behind a flag on iPadOS in some configuration: another reason not to build on WebM.

### 3.3 What the measurements say (and don't)
- The sprite sheet, CSS-steps sheet and animated WebP at 256x384/12 fps all cost ~250-270 KB and run 20 at once at 60 fps page rate in *software-rendered* Chromium (this machine has no GPU, so GPU-bound costs on an iPad are unknown, though they are tiny blits: 20 x 256x384 canvases at 12 fps).
- 20 **distinct** sheets cost 611 ms average load (files are fetched in parallel from a local server: network time on a phone connection will dominate) and 180 MiB decoded. That is too much for an iPad tab alone, hence "only ~6 animate", cell 256x384 max, and release of the decoded sheet when a sticker scrolls far off screen.
- The stacked-video route is the smallest file but the worst CPU in the lab (CPU alpha loop at 24 fps x 20 = page 29 fps). A WebGL shader compositor would remove most of that; not built.

---

## 4. Recommendation

**Primary: WebP sprite sheet** (`kind: 'motion'`), drawn by canvas with the app's own clock (the chat already has a rAF loop; the lip/beat track can later drive `t`). CSS `steps()` is an acceptable DOM-only variant for sticker bubbles that never need pause/seek (lab shows both).
**Fallback chain:** (1) reduced effects, load failure, offscreen, over the "playing at once" cap, or decode error -> the **still** (frame 0, same 512x768 asset shape as today's stickers); (2) engine without `createImageBitmap`/canvas problems -> animated WebP `<img>` of the same clip (same ≤ 400 KB limit; stored only when the pipeline made it, otherwise the still).
**Second-wave option:** stacked-alpha H.264 for single, larger "special move" playback (one at a time, ≤ 2 s, ≤ 512x768); build only after the iPad check in section 7.

### 4.1 Hard limits (code: `MOTION_LIMITS`, `checkMotionSheet`)
| Limit | Value |
|---|---|
| duration | 400 ms - 2000 ms |
| frames | 2 - 24, fps <= 12 (frames/duration) |
| cell size | <= 256 x 384 (display 2x: up to ~128x192 pt on a 2x screen; larger display is upscaled; revisit if it looks soft) |
| file | <= 400 KB (sample 267 KB at q75; encode q70-80, retry lower quality until it fits, reject if q60 still too big) |
| decoded sheet | <= 10 MiB (6x4 of 256x384 = 9 MiB) |
| playing at once | <= 6 animated per chat view; the rest still (`pickPlaying`: newest first) |
| loop | default plays once when it arrives (like a move), `loop` only in the preview |
| content | alpha PNG-style cut-out; no sound; no text rendered by the user's art requirement (not enforced) |

### 4.2 Slot type (fits STICKERS-DESIGN.md `StickerSlot`; closed-mouth-only is unchanged)
```ts
type StickerSlotAny =
  | { kind: 'still';  url: string; w: number; h: number }                 // today's slot
  | { kind: 'motion'; url: string;            // sprite sheet (webp, alpha)
      still: string;                          // frame 0, 512x768 or 256x384 webp; the reduced-effects / loading / fallback image
      frames: number; cols: number; cellW: number; cellH: number;
      durationMs: number; loop: boolean };
```
`frames`/`durationMs` are what the user asked for in the slot spec; `cols/cellW/cellH` describe the grid so the client does not guess from image size. A message carries `meta.slot` = the slot id as today; the receiver resolves it to a slot. Unknown `kind` -> still.

### 4.3 Preload / caching policy
- Fetch the **still first** for every visible message (tiny); fetch the sheet only for stickers that will actually play (the newest <= 6 in view, plus the sticker the user is previewing). Start `img.decode()` before the message bubble is revealed so the first frame is not late.
- HTTP: immutable URLs (content hash in the path) with `Cache-Control: public, max-age=31536000, immutable`; the browser cache then serves repeats. In memory keep an LRU of **at most 8 decoded sheets** (~72 MiB) for the chat view; drop on leave, on `visibilitychange: hidden`, and when a sticker is > 2 screens off.
- Prefetch the friend's *own* motion stickers on opening the chat (max 3, only on Wi-Fi/unmetered when `navigator.connection.saveData` is false).
- Reduced effects (`effects: 'reduced'`), `prefers-reduced-motion`, low-power mode (cannot be detected on iOS; rely on measured slow frames: if > 5 frames > 50 ms in 2 s, auto-switch to stills for the session): static first frame.

---

## 5. Creation pipeline for user-made stickers

```
input -> [1 intake + size/type checks] -> [2 key/cut-out] -> [3 pack + limits] -> [4 auto content scan] -> [5 private to maker] -> publish to friends
                                                                                       ^ [6 reports + re-scan] feed back at any time
```
1. **Intake.** Two paths: (a) *image(s)*: the maker's own sticker still + a motion preset (bounce, spin, zoom pop, ray burst, shake) applied by **our own code** (no AI cost, deterministic; what the sample is); or 1-8 pictures made by FLUX.2 klein edit ("same character, arms up, eyes closed...") used as frames at 4-8 fps. (b) *video*: short mp4/webm/gif up to 5 s, <= 20 MB, <= 720p, plain or green background. Reject: wrong type, > 20 MB, no video stream, > 5 s (offer to use the first 2 s).
2. **Key to alpha (server side, ffmpeg + one matting step).** Plain/green background: `chromakey`/`colorkey` + `despill` + 1-2 px edge erode, then a feather. Non-plain background: run the existing cut-out model used for stickers (the repo's `runware-cutout-test` / `art/cut-masks` path) on a *subsample* of frames (every 2nd frame at <= 12 fps => <= 24 frames), reuse the matte between frames for stability. Failure modes: green spill on hair/glass, flickering matte between frames (mitigate: temporal median of the matte over 3 frames), background not uniform, character leaves the frame, cut-out removes thin items. Quality gate: alpha coverage 5-70 % of the cell on every frame, bbox inside frame with a margin, no frame with coverage jump > 40 %; else `needs-review` and the maker sees the preview with the problem named.
   *Why server side:* on-device keying in Safari costs battery and is unpredictable; ffmpeg server-side is ~1-3 s for a 2 s clip (frames-to-webp of the sample took < 1 s here).
3. **Pack + checks.** Crop to the union bbox, scale to <= 256x384 cells, `tile` into the sheet, lossy WebP q75 (retry down to q60), also write the still (frame 0) and a 12-fps animated WebP. Run `checkMotionSheet`. Store under the user's head/sticker folder (same layout as STICKERS-DESIGN.md: `head3d/<shard>/<userId>/<version>/stickers/<slotId>.motion.webp`, `.still.webp`).
4. **Moderation hook (before anything is visible to others).** Contents scan on the **still, 3-4 sampled frames and the source video frames**: (a) sexual/violent/hate-symbol classifier (use the same provider that already screens avatar images if one exists; otherwise an image-moderation call, estimated ~0.1-0.3 yen per sticker: *not looked up*, owner/ops to confirm), (b) face check: reject photos of real people other than the verified maker (face match to the maker's own head photo, as the head pipeline already has the photo; sticker made from the maker's own chibi/head is auto-allowed), (c) text/OCR for slurs/phone numbers/URLs in the frames. Result `approved | review | rejected`; `review` goes to a human queue; the sticker stays **maker-only** until approved. Provider audio check noted in repo (Seedance run was once stopped by a provider audio check): AI-video providers also moderate at generation time.
5. **Visibility states.** `draft` (maker only) -> `pending` -> `approved` (friends in a chat can receive it; recipients auto-download only from friends) -> `removed`. A message that referenced a removed sticker renders its still placeholder "(removed)".
6. **Reporting.** A long-press on a received motion sticker -> "Report"; 3 reports or 1 high-severity report hides it for everyone pending review; the maker gets notified; repeat offenders lose sticker-making. Keep the source/hash for the audit period needed by law (owner to confirm length).

### 5.1 Cost per sticker
Known (owner/repo): **FLUX.2 klein edit ~ 0.16 yen per picture** via Runware.
Video (repo's own notes: `design/style-ac/vidcmp/notes.md`, `design/style-ac/trip/course.md`, `design/style-ac/mars-trip/rounds3.md`, `design/style-ac/costs.md`; Runware prices in USD at ~150 yen/USD):
| Route | Basis | Per sticker |
|---|---|---|
| Our own preset motion on the existing still | CPU only | **~0 yen** (ffmpeg ~1 s) |
| klein edit, 6 poses as frames | 6 x 0.16 | **~1.0 yen** (~1.5 with one reroll) |
| Seedance 2.5, 720p | ~35 yen/s, min 4 s | **~140 yen** (5 s: ~175 yen measured) |
| Seedance 2.5, 480p | $3.09 per 30 s measured = ~15.4 yen/s, min 4 s | **~60 yen** |
| Seedance 2.0, 720p | ~24 yen/s (notes), up to 15 s | **~100 yen for 4 s** |
| Cheaper video models | **not in the repo tables**; Runware `modelSearch` lists them, but I could not call Runware (no key in this session) | unknown |
So the **motion sticker made from an AI video is 60-140 yen**, ~100x a klein-edit variant: it must be paid for by the maker (mana) with a price that covers rerolls (x1.3). Time: video generation 1-4.5 minutes wall (266 s for a 30 s clip measured in the repo), keying + packing ~5 s. Failure modes: provider moderation stop, bad background for keying, character drift between frames, motion too fast for 12 fps, minors/faces.

**Spent in this task: 0 yen.** The cheapest known video clip (~60 yen) is above the 15-yen cap, so no paid test was run; the klein-edit price (0.16 yen) was taken as given and would only prove what is already known. Nothing was dispatched; no key was used or printed. If a test is later wanted: add a `workflow_dispatch` workflow like `moon-bati-lab.yml` (key only from `secrets.RUNWARE_API_KEY`, never echoed, `::add-mask::`), with a **dry-run stage first** that calls only `modelSearch` (free) and prints the model list and per-second prices, and a `maxYen` guard that refuses a clip whose estimate exceeds the cap (the repo's `scripts/video-compare/make.mjs` already has the `maxYen` pattern).

## 6. Risks
- **Moderation/abuse:** other people's faces (deepfake-ish clips of classmates), sexual content, bullying captions or gestures ("special moves" aimed at a person), hate symbols. Mitigations: maker-only until scan passes, face policy (own face only), reports, per-maker rate limits, no *public* sticker market at first (friends only), blocklist integration (a blocked user's stickers never render).
- **Minors:** the audience is likely young: no free-form video upload for under-18 accounts at first; presets and klein-edit variants of their own chibi only; shorter retention of sources; parental-control wording to be reviewed (not legal advice).
- **Storage and who pays:** one sticker ~0.3-0.4 MB (sheet + still + animated fallback ~0.8 MB) ; 100k stickers ~ 40-80 GB; storage ~ cents per GB-month plus egress via CDN. Generation cost on the maker (mana); storage/egress and moderation on us: the free tier = N stickers per user (suggest 8 stills as now + 2 motion), paid slots beyond that, auto-delete of unused stickers after the account is gone (same as head versions).
- **Devices:** memory on older iPads (9 MiB per sheet): enforce the playing cap and LRU; an Out-of-memory tab reload would be a visible bug. Safari autoplay/low-power behaviours differ for video routes (not for the sheet route).
- **Legal/IP:** user-supplied AI clips may imitate copyrighted characters; terms + report path.
- **Quality:** 12 fps and 256x384 may look soft on a 2x iPad at large display sizes; check on device.

## 7. Must be checked on a real iPad (nothing below was run on one)
1. Open `/lab/motion-stickers` (side by side) in Safari: do all five tiles show transparent backgrounds? **Expected: sheet/CSS/animated WebP/stacked yes; VP9-alpha black box.** Record the page fps/slow frames line.
2. `?n=20` (sheet), `?n=20&fmt=css`, `?n=20&fmt=webp`, `?n=20&fmt=stacked`: page rAF fps, slow frames, worst frame, does any tile freeze; for stacked: do all 20 videos play (iOS decoder limit), does autoplay run without a tap.
3. `?n=20&distinct=1` (sheet): memory pressure: does Safari reload the tab? Watch for blank canvases. Try again with the real chat open next to a 3D canvas.
4. Pause / Skip / Reduced buttons: instant? Does Pause on the animated-WebP tile show the poster (expected).
5. Low-power mode on/off and a hot device: frame drops.
6. Alpha edge quality of the stacked route at 2x zoom (yuv420 chroma halo) and of lossy WebP edges on a dark/light background.
7. Time-to-first-frame on cellular for a 270 KB sheet (the lab runs on localhost: the load numbers here are not network numbers).
8. Whether the iPad Safari version supports what the sources suggest (iOS 14+ WebP, iOS 15.4+ `requestVideoFrameCallback`); note the iPadOS version tested.

## 8. Open owner questions (recommended answers)
1. Can any user make motion stickers, or only paid? -> **Paid (mana) per sticker**, 2 free motion slots to try.
2. Video upload or only presets/klein pictures at first? -> **Presets + klein pictures first**, video upload second after moderation is proven.
3. May a sticker show someone other than the maker? -> **No**: own chibi/head or original art only.
4. Who sees them? -> **Friends in the chat only**, no public gallery at first.
5. Under-18 accounts? -> presets only until the moderation pipeline has run for a few weeks.
6. Moderation provider and budget? -> use the existing image-moderation hook if the app has one; else pick one and add ~0.2 yen/sticker; humans review `review` items.
7. Do we keep the 2 s / 400 KB limits? -> **yes** (shorter feels like a special move; bigger kills mobile data).
8. Does the maker's sticker play for the sender too when it is sent? -> **yes, once**, then rests on the last frame.

## 9. Files
- `apps/web/lib/motionsticker/spec.ts`, `spec.test.ts` (7 tests, pass): limits, `checkMotionSheet`, `frameAt`, `frameRect`, `decodedBytes`, `pickPlaying`.
- `apps/web/app/lab/motion-stickers/page.tsx`: the lab.
- `apps/web/public/lab/motion-stickers/`: `sample-sheet.webp` 267 KB, `sample-anim.webp` 257 KB, `sample-stacked.mp4` 101 KB, `sample-vp9a.webm` 124 KB, `sample-poster.webp` 18 KB (APNG and GIF were measured but not shipped: 2.2 MB / 0.65 MB exceed the 400 KB per-file cap).

## Default motion stickers (2026-12-20)
Four defaults in `apps/web/public/lab/motion-stickers/defaults/` (also `design/concepts/moon/stickers/motion/`, with strips): `banzai` and `surprise-jump` (e01, 6 klein key poses
+ code hold/squash/bounce, 24 frames, ~280 KB each, ~¥2.7 for 13 key-pose pictures incl. rerolls) and two free code presets `bounce-burst`, `spin-pop` (from the existing happy / neutral stickers).
All pass `checkMotionSheet`. Script: `scripts/stickers/motion-pack.mjs`; shown in `/lab/motion-stickers` ("Defaults").


## 9. Chat integration decisions (2026-12-20, owner)
- **No still-only stickers.** The default pack = 3 motion stickers that LOOP while the person speaks (10 s of speech = the 2 s clip repeated); the poster (frame 0) is shown otherwise. 4th onward: made by the user. Per user about ¥6 (3 x ¥1.9).
- Format accepted: WebP sprite sheet. Playback in the Moon chat (lab `/lab/moon-chat`): `lib/moonchat/motionPlayer.ts` (LRU of 8 decoded sheets, `shouldPlayMotion`, `motionClock`), `components/moonchat/FlatFigure.tsx` (canvas draw while the line is spoken; poster after; tap skips; reduced effects / light mode = poster), `components/moonchat/Composer.tsx` (the arc medal loops while the mic is held; the thumbnail is the poster with a small play mark). A slot is `kind:'motion'` with the fields of `MotionStickerSlot`; loop is always on while speaking in the chat (the `loop` flag only matters for previews).
- Observed with the current defaults: the klein `banzai` and `surprise-jump` posters (frame 0) are crouching key poses, so a skipped or reduced-effects sticker shows a crouch, not a neutral stance; a poster that is a clean standing/pose frame would look better (the chat shows the `talk` poster while idle, so this only appears for skip / reduced effects).

### Decision update 2026-12-20 (owner): no still-only stickers; default pack = 3 calm conversational motion stickers
Every sticker is a looping motion sticker (the still is only the poster = first frame, for reduced effects / loading). The default pack per user is exactly THREE
loops for ordinary conversation, each 24 frames at 12 fps, closed mouth, small motions so that a 10 s sentence can loop 5x without tiring:
`ふつうに話す` (original chibi + 4 calm key poses: small nod, open-palm gesture, hands together), `うれしく話す` (smiling, small sway/hand gestures, eyes bright),
`おどろいて話す` (wide eyes, hands near chest/cheeks, tiny tiptoe hop). Big motions (ばんざい, びっくり飛び上がり) are samples of what users can make themselves; the 4th sticker onward is user-made.
Code-only presets (bounce-burst, spin-pop) are experiments only (code stretch/squash looks cheap).
Pipeline (`scripts/stickers/motion-pack-defaults.mjs`): key poses by klein edit (12 pictures per user: talk 4, happy 4, surprised 4; the original chibi is key 1 of ふつうに話す) ->
head-size normalisation (head width at a fixed depth under the top of the head, all poses scaled to the original's head) -> hold 4 frames per key with 1 % breathing + 1-2 px bob ->
last frame = first frame (seamless loop) -> 6x4 sheet (webp q78, 326-358 KB) + poster + manifest. Figure drawn at 0.5 of the canvas (363 of 384 px; was 318).
Per-user cost: 12 pictures x ¥0.161 = ¥1.9 + rerolls (run: 25 tries for 24 pictures, ¥4.03 for two users = ¥2.0 each). 300-user test ≈ ¥600-700, ~1.0 MB per user (3 sheets + 3 posters).

### Follow-up 2026-12-20 (gates, style consistency)
- `ふつうに話す` no longer uses the original chibi frame: its first/last key `t1` is generated by klein too (all keys share one style).
- Skin normalisation at pack time (`motion-pack-defaults.mjs`): a skin mask (hue 12-40, sat 0.22-0.68, bright) per key pose is shifted to the original's mean skin colour (max shift 30). Generated skin was lighter (mean distance ~17 from the original, up to 25); after: <= 13, cross-frame std ~3.5.
- New gates in `scripts/stickers/make.mjs` (loose/motion mode): hood BESIDE/BEHIND the head (red robe px in rows ht+0.55hw..ht+1.2hw, columns 0.5-0.9 hw either side of the head centre; hood-behind pictures 732-1449, good 0-364 -> threshold 600) and eyes-open (dark px in a 0.26hw window at each eye position vs the original; closed 0.19-0.41, open 0.75-1.65 -> reject if min < 0.6; works for e01/e03 only, needs EYE_POS per friend).


### Chat wiring of the final defaults (2026-12-20)
The Moon chat lab reads the final default manifests (`<friend>-talk`, `-happy-talk`, `-surprised-talk`) and keeps `banzai` / `surprise-jump` as optional user-style samples. New manifest field `poster` (frame index, default 0): `posterFrame()` in `lib/motionsticker/spec.ts`; the sample posters are cut from their last (standing) frame by `scripts/make-posters.py`. Playback: loop while speaking, poster otherwise (see section 9).
