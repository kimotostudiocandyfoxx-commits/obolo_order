# Moon chat stickers (expression + pose images) — experiment result and design

**UPDATE 2026-12-20 (owner): STICKERS ARE CLOSED-MOUTH ONLY.** Mouth flapping and the open-mouth pictures are abandoned (they looked wrong): a slot is ONE image, 8 images per user (neutral, happy, laugh, surprised, sad, angry, shy, thinking), about 8 x ¥0.16 = ¥1.3 per user, about ¥2 with rerolls; a 300-user test about ¥400-600 and ~0.5 MB per user (q90). The lip track only drives the bob / pulse rhythm; the vector mouth exists only on the no-sticker fallback chibi (?mouth=vector). Sections 1, 3 and 4 below describe the abandoned open/closed pair: read them as closed-only (`StickerSlot` = one `{url, thumb, w, h}`; no `open`; the open-mouth gate and head-zone compositing steps are dropped). Wired in the lab: `/lab/moon-chat` (stickers of e01, e03, e07 copied from run2). The sender chooses the sticker per message (strip above the input; auto by the mood rules by default) and it travels in the message `meta.slot`.

Status before that update: experiment only, not wired into the chat (owner 2026-12-20). Fictional test people only. Code: `scripts/stickers/make.mjs`,
`.github/workflows/stickers-lab.yml` (dispatch only; key = GitHub secret `RUNWARE_API_KEY`). Pictures/logs: `design/concepts/moon/stickers/`
(`run1` first try, `run2` v2, `cmp2`/`cmp3` model checks, `*/sheets` contact sheets + metrics).

> **UPDATE 2026-12-20 (owner decision): the open/close mouth flap is ABANDONED.** Stickers are **closed-mouth only, 8 emotions per user (8 images)**.
> Sections 3-4 below describe the earlier flap pipeline (kept as history); what ships is: closed sticker per emotion (steps 1, 2, 4, 5 of section 3, no
> open edit, no head composite). Numbers: **~¥1.3 per set at ¥0.161/image, ~¥2 with rerolls and a gate**, ~0.45 MB per set (8 x ~58 KB webp q90), ~35 s sequential, ~10 s at 4 in parallel.
> 300-user test ≈ ¥400-600, ~135 MB. Final sheet: `design/concepts/moon/stickers/final/final-closed-4friends.jpg` (best of run1/2/3/4).
> Open gap: the hood-up gate (red pixels above/beside the head) cannot see a slightly raised hood (e01 surprised, e07 sad, e03 surprised show a hood peeking behind the head);
> production needs a cheap vision check (~¥0.3-0.5) or a human spot check, and the prompt wording "hood lies flat on the shoulders" is not 100 % obeyed.
> The data model (section 4) stays, with `open` always null.

> **UPDATE 2 (owner 2026-12-20): NO still-only stickers.** The default pack is THREE looping motion stickers for ordinary conversation (ふつうに話す, うれしく話す, おどろいて話す),
> 24 frames @ 12 fps, closed mouth, calm small motions; big motions are user-made. Per user: 12 klein pictures ≈ ¥1.9-2.0 (measured: ¥2.0 per user incl. rerolls), ~35-45 s,
> ~1.0 MB (3 sheets x ~340 KB + posters). The 8-emotion still set above is superseded; its gate, data model (slot = motion manifest `{kind:'motion',...}`) and caps still apply. See MOTION-STICKERS.md.

## 1. Idea
Each user has the flat 2.7-head chibi (`public/lab/chibi2d/<id>.webp`). A cheap image-EDIT model makes, from that picture, one full-figure
**sticker per emotion with the matching body pose**, in two mouth states (closed / open). The chat swaps stickers; code only adds small bob / zoom /
effects and the 2-frame lip flap. No face-part swapping by code; blush (if wanted) is added by code, never baked in.

## 2. Model and measured numbers (Runware's reported cost, ¥155/USD)
| item | value |
|---|---|
| model | FLUX.2 [klein] 9B KV `runware:400@6`, 512x768, 1-2 reference images (`referenceImages` works) |
| price | $0.00104 = **¥0.161 / picture** (768x1152: ¥0.30). 4B `runware:400@4` ¥0.17, 9B `@2` ¥0.20 |
| **do NOT use** | 9B Base `runware:400@3`: **¥3.89 / picture** (24x), 29 s, no better (also pulled the hood up) |
| time | 2-5.5 s per picture (avg 4.3 s) |
| background | green #00ff00 + free local chroma key (no paid cut-out); clean, 0 gate failures on background |
| size | ~58 KB per keyed webp (q90, 512x768) -> a 16-image set ~0.9 MB; q75 / 384x576 would roughly halve it |
| not tested | `bfl:flux@3-image-klein` (price unknown, budget) |

Per user (16 images, 8 closed + 8 open, open mouth rejected on ~50 % of tries in run2): about 8 + 16 pictures = **~¥3.9** (≈ ¥4-4.5 with rerolls),
~40 s at 4 in parallel, ~2 min sequential. 300-user test: **~¥1,200-1,400**, ~85 MB (q90). Neutral+happy first = 4 images ≈ ¥0.8.

## 3. Pipeline (v2)
1. Original chibi on flat green = reference 1; a head close-up (top 31 %, face and hair only, **no hood**) = reference 2 (identity).
2. Closed sticker = edit of the original (all 8 emotions, incl. neutral, same chain => one style).
3. Open sticker = edit of the closed sticker ("only the mouth"), then **only the head zone (top 37 %, centre, 10 px feather) is composited from the open edit
   onto the closed sticker**, so the body cannot shimmer. If the gate rejects it 3 times the emotion has **no flap** (closed only).
4. Colour normalisation: the red robe's mean RGB is shifted back to the original (robe distance 21 -> ~3.5).
5. Gate (free, local, up to 3 tries with new seeds): clean green border; figure height ratio 0.94-1.06; top drift <= 14 px; central head-zone IoU >= 0.8;
   robe colour distance <= 16 after normalisation; **hood-up** (red robe pixels above the face) ; open edit: pose moved outside the head <= 7.5 % of the figure,
   eyes/head changed besides the mouth <= 12 %, silhouette mismatch inside the head zone <= 600 px (a hand/arm moved).
   (The hood-up and silhouette gates were added after run2 and checked by free replay of run2's pictures: they catch the four visible failures; not yet exercised paid.)

## 4. Data model (user-customisable emotion slots)
```
StickerSet   { userId, headVersion, generatedAt, status: 'none'|'partial'|'ready', model, slots: Record<EmotionId, StickerSlot> }
EmotionId    'neutral'|'happy'|'laugh'|'surprised'|'sad'|'angry'|'shy'|'thinking' (+ later user-defined ids)
StickerSlot  { slotId: EmotionId, closed: {url, thumb, w, h}, open?: {url, thumb}|null   // null = no flap
               version: number, source: 'auto'|'user', createdAt, rerolls: number, gate: {tries, ok, why?} }
```
- A **re-roll** makes a new auto version (`source:'auto'`, version+1) with the same prompt/new seed; a **replace** stores the user's own picture
  (`source:'user'`, version+1; same canvas 512x768, transparent, checked by the free gate). Old version kept until the new one is accepted, then deleted.
- The chat asks the server for `slot(emotionId)`; resolution order: user slot -> auto slot -> original chibi.
- Which emotion shows when is a separate mapping the user can edit later (emotion -> slotId); presets only, no "strong gag / strong effect" modes (owner).
- Storage: next to the head files (`head3d/<shard>/<userId>/<version>/stickers/<slotId>.<closed|open>.webp`), removed with the head version / account.

## 5. Owner-accepted answers (design questions)
- **When:** on the first Moon chat entry generate **neutral + happy first**, the rest in the background.
- **Caps:** per-user and per-day regeneration caps (numbers to set; a re-roll of one slot ≈ ¥0.3-0.8).
- **Fallback while generating:** the original 2D chibi.
- **Partial sets:** use stickers where they passed the gate, the original chibi elsewhere (and closed-only where flap failed).
- **Quota:** sticker files are **not** counted in the user's storage quota (same as head files).
- Still open: queue concurrency and retry policy (a failed open mouth costs ¥0.16 per try), vision-model identity check (not used; ~¥0.5 each, judged by eye here),
  lazy loading (load closed first, open on first speech, thumbs 128x192), webp quality.

## 6. Honest status
See the experiment report: identity and style hold well, body poses match emotions, robe colour fixed by normalisation, but the open-mouth edit often moves hands (hands-on-face
poses), the hood sometimes goes up, and a few pairs show a seam; a human must still check each set by eye before a user sees it.


## 7. Decisions 2026-12-20 (owner): how stickers are chosen and sent
- **The sender chooses, per message** (not the system): the Moon chat's input is voice; the selected sticker is the speaker while the sender holds the mic; sliding sideways while holding switches the sticker from that point in the sentence (a mark `{at, slot}` in the message meta). The keyboard has a strip: tapping another sticker starts it from the caret. Setting 自分で (default) / 自動 (the mood rules choose from the text after transcription) / ふつう (neutral only).
- **Per-phrase switching** is end to end in the lab (meta `marks`, max 12, ids not emotion names only). The receiver plays one continuous line and the figure swaps at each mark when that part of the text appears.
- **Packs, not 8 fixed slots:** `StickerPack` / `StickerSlot` (apps/web/lib/moonchat/stickers.ts): ordered, ids, an optional `emotion` (for the auto choice and fallbacks), an optional motion variant (`kind:'motion'`, url, frames, durationMs). The selector scales to 20-30+. Users making their own (image or video generation), paid extras and motion stickers are LATER: no creation or purchase UI exists; nothing is decided about prices or limits. A motion sticker would play instead of the still while its line is spoken.
- Closed-mouth stickers only (section 0 above): the open-mouth pairs are not used.

## 8. Decision 2026-12-20 (owner, later): NO still-only stickers; default = three motion stickers
Supersedes sections 0-7 where they describe the 8 emotion stills. A user's default pack is THREE motion stickers (ふつうに話す, ばんざい, びっくり飛び上がり) that loop while the person speaks; the first frame is the poster (idle / reduced effects / loading). The 4th onward is made by the user (paid or free is the owner's later decision). Generation cost per user about ¥6 (3 x ¥1.9 klein stop-motion defaults), ¥6-8 with rerolls, versus about ¥1.3-2 for the 8 stills. `StickerPack` = ordered list of `StickerSlot {id, order, name, emotion, kind:'motion', still (poster), motion{url, frames, cols, cellW, cellH, durationMs, loop}}`; `emotion` makes the text 自動 choice and the fallback work with any pack size (see MOONCHAT-STAGE1.md stage 1e). The open-mouth pictures are used only by the flap experiment page.
