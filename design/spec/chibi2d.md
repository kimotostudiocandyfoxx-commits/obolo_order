# Per-user 2D chibi (4.3 heads) — material only (owner 2026-12-20)

Status: **material, not in production.** Nothing shipped reads it (`CHIBI2D_ENABLED = false` in `apps/web/lib/user/chibi2d.ts`).
Owner's idea: the friend at the lower left of the plaza tap card is a small 3D render today (a soft, half-transparent bottom, low
resolution; a bigger or richer 3D would be heavy on that screen). Every user could also have **one crisp painted 2D chibi** of
about 4.3 heads, full body, to use there and later on the profile and other cards.

## 1. The asset

| | |
|---|---|
| Picture | the member's chibi: their own chibi HEAD (the 3D head pipeline's front view) on the approved robe body (deep red hooded robe, cream trim, blue clasp, dark trousers, brown boots), ≈ 4.3 heads tall, standing, slight three-quarter turn, arms down; painted storybook style with a thin warm brown ink outline; no ears, wings, props, hats, text, shadow |
| Files | `chibi2d.webp` 512 × 768 (webp with alpha, the figure trimmed, centred, feet 16 px over the bottom) + `chibi2d-t.webp` 256 × 384 thumb |
| Size | ≈ 40-80 KB + 12-25 KB per user |
| Storage | the head's own per-version folder: `head3d/<shard>/<userId>/<version>/chibi2d.webp` / `chibi2d-t.webp` (media kind `head3d`), so it is **outside the member's quota**, kept apart per user and per head version, removed with the version (7 days after a newer head; 〔写真を消す〕 and account deletion remove all) — the same rules as the 3D head (DECISIONS-LATEST §5a). A new look = a new head version = a new chibi. |
| Record | `look.head3d.chibi2d = { url, thumb }` (to add when it is wired; nothing stores it yet) |

## 2. How it is made (no extra cost besides one picture)

It reuses the head pipeline's output instead of starting again from the photo:
`photo → painted head → chibi FRONT head (already made for the 3D head)` → **one more picture**: GPT image (the pipeline's own
`chibiModel`, 1024 × 1024 only, quality medium) with two references, the member's chibi front head and the approved robe chibi
(`design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp`) → background cut (`runware:109@1`) → a free local gate (one standing
figure, not cut at the edge) → a cheap vision check (same person, full body, robe, no extras) → trim, 512 × 768 + thumb.

| Step | Cost (measured in the 3D head e2e, Dec 2026) |
|---|---|
| GPT image medium + background cut | ≈ $0.034 (≈ ¥5.3) |
| vision check | ≈ $0.003 (≈ ¥0.5) |
| **per user** | **≈ ¥6; ≤ ¥10 on average with a re-roll on about one in five; hard cap ¥12** |

Script: `scripts/chibi2d/make.mjs` (DRY=1 runs the free part only). Workflow: `.github/workflows/chibi2d-lab.yml` (dispatch
only; the Runware key is the GitHub secret; writes webp + logs to `apps/web/public/lab/chibi2d/`). Fictional test people only.
In production it would be one more step of the head job right after the chibi front (same retries, same per-user cap line).

## 3. Using it

- Loader `apps/web/lib/user/chibi2d.ts`: `pickChibi2d(record, displayHeight)` → the thumb for small cards (≤ 384 device px), the
  full picture for big views, else the front frame of the 3D head's `cards` strip (today's render), else nothing.
- First set (2026-12-20, run 50562515016): 12 fictional people, ¥65.9 (11 at the first try ¥5.1, e10 re-rolled ¥10.0); sheet `design/style-ac/planetmini/e2e/frames/chibi2d/contact.jpg`.
- Lab: `/lab/chibi2d` (?w=phone|ipad): the set at the tap-card friend size (120 px phone / 180 px iPad) and side by side with the
  3D fallback.
- Candidates for later (owner decides): the tap card's lower-left friend, profile, friend lists, Bluena cards, share images.
