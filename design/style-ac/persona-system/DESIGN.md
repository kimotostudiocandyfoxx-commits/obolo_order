# ペルソナの新しい仕組み（v5）設計

2026-12-13 依頼主の決定をもとにした設計です。本番はまだ変えていません。試作は `/lab/persona5` で見られます（アプリからはつながっていません）。

## 1. かんたんに言うと

- **体（服・ポーズ・手）は、こちらで先に作っておきます。** みんなで共通に使います。手はチェック済みなので、失敗しません。
- **顔は、メンバーごとに「顔セット」を1回だけ作ります。** 中身は、表情 × 顔の向きです。
- **ペルソナを着がえる時は、アプリの中で「体＋顔」を重ねるだけです。** 何回変えても0円で、一瞬で変わります。
- **お金がかかるのは、自分の見た目（顔・髪型）を変えて、顔セットを作り直す時だけです。**
- **ペルソナは、物語が進むごと・準備ができるごとに、少しずつ増やします。** 最初から128個は出しません。
- **最初のセット（全員がここから選ぶ）は、「秘密結社」のフード8種類です。** 魔法使い系などは、あとから解放します。
- **2つの色を分けます。**
  - **イメージカラー**：ずっと同じです。オーラ・魔法の光・チャットの名前の光・自分のUFOやコロリンの光に使います。**光だけで、服には使いません。**
  - **服の差し色**：ペルソナごとに8色から選べます。「おまかせ」を押すと、イメージカラーに合う色を選びます。

## 2. 重ね方（アプリの中でやること）

下から順に、次のように重ねます。

1. **体の絵**
   - フードの中の顔のところは、先にフードの内側の暗い色でぬっておきます（「顔の窓」）。
2. **手の肌の色**
   - その人の顔の肌の色に合わせます。プログラムでやります。
3. **服の差し色**
   - 体は差し色の部分だけ「ティール」で描いてあります。そこだけ、選んだ色にぬりかえます。プログラムでやります。
4. **自分の顔**
   - 選んだ表情の顔を、体の元の顔の位置と大きさに合わせて置きます（ほおの高さと顔のはばで合わせます）。
   - フードのふちの影を上からかけて、顔の窓の形で切り取ります。
   - 髪の上の方と後ろはフードの中に入って見えず、前髪と横の髪だけ見えます。
5. **オーラ**
   - 姿の形をイメージカラーでぬって、ぼかして後ろに置きます。

### フード・帽子・ヘルメットのきまり
- **フード**：顔の窓の中だけに顔を出します。フードのふちが顔の上にかかります。
- **帽子・ヘルメット**：体の絵を「帽子の前」と「帽子の後ろ」の2枚に分けて、その間に顔を入れます（つぎのセットから）。
- **フードなし（髪が全部見える）ペルソナ**：顔の窓を「頭まわり全体」にします。体は「髪が肩にかからない形」で描きます。

## 3. 費用

### こちらが1回だけ払うもの（体）
| もの | 1つあたり | 最初のセット（8種類×女性・男性） |
|---|---|---|
| 手のひらポーズの体（GPT-Image） | 約7〜9円 | 16体 約130円 |
| 立ちポーズ（手のひらの体を、手だけ描きかえる） | 約3円 | 16体 約50円 |
| 顔の窓のしるし（顔の場所をぬる） | 約3円 | 16〜32枚 約50〜100円 |
| 飛ぶポーズ（あとで） | 約3〜9円 | 16体 約50〜150円 |
| 顔の向き3つ分にするなら（体を左向き・右向きでも用意） | 体の数×2 | — |

- 新しいセット（魔法使い系など）も、8種類×女性・男性で、だいたい1セット 約250〜400円です。
- 全員で使い回すので、メンバーが増えても増えません。

### メンバーごとにかかるもの（顔セット）
| 顔セット | 中身 | 費用 | マナの目安 |
|---|---|---|---|
| はじめ（おすすめ） | 表情4つ × 正面 | 約12円 | 約14マナ |
| 標準 | 表情8つ × 正面 | 約24円 | 約27マナ |
| 大きめ | 表情8つ × 向き3つ | 約72円 | 約81マナ |

- 1枚 約3円です（Seedream 5.0 flash で頭のまわり512だけ描きかえ＋背景取り 約0.3円）。
- マナは、今の値段のきまり（manaFor10、だいたい円×1.12）での目安です。
- **着がえ（体・ポーズ・表情・差し色）は0円です。** アプリの中で重ねるだけで、生成しないからです。

### 今の値段（MAKE_COST.profileLook 42.1マナ）への影響
- 今の profileLook は、「姿の候補・立ち姿・話す時の表情3つ・まばたき・後ろ姿・星のミニ・水星の船・火星のライダー…」の合計です。
- 新しい仕組みでは、**「姿の候補」「立ち姿」「話す時の表情」の部分が、顔セットに置きかわります。**
- 顔セット「はじめ」（約12円）なら、今とほぼ同じか少し安くなります。「標準」（約24円）なら、少し上がります（＋数マナ）。
- 星のミニ・水星の船・火星のライダーは、その人の見た目（顔・髪）から作るので、今のまま変わりません。ペルソナを着がえても作り直しません。
- チャットの演出（神々しい・バトル漫画のポーズ）も、あとで「共通の体×自分の顔」にできます。そうなると、ポーズを描く代金がほぼなくなって、値段を下げられます。

## 4. 解放のしかた
- 最初は「秘密結社」8種類から選びます。
- 物語の章が進むたびに、新しいセットが解放されます（魔法使い系・各惑星のセットなど）。準備ができたものから足していきます。
- 「かっこいい系／きれい系」は、男女の言葉を使わずに選ぶボタンです。いつでも反対側も見られます。
- 特別な姿（イベント・季節）は、あとで別に売ることもできます。

## 5. 作る順番（案）
1. **最初のセットの見た目を決めます**（秘密結社8種類×女性・男性の一覧を、依頼主が見て落とします）。
2. **体を本番用に仕上げます**：手のひら・立ち・飛ぶの3ポーズ、顔の窓、差し色のしるしを用意します。
3. **サーバーで顔セットを作ります**：見た目が決まった時と、変えた時に作ります。確かめ（同じ人か）と、作り直しも入れます。
4. **アプリの重ねる仕組みを、本物の画面に入れます**：プロフィール、ペルソナ選びの画面（ペルソナに合う背景＋オーラ）、ホームの姿。
5. **サーバーでも同じ重ね方をします**：ほかの人に見せる絵や動画用に、1枚の絵にします（CPUだけ、0円）。
6. **チャットのポーズ・物語の場面を「共通の体×自分の顔」にします。**
7. **章ごとの解放と、新しいセットを順番に足します。**

---

## 技術メモ（Technical）

### Data model
- **Persona types (static, shared code)**: `packages/shared/src/personaTypes.ts`, which replaces `acPersonaTypesData.ts` for v5.
  - Fields: `{ id, set: 'starter' | 'wizard' | <planet> | 'event', ja, accentPart, unlock: { chapter?: number; event?: string }, genders: ('f'|'m')[] }`.
  - The starter set lives in `design/style-ac/persona-system/starter-types.json`.
- **Bodies (static assets + meta)**: CDN `persona/body/<pose>-<type>-<g>.{webp, win.png, acc.webp, skin.png}`, plus one manifest entry each.
  - Entry fields: `{ w, h, face: {cx, cy, w, top}, skinLab, angle: 'front'|'left'|'right', hood: boolean, layers?: { front?: url, back?: url } }`.
  - `face` is the old face's cheek row and width. The new head is placed on it.
  - `win` is the face window, as soft alpha.
  - `acc` is the teal accent as a grey luminance layer with alpha.
  - `skin` is the bare skin outside the window (hands).
  - `layers.front/back` hold hats and helmets (the next sets).
- **Poses**: `stand`, `palm`, `fly`, later the chat and story poses. Each pose body carries the head angle it needs.
- **Member head set**: a new table `member_heads`.
  - Columns: `(user_id, look_version, angle, expression, url, meta jsonb {w,h,face,skinLab}, created_at)`, PK `(user_id, look_version, angle, expression)`.
  - It is made by the job `look.headset` when a look is confirmed or changed.
  - `look_version` is the avatar picture it was painted from, so an old set is never mixed in.
- **Member persona state**: in `users.onboarding_json` under `persona5`: `{ type, set: 'f'|'m', pose?, accent: swatchId|'omakase', unlocked: string[] }`.
  - Switching only writes this record, with no job and no mana.
- **Image colour**: the existing day-2 pick `d2.f_d03_colour` (a GACHA_PALETTE id).
  - It is already the member colour of the Mars disc, the record colour and the Mercury ship.
  - For おまかせ or none, use the same nearest-look-hue rule as mars-rider. Nothing new is stored.
  - A rare change goes through the same key.
- **Accent swatches**: 8 fixed swatches (`PERSONA_ACCENTS`: teal, crimson, amber, emerald, cobalt, violet, rose, silver). Teal is the painted default.

### Generation jobs
- **Bodies (offline, ours)**: one queue per set.
  - Palm bodies come from GPT-Image 2.5 Sunburst (transparent). The prompt keeps the hood up, the face fully visible, hair tucked in, no hair on the shoulders, and teal only on the accent part.
  - Stand and fly bodies are a Seedream flash edit of the palm body, changing only the arms.
  - Face window: a Seedream flash edit of the 512 head crop fills the face, neck and visible hair with flat magenta; the magenta is keyed and mapped back.
  - Then `tools/bake_body.py` builds the layers and the meta. A person checks every body (hands).
- **Head set (per member, server job `look.headset`)**:
  - One bust template per angle (a straight-on head, a flat magenta crew-neck shirt) is painted once.
  - The member's neutral head is a Seedream flash edit of the template with their look as reference. It keeps skin tone firmly.
  - Each expression is an edit of the member's own neutral head.
  - Each head is cut by the background model, then the shirt is keyed away and the anchors measured (`bake_head.py` → port to `apps/api/src/look/headset.ts` with sharp).
  - Checks: the cheap vision model confirms one face, the same person as the look, and the expression. One repaint, then give up on that one picture: the set falls back to the neutral head.
  - Mouth-only swaps for talking come later. Each expression's mouth is cropped by its face anchor and alpha-blended, the same idea as the current blink and mouth parts.
- **Cost recording**: the head set is part of profileLook. `profileLookParts` replaces 姿の候補, 立ち姿 and 話す時の表情 with `顔セット（表情×向き）` × N on `PERSONA_HEAD_MODEL`.

### Compositor
- **Client**: `apps/web/lib/persona5/compose.ts` (canvas 2D; this prototype). It draws:
  1. the body;
  2. the skin Lab shift on the `skin` mask (hands to the member's face skin, 90%);
  3. the accent: grey layer + `color` blend + `destination-in`;
  4. the head at `headPlacement` (cheek point on cheek point, width × 1.06), with a hood-rim shade (`source-atop` gradient) and `destination-in` to the window.

  The aura is `auraOf`: the silhouette filled with the image colour, blurred by CSS behind the figure.
  - Everything works in Safari: no `ctx.filter`, and the blend modes are supported.
  - One compose at 640×960 takes a few ms. The skin loop only touches masked pixels.
- **Server (next)**: the same steps with sharp in `apps/api` produce a flat PNG of the persona worn now. It feeds anything that needs a single picture: other members' views, the planet homes, OGP, video renders and the minis' reference. Its cache key is (type, set, pose, expression, accent, look_version). It costs CPU only.

### Where it plugs in
- **Profile**: the persona worn now, from the client compositor. The 〔着がえる〕 sheet holds the unlocked types (きれい系 / かっこいい系), pose, expression and accent with おまかせ, previewed over each type's backdrop with the aura.
- **Choice screen (gacha)**: there is no paid pull any more. Each unlocked type shows its backdrop and the member's own head composited live.
- **Chat**: the chat styles' L1/L2/L3 poses become shared bodies, so a member's pose is (body × their head), with the expression chosen per line.
  - The 神々しい / バトル漫画 style purchase pays for the style set once. The member repaint (chatStyleRepaintMana) goes away, because a new look only remakes the head set.
- **Story**: the member's figure in story scenes is a pose body × head. Cast poses stay pre-made.
- **Homes**: Moon full-size personas, and others' persona pictures, come from the server flat render. Mars riders and Mercury ships stay on the look (unchanged).
- **Minis (planet chibis)**: they stay made from the member's look (face and hair), not the persona, so switching never repaints them.

### Migration
- `AC_PERSONA` (api config, default off) and `AcPersonaService` (`look.acPersona`: full-body stand + fly + palm per member) are off in production. No member has an AC persona, so there is no data to move.
  - v5 adds `PERSONA5: 'off'|'on'` (default off) and the tester toggle 〔新しい世界の姿〕.
  - With PERSONA5 on, `look.headset` replaces `look.acPersona` in the look flow. `acPersonaTypesData.ts` and `personas-v4` remain as a design library: good types can be re-made as v5 bodies.
- The member colour stays `d2.f_d03_colour`. There is no new field.

### Risks and open points
- **Head size and angle**: placement uses the cheek row and face width, which is good for straight-on heads. Bodies are painted with the head straight to the viewer.
  - 3/4 angles need a template and bodies per angle. Check before adding them.
- **Lighting**: the hood shade is a code gradient. A strongly coloured scene light on a body (e.g. a red-lit type) may need a per-body tint value in the meta.
- **Long hair**: under a hood it doesn't matter. For hoodless types, the body must be painted with short or tied hair, and the member's long hair stays behind the shoulders (a hair-back layer from the head below the neckline).
- **Accent key**: only teal is repainted, so the bodies must have no other teal (the prompt says so; checked in the bake: `accentPx`).

## 試作の結果（2026-12-13）
- `/lab/persona5` で、架空の3人 × 秘密結社8種類 × きれい系／かっこいい系 × 立ち・手のひら × 表情4つ × 差し色8色＋おまかせ × イメージカラー9色を、その場で切りかえられます。生成はしていません（0円・一瞬）。
- 12通りの切りかえ一覧：`sheets/switch.jpg`。顔の大きさ・位置・フードのふちの影・手の肌の色は、どの組み合わせでも自然に合いました。
- ここまでの費用：約235円（体32枚・顔の窓32枚・顔セット13枚。予算450円以内）。
- 気になったところ：琥珀や銀の差し色は、差し色の場所が小さい体（夜鴉・紫紺の鐘守）だと目立ちにくいです。差し色の場所を少し広く描くと良くなります。Bさんの「笑顔」は1回失敗したので、作り直しが1枚あります。
