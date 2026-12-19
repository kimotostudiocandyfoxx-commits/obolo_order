# 画面サイズと入力の決まり (screens / input parity)

最終更新: 2026-12-19。どの星でも「どんな画面・どんな入力でも楽しめる」ための、**共通の決まり**と**自動チェック**。
後から画面ごとに手で直すと、変更のたびに全部を直すことになってミスが出るので、決まりは土台(lib/screen, lib/input)に置き、
チェックは機械が毎回やる。

## 1. 画面クラス (lib/screen/screenClass.ts)
| クラス | 例 | 備考 |
|---|---|---|
| phone-s | 360x640 | 縦の小さい携帯 |
| phone | 390x844 | 基準。トークンは全部 1 |
| phone-land | 844x390 | 横向き携帯 |
| tablet | 820x1180 | iPad 縦 (今の見た目のまま) |
| tablet-land | 1180x820 | iPad 横 |
| square | 800x800, 1024x1024 | 正方形・分割表示 (縦横比 0.8-1.25) |
| desktop | 1440x900 | PC |
| tv | 1920x1080, 3840x2160 | 幅 1800 以上の横長。離れて見る (lean-back) |

`tokensFor(w, h)` / `useScreenClass()` が返すもの: `uiScale` (HUD・カード・額縁の倍率。phone=1, iPad=min(**1.5**, 短辺/390) ← 依頼主の決定: iPad の上限は全シーンで 1.5 に統一, TV=最大3), `tapMin` (押せる最小サイズ: タッチ44 / PC40 / TV72), `maxContentW`, `leanBack` (TV: 自動再生・操作は隠す), `thumbZone` (親指が届く下 1/3 を使うか), `gutter`, `fov()` (3D の縦 fov: 縦長はそのまま、正方形・横長で少し広げて主人公と木が切れない)。
`?screen=WxH` で、ウィンドウを変えずにそのクラスのトークンで見られる(ラボ用)。
**新しい画面・部品を作るときは、サイズを px で直書きせずこのトークンを使う**。phone / iPad 縦の見た目は変えない。

## 2. 入力の対応表 (lib/input/parity.ts)
| 操作 | タッチ | マウス / トラックパッド | キーボード | TVリモコン / ゲームパッド |
|---|---|---|---|---|
| タップ(開く・しまう・決める) | タップ | クリック | Enter / Space | 決定 |
| スワイプ・フリック | 指で払う | ドラッグ(=スワイプ。pointer イベントなので同じ) | 矢印キー | 十字キー |
| 縦・横のスワイプ(階・リング) | 払う | ホイール(横は Shift+ホイール) | 矢印キー | 十字キー |
| 戻る・閉じる | 下へ払う / ボタン | Esc の代わりに戻るボタン | Esc / Backspace | 戻る |
| 飛ぶ・操縦 | 押し続け | (押し続け) | 矢印 / WASD | 十字キー |
| 次・前のターゲット (額縁) | - | - | Tab / ]  [ | 十字キー+決定 (フォーカスリング) |
| ホバー | - | 見た目だけ(なくても全部使える) | - | - |
**ホバーに頼らない**。フォーカスリングは、キーボードを使ったときだけ出る (MeadowFocus)。
実装済み: メドウの操縦(矢印/WASD)・額縁のフォーカス(Tab/Enter)・タップカード・ショータイム(左右=次/前、Enter=カード、Esc=出る)・マイ○○/推しの木の部屋(左右=リング、上下=階、Enter=開く、Esc=出る)・ショータイム/部屋のカード・空/島の操縦(useHoldSteer)。
これから: 空のマップ・島の木パネル(TreePanel2)のキー操作、TV向けの大きなフォーカス枠(`tapMin` 72)、ゲームパッドの Gamepad API ブリッジ(今はリモコンが矢印キーを送る前提)。

## 3. 自動チェック (scripts/screens/run.mjs)
```
cd apps/web && npx next dev -p 3417          # 別ターミナルで起動
node scripts/screens/run.mjs                  # 主要シーン x 主要サイズ (core)
node scripts/screens/run.mjs --sizes all --planet mercury   # 全サイズ + 水星
node scripts/screens/run.mjs --scenes meadow,tapcard --sizes phone,tv-1080
```
開くシーン: meadow, tapcard (タップカード), forsale (売り物カード), sky, island, room (マイ○○), oshi (推しの木), showtime, + `--planet mercury` で /lab/planet/mercury。
自動で調べること: (1) 画面外へはみ出した要素(中心が画面内で、大きさの12%以上はみ出す) (2) ボタン・HUDどうしの重なり(小さい方の35%以上) (3) 押す所が最小サイズ未満 (4) 横スクロール (5) console / page エラー。
出力: `scripts/screens/out/` に各シーンのコンタクトシート(`sheet-<scene>.png`)、全体(`sheet-ALL.png`)、`summary.md` / `summary.json`。赤枠 = FAIL。1件でも FAIL なら終了コード 1。
**ワーカーは push の前にこれを回す** (サイズを絞ってよい: 触ったシーンだけ)。

## 4. 依頼主の決定 (2026-12-19)
- **dpr 1 が全シーンの標準** (`STANDARD_DPR`, lib/screen)。空・ショータイム・メドウ・部屋 すべて上限 1、遅いときだけ 0.85 へ下げる。
- **iPad の UI 倍率の上限は 1.5 で一本化** (`UI_SCALE_MAX`)。
- 空の三角形の予算は当面 80k。

## 5. 今ある問題 (マトリクスの結果, 2026-12-19) と対応
直した: 部屋 / 推しの木の「かたち」ボタンが 34px → 44px (全画面)。
後で直す (メモ):
- **TV (1920x1080)**: 空・島のHUD(おうち/ちず/そらへ 56-59px)、ショータイムの操作ボタン(46-52px)が 64px 未満。`useScreenClass().uiScale` で拡大する (空の担当ファイル: SkyLab / IslandLab と Showtime の操作列)。
- **TV / PC の部屋・推しの木**: リングが画面の中央に小さく、左右が余る。横長では `maxContentW` 内に収め、カメラを寄せる (roomScene のカメラ: `fovFor` を使う)。
- **横長携帯 (844x390)**: メドウのデバッグ帯 (`?debug=1` のときだけ) が主人公を隠す。通常表示では出ない。
- 空 (sky) はどのサイズでも HUD は収まっている。島の「ちょうど真ん中の木」の案内文は横長で小さい。
- 未確認: ゲームパッド API の橋渡し、空マップ・島の木パネルのキー操作。

Extra check: `scripts/screens/eight.mjs` (the numeral 8 centred in the for-sale coin, see winged-frame.md "The 8 on the coin is centred by its ink"); run it with the screen matrix.
