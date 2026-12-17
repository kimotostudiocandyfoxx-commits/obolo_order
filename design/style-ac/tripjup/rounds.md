# 木星の旅 見る角度の記録（R19 作業、ヘッドレス SwiftShader、縦 390x780 / iPad 820x1180 / 横 1180x820）

fps はソフト描画なので参考外（実機は `?debug=1`）。

## 第1周
- 欠点: 高い所でプレイヤーが画面の上に消える（カメラの縦追従が高さの5%ぶん遅れる）。雲の絵（133x85）を大きく使うとにじむ。島が霧で見えない。
- 直し: 縦追従の減衰を高さ30までに限定。大きな雲の絵の案は廃止し、コードで描く雲の海（2層）に。空では霧を薄く。
## 第2周
- 欠点: 遠景が上下ミラーで万華鏡のよう。墨の縁取りの裂け（法線の膨らまし）。画面いっぱいの大きな葉のかたまり。
- 直し: 遠景は縦に1枚だけ（上は空ドームへ、下は霧へ消える）。縁取りは幹の軸まわりの拡大に変更。葉のカードを小さく、近づくと縮んで消える。葉の緑に筆あと模様。
## 第3周
- 欠点: 木の中にカメラが入ると縁取りが画面を覆う。
- 直し: 縁取りは樹冠の外側（半径+10）にいる時だけ。
## 第4周
- 見た結果: iPad の空（雲海・島・HUD 1.45倍）、横の森、縦の梢が読める。残り: 大木の大きな平らな葉の面（モデルの形）はまだ平ら。秘密の森は上空からは見えるが、森の中の撮影位置が幹に重なって評価できなかった（実機で）。実機のfps・iPadでのタップの感触は未確認。

## R107 (comfort turning, rigid trees, backdrop, low player, richer trees, painterly program)
- Rigid trees: `localYaw` (world/sphereCells.ts) keeps every tree/crown/ornament planet-fixed; crown strokes are fixed brush patches on the crown surface; test: feature point spread < 0.6 units with the fix, > 3 without.
- Comfort turning (`?ctl=c` default, `slow`, `a`, `legacy`): max yaw rate a@90 2.28 rad/s (accel 13.4) vs c 0.70 (1.39), c U-turn about 3.3 s; plot comfort-yawrate.png.
- Player lowered (projection shift), spawn flow (`?spawn=near|mid|far`, spawn-flow.png), backdrop panels, painted grove (tree-art.jpg), paint=flow|impasto (paint-sheet.jpg), look sheet (look-sheet.jpg).

## R107 critic rounds (Gemini via planet-mini.yml; planetmini/trip107/out/c-r*.md)
| round | what | beauty | depth | richness | polish | readability | premium | comfort |
|---|---|---|---|---|---|---|---|---|
| r1 | baseline (look=base) | 5 | 6 | 5 | 4 | 5 | 4 | 6 |
| r4 | all brush layers, sun, swirl sky, effects | 6 | 5.5 | 6.5 | 3.5 | 5 | 3.5 | 6 |
| r6 | finer strokes, sun shading, parchment tags | 6.5 | 6.5 | 7 | 4 | 5.5 | 4.5 | 6 |
| r7 | + painted grove, flow+impasto, painted HUD | 6.5 | 6 | 6.5 | 4.5 | 5 | 4.5 | 5.5 |
Verdict every round: not yet premium (Okami/Journey/Gris); backdrop and grove are strongest, foreground (player/orb flat shading, ground contact seams, growth dissolve noise, crossed-plane seams) lags.
