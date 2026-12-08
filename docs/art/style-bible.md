# OBOLO ORDER 絵のルールブック（たたき台）

2026-12-08 の相談で決めた方向：**キャラはデフォルメのまま、世界は映画のように豊かに**。
これから作る絵は、このルールに合わせる。見本は `design/style-samples/`（作り方は `scripts/style-samples/mk-queue.py`）。

見本でわかったこと（2026-12-08）：
- 背の高い今の絵（火星のライダー）だけを参照に付けると、ふつうの等身（6〜7頭身）で描かれる。3.5頭身にしたいときは、ちびキャラの絵を**1枚目**の参照にして、頭身をはっきり文章で書く（下の「頭身の文」）。
- 人のキャラ（MIKIE）は 3.5頭身を頼んでも 5頭身くらいになりやすい。人でないキャラ（オニモンク、KIMORIN）はきれいに 3.5頭身になる。人のキャラは 4〜5頭身まで許す。
- 火星のライダーは、客席に背を向けると顔が見えない。主役は**こちら向き（斜め前）**に描く。

## 1. キャラは2つの段階

| 段階 | どこで使う | 頭身 | 方向 |
|---|---|---|---|
| コロリン（マスコット） | ホーム、チャット、土星のレコード、カード | 2頭身 | まんまる、かわいさで勝負。ブランドの顔 |
| ショーのフィギュア（アバター） | ランウェイ、ドライブイン、風船さんぽ、パーティーなど、主役として大きく出る場面 | 3.5頭身くらい | スタイリッシュなアニメ調。10代後半の男子が見てもカッコいい。赤ちゃんっぽくしない |

- 公式キャラ（KIMORIN⭐︎、MIKIE、オニモンク、クロコパトラなど）はアニメ映画にも出る。**デザイン（服、色、小物、シルエット）は変えない**。変えるのは等身と描き方だけ。
- リアル寄り（写真っぽい顔、3DCGっぽい質感）はしない。不気味に見えやすく、コロリンの「推したい」気持ちが弱くなる。

## 2. 描き方（全部の星で同じ）

- 背景：アニメ映画の背景美術。描き込みと奥行き、空気感、光の筋。
- キャラ：くっきりしたセル塗り＋やわらかいグラデーションの影。線は太すぎず、迷いのない線。目はつやつや。
- 光のルール：**キャラには必ずその場面の光を当てる**。背景の光の色でふちに光（リムライト）を入れる。夜の場面に昼の光のキャラを置かない。
- 解像度：主役で大きく出る絵は、表示の大きさの1.5倍以上で作る（小さい絵を引きのばさない）。
- 切り抜き：ふちに白いにじみ（ハロー）を残さない。

## 3. 星ごとの「味付け」（描き方は同じで、光と色と質感で変える）

| 星 | 味付け | 色 | 光 |
|---|---|---|---|
| 土星 | パステルのレコードの世界 | ピンク、ミント、ラベンダー | やわらかい虹色 |
| 木星 | 森と空の冒険 | 深い緑、金色 | 木もれ日、ホタル |
| 水星 | オーロラの海と船の旅 | 群青、ターコイズ、金 | 月とオーロラ、ランタン |
| 火星 | ネオンの映画（フィルムノワール） | 赤、マゼンタ、シアン | スクリーンの青い光、ネオン |
| 金星 | 夕焼けの雲の上のラジオ | ピーチ、ローズゴールド | 夕日、やわらかい逆光 |
| 海王星 | 光る深海（怖くしない） | 青、ティール、紫 | 生き物の光、プランクトン |
| 冥王星 | 絵本のような雪の夜の図書館 | 藍色、雪の白、ランプの橙 | ランタン、月、オーロラ |
| 天王星 | ポップなファッションイラスト | キャンディのパステル | スポットライト、フラッシュ |

## 4. やること / やらないこと

- やる：主役（コロリン、作品、作った人）がひと目でわかる構図。手前・真ん中・奥の奥行き。場面の光でキャラを照らす。
- やる：同じ画面に出る絵は、同じ描き方にそろえる（水彩のちびキャラと、リアル寄りのフィギュアを並べない）。
- やらない：文字を絵に描き込む（文字はアプリで重ねる）。写真っぽい顔。暗すぎて怖い夜。情報を詰め込みすぎた画面。
- やらない：本物のユーザーの写真を絵に使う・置く。

## 5. GPT-2.5 Sunburst に渡す文（コピーして使う）

共通の描き方（プロンプトの最後に付ける）：

```
ART STYLE: high-end Japanese anime feature-film key art. Painterly, cinematic backgrounds with depth and atmosphere;
characters in crisp cel shading with soft gradient shading, clean confident line art, glossy eyes. Characters drawn in
STYLISH 3.5-HEADS-TALL ANIME FIGURE PROPORTIONS: taller, cooler and more fashionable than a 2-head chibi, NOT babyish,
NOT realistic, NOT a 3D render, NOT a photo. LIGHT RULE: every character is lit by the scene's own light, with a coloured
rim light that matches the background's light sources. No text, no letters, no numbers, no logos, no watermark, no UI.
```

頭身の文（3.5頭身にしたいとき、上の文に足す）：

```
PROPORTIONS ARE THE MOST IMPORTANT RULE: a stylish DEFORMED anime figure exactly 3.5 head-heights tall — the head is big
(about 29% of the whole height), the body and legs short, hands and feet slightly oversized, like a premium anime
collectible figure in deformed proportions. Still cool and fashionable: sharp confident eyes, a stylish pose, detailed
costume — NOT a round baby chibi, NOT normal tall proportions.
```

公式キャラを描くとき：そのキャラの今の絵（`apps/web/public/planets/mars-rider/cast-<key>.webp` と
`apps/web/public/planets/sample/fig-<planet>-<key>.webp`）を参照画像に付けて、
`keep the exact design from the attached character references` と書く。

切り抜く絵：`everything around it is plain flat light grey (#C8C8C8), no shadow on the background.` を付けて `cut: true`。

コロリン（2頭身）：`a round 2-heads-tall chibi mascot, soft and squishy, big sparkling eyes` と書き、ショーのフィギュアとは別の絵として作る。

## 6. 費用の目安（GPT-2.5 Sunburst）

- medium：1枚 約3〜4円 / high：1枚 約10〜15円 / 切り抜き：1枚 約0.3円
- 公式キャラのショー用フィギュアを全部（約20人×主な星）描き直すなら、まず1つの星の分（約20枚・約80円）から。

## 7. 人間のユーザーを描くとき（2026-12-08 の見本から）

見本：`design/style-samples/human/`（架空の5人・合成の人物。本物の写真は使っていない）。並べた表は `scripts/style-samples/mk-human-queue.py`。

**2つの段階**
- ミニ（2頭身）：ホーム、チャット、小さい場所。顔の半分くらいが頭。かわいいけれど、子どもっぽくしすぎない。
- ショーのフィギュア（4.5頭身）：ショー、旅、カットイン、プロフィールの大きい絵。脚が長めで、アイドルやリズムゲームのキャラのようにカッコよく。リアルにはしない。
- どちらも同じ描き方（アニメ映画のキャラ絵、はっきりした線、セル塗り＋やわらかいグラデーション）。

**「自分だ」と思える手がかり（必ず残す）**
- 髪型・前髪・髪の長さ・**髪の色**（いちばん大事。フードの影で消えやすい）
- 輪郭・あご・口元、肌の色
- 眼鏡やピアスなどの小物
- フードの下の服（パーカー、カーディガン、ブレザーなど）。何も書かないと、全員が黒い服になってしまう
- 秘密結社のフード付きマントの色、金のふち、動物の耳、丸い金ぶちのサングラス（今の見た目の決まりごと）

**わかったこと**
- 見た目の絵（プロフィールの見た目）だけを渡すと、フードの影で髪の色が消えたり、服が黒くそろったりする。
  → 見た目の絵に、**短い説明文**（髪の色と形、フードの下の服、耳）を添えると直る。説明文は、見た目の絵から言語モデルに書かせればよい（写真は残さない決まりなので）。
- 「フードを少し後ろにずらして、髪の色と前髪が見えるように」と書くと、髪が見えて本人らしくなる。
- サングラスで目が隠れるので、顔だけで「自分だ」とわかるのは難しい。髪と服と小物で本人らしさを出す。ショーで「フードとサングラスを外した姿」を見せると、ぐっと本人らしくなる（見本 `open-a`, `open2-d`）。外すかどうかは依頼主の判断。
- 今の作り方で、写真 → 見た目の時点で消える特徴がある（20歳の青いメッシュは見た目の時点で消えた）。見た目を作る段階の改善も必要。

**ショーのフィギュアの文（コピーして使う）**

```
A full-body SHOW FIGURE of this person in stylish anime proportions about 4.5 head-heights tall (a slightly large head,
long legs, slim fashionable body — like a modern idol / rhythm game character card, cooler and more grown-up than a
chibi, not realistic). Standing in a confident cool pose, front three-quarter view. This person: <見た目の説明文>.
IDENTITY IS THE MOST IMPORTANT RULE: this is the SAME person as in the attached portrait — keep their face shape, jawline,
nose and mouth, hairstyle, hair length and hair colour, skin tone, their accessories and the outfit under the cloak; keep
the secret-society look exactly (the hooded cloak in the same colours with the gold edge, the animal ears through the
hood, the round thin gold-rimmed sunglasses). Same age as the portrait — never older, never a child. The hood sits pushed
back a little so the hairstyle, fringe and HAIR COLOUR are clearly visible. The clothes under the cloak are exactly as
described, not plain black.
```

ミニは最初の1文を `A 2-heads-tall mini character of this person: a big head (about half the height) and a small soft body, cute but still stylish — like premium official chibi art of a popular anime.` に替える。

**費用**：見本は2回で約125円（1回目 34枚 約81円、2回目 12枚 約44円）。1人分のミニ＋ショーのフィギュアは約6〜8円。
