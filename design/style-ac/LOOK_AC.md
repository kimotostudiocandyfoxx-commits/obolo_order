# AC の画風：アプリの絵の作り方（決定 2026-12-12）

依頼主 OK（design/style-ac/levelup/notes.md の試し）。これからアプリの AC の絵は、すべてこの作り方で描く。

## 手本の絵（毎回つける）
- `design/style-ac/levelup/ref/loc-city.jpg` と `loc-classroom.jpg`（広告で OK をもらった、人のいない場所の絵）。
- 人が入った `ac1` / `ac2` は使わない（人がまぎれこむ）。自前の `design/style-ac/refs/style-ref-1/2` も使わない（タッチが弱い）。

## プロンプト（英語のまま・全文）
① 背景・場面（ホームの舞台、ストーリーの背景、キャラ入りの場面、チャットの背景）
```
Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: wide-angle lens with strong perspective, dramatic camera angle, intense golden backlight with volumetric light shafts and floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground elements framing the shot, the composition of a movie poster. Camera never lower than her knees and never looks up her skirt; tasteful, dignified framing.
```
② キャラ・道具・設定画（立ち絵、ペルソナ、ミニ、道具、アイコン）
```
Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph.
```
このあとに場面・キャラの説明、最後に「No text, no labels, no letters, no numbers, no logos.」。

## 送り方
- **今ある絵の塗りなおし**：1回だけ。1枚目の手本 = 今の絵（構図・置き場所・色はそのまま）、2・3枚目 = 上の手本2枚。画質 medium（約5円）。ホームの舞台など大事な絵だけ high（約10円）。2回目はしない。
- **新しく描く絵**：広告と同じ送り方（`paint.mjs` の `adStyle: true`：手本を上に置き、画質はおまかせ）。
- 切り抜きの絵（キャラ・道具・ペルソナ）は `background: "transparent"` で描き、透明部分の色を消してから使う。
- 書き出し：webp 画質 80 前後。

## 道具
- `scripts/style-ac/lookac.py`：上の文と手本のパス（キューを作るスクリプトはここから読む）。
- `scripts/style-ac/restyle.py`：今ある絵をまとめて塗りなおすキューを作る（`design/style-ac-rs-<area>-queue.json`）。
- `scripts/style-ac/restyle-install.py`：塗りなおした絵をアプリの場所・大きさ・形式に戻す。
