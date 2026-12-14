# 火星のホーム：UFO サイズのミニに（2026-12-14）

## 見つけたもの
- 昔の「UFO に乗った2頭身のミニ」は、本番の作り方そのものでした：`packages/ai/src/prompts/planetFigures.ts` の `planetFigurePrompt('mars')`（ちびが自分の服の色と柄の小さな丸い UFO に乗る、下に光の柱なし）。メンバーの見た目が決まるたびに `look.figures`（`apps/api/src/look/figures.service.ts`）が、ほかの星のミニと一緒に描いています。モデルは本番の `PLANET_CHIBI_MODEL`（Seedream 5.0 Flash、1枚 約3円）。
- 試しの8人ぶんは 2026-12-12 に見比べ用として描いてありました（`design/style-ac/marsufo`、Qwen-Image 2.1 Turbo、8枚 約13円、コミット 4582f589 / d6365fc5）。ホームはそのとき切り替えず、等身大のライダーのままでした。
- キャストの UFO（ちびが乗ったムーフォー）は火星の旅のもの（`public/planets/mars-trip/mufo/cast-*.webp`、GPT-Image、design/style-ac-tripqm-queue.json）。

## 変えたこと
- 火星のホームの人を「等身大のライダー（光る円盤）」から「UFO に乗ったミニ」に（`lib/acHome/stages.ts`：figures `mini`、新しい動き `hover`、円盤の光 `hover` はなし、手前の大きさを少し小さく near 0.19）。
- 誰がどの絵か（`lib/acHome/marsHome.ts`）：キャストは旅のムーフォー、メンバーは自分の火星のミニ（本番の作り方）、まだ描かれていない人は自分の色の空の UFO。
- 動き：絵1枚のまま、ゆっくり浮き沈み・少し傾く・少し流れる（7秒、1人ずつずらす）。動きを減らす設定では止まる。
- 試しの8人：見比べ用のミニを、ほかの星の見本と同じ AC の塗りなおし（GPT-Image、restyle の people と同じ作り方）で描き直して置きました（`design/style-ac-marsmini-queue.json` → `design/style-ac/marsmini/sample/mars` → `install.py`）。
- 前の等身大ライダーの並べ方は、`stages.ts` のコメントに残してあります（figures `dedicated`、figAspect 2/3、hover）。火星のショー・シアター・旅は今まで通りライダーを使います。

## 確かめたこと
- iPhone SE・iPhone 15・iPad 縦・iPad 横で、メンバーと見本の両方（`e2e/mars-home.spec.ts`：みんな `mini`、等身大ライダーの絵が0、動きは `hover`、見本は8人の UFO ミニ）。
- 見直し：1回目は手前のミニが大きすぎ → near 0.21 → 0.19。2回目で見本を AC の塗りに差し替え。

## 費用
- 見本8人の塗りなおし：約41円（7枚 約36円 ＋ 失敗した1枚の描きなおし 約5円）。
