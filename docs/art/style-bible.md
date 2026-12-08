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
