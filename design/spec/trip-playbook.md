# 旅の作り方ノート（trip playbook）

> **OUTDATED in part (2026-12-19), see `design/DECISIONS-LATEST.md`:** per-planet locomotion and landmarks (walk / roll / swim, マイショップ ...): every planet uses the Jupiter meadow template first; planet-only rules come after the foundation; Uranus = 3D data / マイアトリエ.

目的: 木星の旅（球の世界）を、ほかの惑星へコピーするための手順・落とし穴・チェックリスト。仕様は `trip-engine.md`、木星の配置は `trip-jupiter-design.md`。ゲームの中身（目標・報酬・イベント）は依頼主が決める。旅の中身は「気持ちよく飛んで（歩いて・泳いで）惑星の物をブルーナにしまう」だけ。

## 1. 部品の地図
- 計算: `lib/trip3d/engineSphere.ts`（状態、タップ・ダッシュ、人数ルール、空の島ダッシュ）、`world/sphere.ts`・`sphereCells.ts`（球面、セル、固定のランドマーク）。
- 描画: `components/trip3d/SphereCanvas.tsx`（instancing、空、タグ、適応品質）、`lib/trip3d/paint.ts`（絵の筆致のシェーダ：トゥーン段・紙のざらつき・墨の縁取り・苔のムラ・空ドーム・雲の海）。
- キャラ差し替え口: `lib/trip3d/avatar.ts`（`AvatarProvider`: プレイヤーと生き物。クリップ idle/fly、sockets: head/back/handL/handR/feet）。今は `components/trip3d/spriteAvatar.ts`（2Dの絵）。3Dミニは同じ口を実装して `SphereCanvas` の `avatars` に渡すだけ。ほかは変えない。
- 画面と操作: `TripLab.tsx`（HUD、長押し、タップ、iPadは文字1.45倍）。

## 2. 惑星を1つコピーする手順
1. `skins.ts` に皮を書く（`canvas: 'sphere'`、`sphere: SphereCfg`）。R=170（1周約89秒）から始める。
2. モデル（`art.models`）とカード（`art.cards`）。遠景用の焼き込みカード（`art.impostors`）を並べる。
3. `decor`: 確率 p・最大数・高さ・大きさ・硬さ（solid/crown）。landmarkTree が中心の大木。
4. `landmark.home`（惑星の中心の物の位置）。`sky`（上の層）。`secret`（裏側）。
5. 自分とほかの人のミニの絵（背中・横・正面）。3Dミニが来たら provider を差し替え。
6. ラボのページ `app/lab/trip-<planet>/page.tsx` を1枚。`?debug=1` で fps・描画数・三角形・詳細段。
7. 見る周回を4回以上（縦・iPad縦・横・高い所）。毎回「欠点を書く→直す」。

## 3. 数字（目安）
- 解像度の予算: hi 約1.7M ピクセル、lo 0.7M。1秒ごとに実測で調整、下限0.5。さらに遅いと詳細を1段ずつ落とす（縁取りなし → 小物減 → 視界80%）。
- 描画数は約55〜80 calls、三角形 約70k〜(木が近いと 280k)。縁取りは近い木10本まで。
- タップのダッシュ 0.6〜1.3秒、島 1.1〜2.7秒。3連続タップ 8秒以内（テストあり）。
- 絵の費用: カード1枚 約3〜8円、モデル1個 約62円。今回の追加は絵ゼロ（コードで描画）。

## 4. 落とし穴（今回ぶつかったもの）
- カメラの縦追従を高さに比例させると、高い所でプレイヤーが画面外に消える（今は高さ30まで）。
- 遠景を鏡写しで上下に並べると、上を向いた時に万華鏡の空。遠景は縦1枚＋上は空ドーム、下は霧で消す。
- 小さな絵（133x85の雲）を大きく使うとにじむ。大きい雲はコードで描く。
- 法線で膨らます墨の縁取りは、角で裂ける。軸まわりの拡大が安全。木の内側（カメラが樹冠の中）では出さない。
- 球面でテレポートして撮る時は、木の幹と重ならない位置（ランドマークから85以上）へ。
- GPU のないヘッドレスは hi で 5〜15fps。`window.__noadapt=true` で適応を止めて見た目を確認。
- 島や遠い物は霧で消える。空では霧を薄く（near/far を伸ばす）。
- 小さな物のタップ判定は、見かけの大きさに比例させる。

## 5. チェックリスト（毎周）
操作（片手の親指・スティック・タップ）、最初の30秒、見た目（読みやすさ・奥行き・コントラスト・霧）、酔い（ゆったり）、音（`playSe` のフック）、性能、バグ（詰まる・外へ出る・空白・届かない物・背景から戻る・向きの変更・低電力）、安全（通報済みを出さない、名札は表示名のみ）、日本語（やさしく、絵文字なし、「AI」なし）。

## 6. 惑星ごとに変えるもの（見た目・中身のテーマ案。仕組みは変えない）
共通: 乗り物・動き（preset）、パレット、霧、遠景、地面、ランドマークの種類、天気、音（環境音と集める音）、生き物の動き、集める物のテーマ、島や空の層があるか。
- 水星（クラゲ）: 水面すれすれと水中の2層。薄い青・銀、泡、雨粒の波紋。ランドマーク＝大きな灯台クラゲ。集める物＝泡に包まれた物。音＝水の泡。
- 金星: 厚い雲の下の街。桃・金・紫の霧、ゆっくり落ちる花びら、光る雲の通路（光らせず墨と金色の線で）。ランドマーク＝空中庭園の塔。集める物＝花束・手紙。
- 火星: 赤い岩の谷。砂ぼこりの帯、小さな竜巻、遠くの火山。歩く・走る。ランドマーク＝岩のアーチ。集める物＝鉱石・星の欠片。音＝風と砂。
- 土星: 輪の上をコロリン転がる。紫・白の氷、輪の段差、ジャンプ台。ランドマーク＝マイレコードの巨大な円盤。集める物＝レコード・音符。音＝低いリズム。
- 天王星: 傾いた街の気球。青緑・淡い黄、鐘、屋根と運河。歩く（街）。ランドマーク＝マイショップ。集める物＝商品・手紙。音＝鐘と街の声。
- 海王星: 深い青の海。泡、貝、クラゲの群れ、光の筋（絵で、光らせず）。泳ぐ。ランドマーク＝マイ貝（ゲーム貝）。集める物＝貝・真珠。音＝水中の響き。
- 冥王星: 小さく静かな氷の星。薄紫・黒・白、雪、遠い太陽、ハート形の平原。ふわっと歩く・跳ぶ。ランドマーク＝氷の塔。集める物＝氷の結晶・小さな手紙。音＝静けさと風鈴。

## 7. 植生・雲・珊瑚の描き方（筆あとの冠、R19 比較の結論）
ラボの切り替え `?foliage=` に d（焼いたモデルのみ）・a（筆あとの冠）・b（画面全体の油絵フィルタ）・c（巨大な幹）。文字は組み合わせ可（`ab` が既定）。比較表: `design/style-ac/tripjup/foliage-compare.jpg`。
- **勝ち: A + B（軽い仕上げ）。** 地面のモデルは幹と枝だけ（`PAINT.cut` で樹冠より上を描かない）、冠は筆あとで作る。D（焼いた冠）は平らな多角形の葉面が残り、上から見ると特に弱い。
- **C（巨大な幹）は不採用（今は）。** 幹を1.8倍にすると森がスカスカで霧だけに見え、空の層が遠く（雲 236〜272）なって登るのが長い。幹の密度を2倍にしないと成立せず、インスタンス数も倍。将来やるなら密度と開始位置を先に決める。
- **A のレシピ**（`lib/trip3d/paint.ts` の `makeStrokeAtlas` / `makeCrownStrokes` / `strokeMaterial`）:
  1. 筆あとアトラス 512×512（2×2、毛筋・かすれ・先細り）。輝度が色、形が alpha。コードで描く（画像生成0円）。
  2. 冠1つ＝1つのジオメトリ（近 1100 本、遠 300 本のクアッド）を、木ごとに instancing（行列で位置と楕円体の大きさ、`instanceColor` で色のゆらぎ）。木が何本でも描画は近・遠・芯の3回。
  3. 頂点シェーダ: クアッドは常にカメラの方を向く。筆の幅は冠の縁（横から見る筆）で細くなる。筆の大きさは冠の大きさの平方根に比例（巨大な冠は筆の数が増え、大きさはあまり増えない）。揺れは時間で少し。惑星の曲げもここで。
  4. 色: 4色のパレット、上ほど明るい、筆ごとに明るさ違い。alpha テスト（ソート不要）。霧はシェーダ内で混ぜる。
  5. 冠の芯（暗い緑の楕円体、冠の0.8倍）を1つ置く。筆の隙間が黒くならず「葉のかたまり」に見える。筆は芯の外側の殻（0.8〜1.0）に置く。
  6. 近い冠（距離130未満）は細かく、遠い冠は少なく大きく。さらに遠い（約88以上のモデルの木）は焼き込みカード。
  7. 詳細段が上がると近い冠を8本まで、遠い冠を30本までに。
- **B のレシピ**: シーンを RenderTarget に描き、Kuwahara 風フィルタ（4セクタ×6タップ）で全画面に描き直す（`makeKuwahara`、`PostPass`）。詳細1でターゲットを0.6倍、詳細2ではスキップ。lo 品質では使わない。メモリ: 画面と同じ大きさの色＋深度が1枚。
- **雲・珊瑚・草にも使える**: 同じ「アトラス＋1ジオメトリ＋インスタンス＋殻と芯」。雲＝白〜灰のパレットと大きな筆、珊瑚＝枝のかたまりの殻、草＝地面の小さな筆。
- 計測（ヘッドレス SwiftShader、390×780、参考）: D 約8fps・67k tris、A 約7〜10fps・72〜113k tris（+3 draw）、B はフルスクリーン1枚ぶん（約-25%）。実機は未計測（`?debug=1`）。
- 落とし穴: ShaderMaterial で `instanceColor` / `uBendC` を自前宣言すると再定義エラー（three が自動で宣言する／`BEND_GLSL` に既にある）。`instanceColor` の属性は初回にも1つ書いておく。高い所の霧は高さで薄くしないと上から見た森が白くなる。

## 8. 2Dホームを3Dの旅に移す（木星で実施、R19 続き）
目的: 「2Dのホームがそのまま3Dになった」と感じること。手順（`homeSkin`、`?home=0` で旧版）:
1. 基準を決める: ホームの背景絵（`public/ac/stage/<惑星>.webp`）。色を実測する（空・雲・霧・幹・葉・床）。木星: 霧 `#d0b296`（暖かい金の霧）、空 `#3c4a88`、ドーム＝地平の霧 → ラベンダー `#5a6aae` → 深い紺紫 `#222d70` ＋小さな星（グローなし）。
2. 開始位置＝ホームのアバターの立ち位置: 広場の上、マイツリーは左3分の1、前方右に遠景（`startDist` 74、`startYaw` 0.42、`startY` 7、低い所ほど少し上を向くカメラ）。ホームの絵と同じ縦横比（iPad 縦）で横に並べて見る。
3. 遠景パネル: ホームの絵の右7割（空・木星・崖・橋）を縁を羽毛状に薄くして円筒の一部（約57°）に貼り、惑星の向きに固定（`art.homeBackdrop`）。木星の円盤は別カードで空に（`jupiter-disc`）。
4. 広場の床: 描いた石畳（`home-tile`、15単位ごとに繰り返し）を細かく分割した平面に、丸いアルファで苔へ溶かす（球に曲げるので**扇形の円盤は不可**：中が曲げられず地面の下に沈む）。
5. ホームの小物を `SphereCfg.homeSet` に手置き（`x`/`f` ＝ 開始位置から右へ／前へ。`az`/`dist` ＝ 木の周り）: 扉と階段（幹の足元）、ランタンの柱4、光るきのこ5、王座、浮かぶ崖4、橋、ランタンの鎖3。広場の半径85は地面の花を置かない。
6. 木: 幹のモデルに**ホームの樹皮の絵を3軸投影で貼る**（`PAINT.barkTex`、モデルの座標で3方向から。モデルのUVは使わない）＋暖かい茶へのグレード、冠は筆あと（金緑パレット）で低い位置（0.58H）から小さめ（0.27H）。遠くはホームの木の全景カード（`tree-home`）。
7. 絵の作り方: ui-art キュー `design/style-ac-tripjup5-queue.json`（14枚、約104円）。出力は黒背景＋金のにじみの絵で付属の alpha.png は使えない。**色の勾配（にじみ）ではなく質感の強さ（Sobel の勾配）でマスク→閉じる→穴埋め→小さい塊を除く→羽毛状にぼかす**（`scripts` 外のメモ: マスクは SciPy の `binary_closing`/`binary_fill_holes`）。bbox で切って webp に。縦横比は切り出し後の値を `skins.ts` に書く。
8. チェック: 縦・iPad・横・高い所・遠くからの眺めを、毎回ホームの絵と横に並べた表で（`design/style-ac/tripjup/home-vs-3d*.jpg`）。
落とし穴: 絵のにじみを alpha に使うと灰色の四角が出る／曲げる平面は頂点が足りないと地面に沈む／3D の木を近くで見ると平らな多角形が目立つので樹皮の絵と筆あとで隠す。

## 9. 道しるべ（ナビゲーションの目印）の作り方（木星で実施、R19 続き）
目的: マイツリーの周りをどこへ飛んでも「今どこか」が一目で分かる。各惑星に**4方向それぞれの目印セット**を持たせる。
1. **地形はデータで固定**（`lib/trip3d/world/terrain.ts`、1か所に式、JSとGLSLが同じ数字）: 地面の1枚の球メッシュを頂点シェーダで持ち上げ/掘り、フラグメントで塗る。テクスチャ・追加メッシュなし（描画の呼び出しはほぼ増えない）。
   - 川: マイツリーから角度 `riverAng`（π/2＝1/4周）の**輪**。蛇行・幅の変化つき。渡ると距離の見当がつく。
   - 湖: 反対側（対蹠点）に1つ、真ん中に島（秘密の森）。
   - 山脈: 一方位の扇形（スタート地点の背後）。谷・峡谷: 反対の扇形（マイツリーの向こう）、橋、段のある台地。
   - 水: 澄んだ青緑、流れる筆のさざ波、岸の泡の筆（グローなし）。山: 紫の岩に暖かい面、高い所に雪。峡谷: 帯のある赤茶の岩。
2. **置き物は地形に従う**: 木は水・峡谷・岩山・岸（水辺の草地）に置かない。地面の物は地面の高さに立つ。友達の木・生き物も。プレイヤーは山の上で自動で持ち上がる（`terrainAt` の高さ＋5）。
3. **遠くの大きな影**: 山脈・台地は描き込みカードを視界の約2.7倍まで、霧なしで（`homeSet` の `far: true`、カードの `noFog`）。惑星は小さく、地平線の向こうは隠れるので、遠くから見える物は**高く**する（山の高さ115、カード120前後）。
4. **空の4方向**（`art.skyCards`、世界に固定）: 木星（前方やや右）、巨大な月（後ろ）、雲の城（右）、極彩色の帯（左）。雲の上でも消さない（空の世界の目印）。
5. **カメラは高さに応じて下向きに**（高さ12〜75でだんだん、雲の層の手前で戻す）: 低空でも森の床の川や湖が見える。
6. 見る高さ3つ（低空・中空・雲の上）×4方向を、縦・iPad で。`design/style-ac/tripjup/nav-directions.jpg`、`nav-terrain-ipad.jpg`。
7. 惑星ごとの4方向セット案（見た目の目印。仕組みは同じ）:
   - 水星: 灯台クラゲの塔 / 大きな満月の海 / 霧の島の群れ / 氷の滝の壁。
   - 金星: 空中庭園の塔 / 桃色の雲の丘 / 花びらの川 / 夕焼けの大きな太陽。
   - 火星: 赤い岩のアーチ / 火山 / 砂の川（乾いた谷）/ 二つの月。
   - 土星: 巨大なマイレコード / 輪のアーチ / 氷の山脈 / 紫の渦の雲。
   - 天王星: 気球の街 / 運河 / 傾いた鐘楼 / 青緑の淡い月。
   - 海王星: 貝の城 / 深い海溝 / 珊瑚の森 / 光の筋の水面（絵で）。
   - 冥王星: 氷の塔 / ハート形の平原 / 遠い太陽 / 雪の山。
8. 落とし穴: 透過カードの alpha（生成物付属のもの）は使えない→質感マスクで切り直す（§8）。遠景カードの霧は切る。ヘッドレスの撮影は木の中に入りやすい（目印が見える位置へ）。画面の見え方は高さと向きの両方で変わるので4方向を回して確認する（`r <ms>` で右旋回）。


## 10. カテゴリーの木のパターン（シンプル木星、他の惑星の雛形）
- 中心（マイ○○）の周りに**自分のリング**（最大8、はじめから立つ）、外へ出たら**見つける**ものが2〜3個ずつ「下から」生える（約1秒、筆の効果）。置き去りにすると散る。上限約6。
- 部品: `categoryTrees.ts`（カテゴリー一覧・押した一覧の保存・スロットの向き）／`engineSphere.ts` の `stepCategoryTrees`（生える・散る・蝶の補充・クラスター）、`pushTreeCategory` / `unpushTreeCategory`／`CategoryTrees.tsx`（描画）。
- 描画のコツ: 木は放射対称（旋盤の幹3系統＋冠の筆あと＋芯＋飾り）。木が何本でも描画は「幹3＋芯＋冠＋飾り＋インク＋札」。冠は1つの筆のジオメトリを木ごとに instancing し、木ごとの3色（`aC0`/`instanceColor`/`aC2`）と成長 `aGrow`（筆ごとの遅れで1本ずつ出る・消える）。インクの筆は幹に沿って上る平らな板。
- 「回って見える」を避ける: カードの木・向きを追うカードを使わない（立体か放射対称にする）。置き物のカード（扉）は向きを固定する。
- タップは分ける: 木＝パネル（見本・推す）、蝶＝集める。蝶は木に属する（`host`）。
- 他の惑星へ: 天王星なら「店」（ショップ）、海王星なら「貝」、土星なら「レコード」など、同じ形で「中心＋リング＋見つける物」。決めるのはあとで。

## 11. 「中に入る」ギャラリーのパターン（木の中。他の惑星の雛形）
- 入口（扉・幹・屋根など）をタップ → **インクのワイプ**で暗転 → 入る時だけ読み込む別の小さな3D画面 → 出口で逆に。外の3Dは一時停止（`paused`）。
- 中は**作品そのものに羽**（外ではミニが蝶）。螺旋・輪・群れに浮かべ、カメラはゆっくり漂う、描いた背景を視差でずらす、筆の光の筋と葉。1画面12枚まで、ページ送り、サムネイルはページごと。タップで手前に飛んで拡大（題名・日付）、戻す。ドラッグで回転。
- 部品: `InkWipe.tsx`（筆の帯）、`TripGallery.tsx`（Canvas＋UI）、`works.ts`（88時間の分け方・モックの会員）。入口は `pickHome`（幹の当たり判定）を使う。
- 惑星ごとの中身: 天王星＝お店の店内（商品に羽ではなく並べて見せる）、海王星＝貝の中（泡に包まれた作品）、土星＝レコード部屋（レコードのジャケット）。羽は「中の物が生きている」表現なので、物ごとに替えてよい。
- 費用: 背景絵1〜2枚（約10円）。描画は約48メッシュ＋小さな群（実測は報告）。

## 12. 操作（他の惑星でも同じ）
`steerCommand`（角度 → 回る速さ・前進・上昇）を使う。モーションに `ctl: 'c'` を足せば、指の位置（自分の図からのずれ）で動く。飛ぶ・泳ぐ惑星は同じ。歩く（天王星）は前進を「歩き」に替えるだけ。比べ方: `controls.test.ts` のスクリプトの指（90°、Uターン、スラローム、遠い蝶）を新しい動きでも回して数字を並べる。

## 13. Comfort turning and rigid objects (R107)
- A heading turn the player sees should stay under ~1 rad/s with angular acceleration under ~2 rad/s2; ahead = soft curve, pivot only beside/behind. See controls.ts `steerCommand('c'|'slow')` and the comfort test.
- On a sphere the local frame turns with the player: every object with its own Y angle needs `localYaw(frame, dir, R)` added, or it seems to rotate. Never leave camera-facing or screen-space noise on objects.
- Painterly direction (user, R107): do not chase model fidelity; layer brush strokes (big/medium/small), a canvas overlay, painted far panels. Next steps: generated painted tree layers, multi-scale strokes, swirl sky.

## 14. Painterly recipe (R107 direction: do not chase model fidelity; make the picture hand-painted)
Switch: `?look=base|b|c|d|all` (default all); sheet design/style-ac/tripjup/look-sheet.jpg.
1. Backdrop = painted panels (home art) wrapped round the planet, overlapping and alternately mirrored; a swirling brush sky dome behind them (look d: ambient.ts `makeSwirlSky`), stars as dabs.
2. Foliage = instanced brush strokes on a crown ellipsoid, several scales layered (big structure 0.066-0.1, medium 0.05, small 0.03, tiny 0.017; counts 300 / 600 / 1000+), world-fixed seeds, per-stroke palette/brightness variation, one shared per-part attribute set so every layer follows the same growth. LOD: finer layers only for the nearest parts (instances sorted near first). Strokes lie on the crown surface (half toward the eye), never pure billboards.
3. Light = a planet-fixed sun turned into the local frame each frame (`PAINT.sun`); crowns get a warm lit side and a cool shaded side; no per-frame randomness.
4. Screen pass = Kuwahara + a fixed canvas weave (look c).
5. Effects as brush (look d): petals/pollen dabs, birds as two ink strokes, mist as long horizontal strokes, blob shadows; nothing glows.
6. Remove baked polygon leaves where strokes replace them (`PAINT.leafCut`); in-world tags are painted parchment (drawTag).
Critic loop: planet-mini.yml with a trip107 jobs.json (critics only), frames as webp in out/; scores per round in design/style-ac/planetmini/trip107/out/c-r*.md.

## 15. 3D brush strokes vs 2D (R107 answer) and the A layer
- Answer: our crown strokes are already 3D-positioned instanced quads; the richer look comes from (1) strokes that follow the form, (2) relief lighting, (3) many finer layers, (4) painted illustrations for the far field, not from heavier geometry.
- `?paint=flat|flow|impasto|flow+impasto` (default flow+impasto): flow = stroke rotation follows the crown (slanting with height, small per-stroke jitter) instead of random; impasto = the stroke atlas luminance used as a height field, the planet-fixed sun lights the ridges (matte, no specular). Frames: design/style-ac/tripjup/paint-sheet.jpg. Cost: no extra draw calls; scene graph at a far view is about 125 calls / 45k tris (look=base, paint=flat) vs 133 / 47.6k (all), near trees add up to 3 layers x ~1900 strokes per crown part. Hero 3D ribbon strokes (My Tree bark) were NOT built.
- A layer = painted tree illustrations (design/style-ac-tripjup8-queue.json, 4 trees, about 36 yen) cut out by colour distance from the flat cream ground, placed as two crossed planes, planet-fixed (PaintedGrove.tsx, 28 slots round My Tree 58-178 units out), shrinking away inside ~40 units so live category trees take over. `?look=a` alone shows it.
- Recipe for another planet: image-first (generate trees on flat ground in the planet's palette with the Van Gogh stroke wording), cut, crossed planes, then the stroke layers on the live trees in the same palette.

## 16. Player screen position (R108 feedback: "still too high")
One-handed thumb play keeps the figure in the lower third: `?pos=70|75|80|85` sets where the figure sits, % down the screen in portrait (landscape uses pos-10); default 78 (landscape 68). Done with a projection shift (`camera.projectionMatrix.elements[9]`, the unshifted figure sits at about 59% portrait / 57% landscape; shift = 2 x (wanted - unshifted)), so the camera follow, altitude changes and picking stay unchanged and the figure's screen position is stable; `view.anchor()` projects through the same matrix, so finger steering stays relative to the figure. Measured anchor y: 0.706 / 0.756 / 0.802 / (85) at pos 70/75/80/85 on a 390x844 phone, 0.796 iPad portrait at 78, 0.718 phone landscape. By frames: 85 puts the feet at the ground edge and the figure into the thumb; 70 still reads high; 75-80 keeps the figure clear of the UI with the look-ahead area above (trees and butterflies ahead stay in the upper two thirds, away from the thumb). Frames: design/style-ac/tripjup/pos-presets.jpg, pos-devices.jpg. Other planets reuse the same shift.

## 17. Tree looks lab (R108 feedback): `?trees=stroke|card|petal|dab|hybrid`
- stroke = the released 3D brush-stroke crowns (default for now); card = painted illustration trees (My Tree + category trees as two crossed world-fixed planes, hue-shifted per category from 8 generated pictures, ground-up reveal, slow wind sway; no glow dots, no vines); petal / dab / hybrid = the three watercolour variants after the user's samples (watercolour atlas `makeWatercolorAtlas`, thin dark branches, My Tree built as a giant tree of the same look with colour zones round it).
- Critic (Gemini, trip107/out/c-t1.md), out of 10 on beauty / premium / sky match / structure / close-up: card 9.5 / 9.5 / 9.0 / 9.0 / 9.0 (total 46), stroke 29, petal 26.5, dab 25, hybrid 19.5. Verdict: commit to the painted illustration trees; the watercolour sprite variants lose foliage volume (confetti far, grey suds near).
- Painted-art recipe that worked: image-first (gpt-image, "whole tree on flat cream, Van Gogh strokes, no glow/vines/lanterns/door"), cut by colour distance, crossed planes, hue rotation per instance in the shader, min distance by the trunk collision radius (tree r = 0.5 h). Frames: design/style-ac/tripjup/trees-lab-far|mid|near.jpg, tree-art.jpg, tree-art2.jpg.
- Stars fix: the sky's stars were cells in (azimuth, elevation), which stretch toward the zenith; they are now 3D cells on the view direction (uniform on the sphere).

## 18. Splat (watercolour dot) trees: `?trees=splat` (also in `?trees=mix`)
Own art generated from a written description of the user's sample (queue design/style-ac-tripjup10-queue.json, 3 variants, about 30 yen; the sample itself is never shipped), cut from white by unpremultiplying (soft alpha), run through the card pipeline (crossed world-fixed planes, wind sway, ground-up reveal); My Tree uses splat-a unrotated, category trees take a small hue turn. An edge-on plane dissolves by dither (its crossed twin carries the tree) so close views do not smear into streaks. Critic vs a written 8-point checklist: fidelity 7 -> 6.5, fits-scene 5.5 -> 6 (trunk/branches/colour zones good; canopy centre too dense, splatter too even, foliage meets the door and steps abruptly). Frames: design/style-ac/tripjup/splat-far-mid-near.jpg, splat-art.jpg.

## 19. World looks lab (`?world=w1|w4`) and 3D trees (`?trees=g3d`)
- Post-pass looks (paint.ts `makeKuwahara`, uWorld): a face mask keeps the figure smooth; edges from a depth texture (silhouettes) plus a luminance edge; W1 = matte 3-tone, warm brown outline with width variation, cream grain; W4 = impasto relief from the luminance gradient, warm daylight, sepia calligraphy-like ink edge with broken dry-brush ends; outlines thin out with distance. Skipped on the lowest detail tier. Cost: depth texture + about 13 extra taps on top of the 24 Kuwahara taps; not measurable on the software renderer, to be checked on a phone.
- `?trees=g3d`: the Bati worker's 3D trees (tree-mytree-g3d, tree-felt-3d, tree-nihonga-3d, 5k tris each) swap in near (My Tree within ~90 units, category trees within ~40), the painted card is the far LOD; dither cross-fade only in a thin band; hue turn per category. Scene graph: 120 calls / 22k tris with cards, 121 calls / 27k tris with My Tree as a mesh.
- Critic (Gemini) on the three looks: premium 5 / 5 / 6, charm 6 / 6 / 5, unity 6 / 5 / 4, distinct 4 / 5 / 6, phone 6 / 6 / 4 (current / W1 / W4). It recommends W1; W4 is noisier and darker. W1 defects named: blown-out yellow canopy (the 3D tree texture), banding, jittery distant outlines (outline fade added), character looks composited.

## 20. Live 3D avatar (`?avatar=3d`, lab)
The player is the real 3D mini of the planet-mini lab (member lying on the Jupiter Bati: rigged body, smooth face, wings flapping, own ink shell), rendered live by `createPlanetMini` (new `transparent` state: alpha canvas, no sky, no ground) into a 512x384 offscreen canvas that is the texture of the player's quad (components/trip3d/mini3dAvatar.ts, an AvatarProvider wrapper; the sprite stays as placeholder until the model is built and for every other flier). Flap speed is tied to flight speed through the mini's clock (slow glide when idle). Cost: one extra WebGL context, 15 calls / 43k tris in the mini's own renderer (trip scene 121 calls / 27k tris with g3d trees), a 512x384 texture upload per frame. Rough: seen from a fixed behind view (it does not bank with the trip), the trip's flap/bob are not applied to it, other fliers are still 2D sprites (a 3D population needs a pooled renderer or instanced rigs), fps on a real phone not measured. g3d My Tree: the door card is hidden when the mesh is used and the mesh faces the start bearing.

## 21. Perf audit and the garden / islands worlds (lab)
**Audit (scene graph, phone viewport, default look):** 120 calls / 22k tris: 89 plain meshes (19k tris: the 72x72 -> now 40x40 plaza plane was 8k of them, the creature planes, the panels, the player's 18x8 warped quad), 28 instanced draws (736 tris), 2 shader meshes. Per-frame cost drivers beyond that: the Kuwahara post pass (24 taps, one full-screen pass, resolution scaled by the adaptive dpr), ~13 more taps with a depth target for `?world=w1|w4`, the 512x384 texture upload + second WebGL context + 43k tris for `?avatar=3d`, 5k-tri meshes for `?trees=g3d`, 56 petals / 16 mist / 9 birds. **Phone budget:** <= 80 calls, <= 15k tris, one WebGL context, one full-screen pass (at reduced res), no per-frame texture uploads. **Done in default:** plaza plane 64x64 -> 40x40 (-5k tris), petals 56 -> 32, mist 16 -> 10, birds 9 -> 6, the 3D avatar renders at half rate with a half-rate texture upload and 1x pixel ratio. **Cut or merge next:** the 24 creature meshes into one instanced sprite set, the tags into one atlas, the 5 backdrop panels into one wrap mesh, drop the swirl dome and petals on the lowest tier.
**Fixed low flight (garden / islands, also `cruiseY` for the simple world):** yRange 3..3 and steer 0 (no up/down control at all), butterflies and friends hover at y 2.3..3.7, a gentle bob stays; the simple world's band is 2.5..12 with a settle toward 5 from above and below.
**`?world=garden` (A):** a roomy ground-level meadow (plate radius 48), grass floor with dense flower / mushroom cards, hedge bank (instanced), a grass lip over an earthen layered cliff that drops into a sea of clouds, one arched stone gate with stepping stones, ~16 friends' minis about, 4 category trees, My Tree in the middle, pushed ring r 22, corner parchment minimap. Camera `?cam=35|42|50` (degrees; low|mid|high; default 42), figure at 64% down.
**`?world=islands` (B):** home plate radius 36 with the cream ceramic-tray rim (leaf / heart motifs) in the sky, 4 category islands (r 17, two category trees each) 70 units out over 6 stepping stones each; movement is limited to the plates and 3.5-wide corridors (`gardenOutside`, tested), the same camera and minimap.
Frames: design/style-ac/tripjup/garden-meadow.jpg, garden-islands.jpg.

## 22. The Jupiter meadow (`?world=meadow`, lab): a fresh small toon scene (cosy life-sim look)
Client 2026-12-17: the garden/islands prototypes were not sellable; get as close as possible to a simple cute life-sim look first, add our own painting touch later. Built FRESH (not the sphere engine): `lib/meadow/world.ts` (pure layout + state, tested), `components/meadow/{look.ts,MeadowCanvas.tsx,MeadowLab.tsx}`, look spec `design/spec/meadow-look.md`, target `design/style-ac/planetmini/meadow/t1/out/tc.webp` (GPT Image, critic-picked).
- **Scene**: plain three.js, one WebGL context, no post pass, no new library. MeshToonMaterial with a soft 3-step ramp, warm sun + lavender/green hemisphere fill, `bend()` = vertex globe bend `y -= k*|xz-focus|^2` on every world material (k 0.011) so the meadow rolls away like a small planet; the sky gradient, horizon cloud band and Jupiter are placed from the analytic horizon of that bend.
- **World**: a long scalloped garden plate (ellipse 14 x 20 + lobes) with My Tree near the north rim and the front yard toward the camera; banded rounded clay cliff with a grass lip, 3D plush cloud clusters hugging the cliff foot, cloud sea, one path to one gate with stepping clouds (`そとへ出る`).
- **Pieces**: My Tree = our GLB `tree-mytree-g3d` (leaf pixels re-tinted fresh green in the shader, bark kept); category / ring / plain trees = procedural plump lump crowns (plush normals toward the crown centre, leafy object-space dapple, per-tree colour) on a flared trunk; the felt/nihonga GLBs break up when simplified to a phone budget (kept behind `?cattrees=glb`). Bushes = 3 plush lumps; tufts / flowers = painted cards; blob shadows = one instanced draw.
- **Characters**: the player is the planet-mini rig (member lying on the winged Jupiter Bati) built INTO this scene (`createPlanetMini(..., { embed: true })`: no renderer, no loop; `root()` + `tick(dt)`), ink hulls hidden. Friends = the same rig per member baked once to 256px impostors in the same context (no per-frame upload).
- **Mechanics**: camera never turns; hold = move toward the finger in screen space; tap a friend = fly there + preview card; tap the same friend again (or double tap / しまう) = keep in Bluena; tap a category tree = panel (推す / 推すをやめる, the ring re-grows); tap My Tree = ink wipe into `TripGallery` (88-hour rule works from `works.ts`); `?visit=friend1` shows their ring if public and 推す goes to my list.
- **Lab flags**: `?world=meadow` plus `?pushed=` `?visit=` `?member=` `?pitch=` `?dist=` `?fov=` `?bend=` `?debug=1` `?prochome` `?cattrees=glb`.
- **Critic loop** (planet-mini.yml, `meadow/loopN/jobs.json`, Gemini vs the target, 9 criteria /10): 3.9, 4.8, 4.3, 4.3, 4.5, 4.9, 4.8, 5.1, 4.9, 4.8, 5.6, 5.3. Frames: `design/style-ac/tripjup/meadow-final.jpg`.
- **Light / iPad pass (client chose B: keep the look, make it light)**: one trunk + two crown draws (near full / far 5-lump LOD within 13 units), bushes and cloud clusters culled by distance, friends = ONE instanced draw from a 4x2 baked atlas (max 24), hero's Bati and skinned body simplified once after load (skin weights copied to the kept vertices; face, wings untouched), ink hulls off; occluders between camera and player dissolve by a 4x4 ordered dither (`fadeable`, per-instance `aFade` / uniform `uFade`); adaptive pixel ratio (2 > 1.5 > 1.25 > 1 > 0.85 after ~2 s under 45 fps, back up after ~6 s over 57) then tiers (1: no near crowns' detail, 2 = 30 fps-safe: no tufts, half the flowers, no horizon band, hero animated at half rate); `?q=hi|lo` fixes it, `?tier=0..2`, `?nosimplify`; the gallery unmounts the meadow (forceContextLoss) so only one WebGL context lives at a time, the meadow's state survives. `?debug=1` prints fps (avg, min), draw calls, triangles, pixel ratio and tier.
- **Cost after the pass** (390x844, `?q=hi`): ~42 draw calls, ~42k triangles (world ~27k: My Tree GLB 5k, crowns ~8k, trunks 3k, bushes ~3k, clouds ~3k, cliff 2.6k, ground 2k; hero ~15k). Before: 52-58 calls / 66k. 15k is not reachable without replacing My Tree's GLB and the hero's head/body (likeness).

## 23. Meadow cost list and A/B toggles (lab, 2026-12-18; client: polish by subtraction, measure every addition)
Measured in headless software rendering (SwiftShader, 390x844, `q=hi`, dpr 1 unless said): `ms` = one frame rendered and waited for, so it counts relative cost only (the iPad ran the same baseline at 60 fps, 51 calls, 43k tris, dpr 2).
- **Baseline** 29 calls (was 42: the 30-card horizon band is now one instanced draw), 43.7k tris, 43-46 ms.
- **What each part costs** (`?off=<name>`, saving vs baseline): hero 10 calls / 15k tris / ~10 ms · My Tree GLB 1 / 5k / ~10 ms (big textured crown, overdraw) · ground+path 2 / 2.2k / ~15 ms (covers most pixels: fill-bound) · crowns 2 / 8k / ~5 ms · sky+band+cloud sea 18 calls (now 1 band draw) / 0.7k / ~9 ms · clouds 1 / 2.9k / ~7 ms · bushes 1 / 3.6k / ~3 ms · trunks 1 / 3k / ~3 ms · cliff 1 / 2.6k / ~2 ms · flowers+tufts 2 / 0.5k / ~6 ms (alpha cards) · gate 1 / ~0 / ~6 ms (noise) · friends' sheet 1 / ~0 / ~4 ms · blobs 1 / 0.2k / ~4 ms · HUD+minimap (DOM) ~0. Rule: pixels (dpr, full-screen surfaces, transparent cards) cost more than triangles here.
- **Pixel ratio** (`?dpr=`): 1 → 43 ms, 1.25 → 56, 1.5 → 74, 2 → 118 (≈ the pixel count). The HUD is DOM and stays sharp at any dpr.
- **Toggles** (default off): `?brush=1` brush dabs (1 instanced draw, 128 tris, tap ripple / dash trail / keep splash) + CSS paper grain: +0 calls, ~+1-3 ms · `?paint=tex` brushy grass texture, clumpy crown dapple, brushed cliff bands (fragment math only): +0 calls, ~+3 ms · `?outline=1` soft brown inverted hulls with varied width (trees, bushes, My Tree, hero ink): +8 calls, +27k tris, ~+6 ms at dpr 1 / +18 ms at dpr 2 · `?post=kuwahara` the old screen filter: +1 call, +28 % at dpr 1 (55 ms), +57 % at dpr 2 (185 ms) — the most expensive thing measured · `?friends3d=N` (pool of N rigs on the nearest friends, simplified; `&f3d=ultra` body 2.4k / Bati 3.2k, face never simplified): ~3.3 calls and ~3-9k tris per visible rig (3 → +10 calls / +9k, 8 → +35 / +28k, 12 → +54 / +46k), ~+1 ms each in software · `?speed=1.5|2` player speed (sub-stepped movement, camera follow and dash time scale with it, tested: same follow lag, no tunnelling).
- **`?look=brush`** = brush + paint + outline (+ debug overlay, friends3d rigs in ultra): dpr 1 → 37 calls / 70k / 47 ms; with `friends3d=8`: dpr 1 → 85 calls / 109k / 56 ms, dpr 1.25 → 75 ms, dpr 1.5 → 87 ms. Frames: design/style-ac/tripjup/meadow-brush-ab.jpg.
- **Ultra-light friend (estimate)**: a shared purpose-made low-poly body (~1k) + Bati (~1k) instanced for all, wings as 2 cards, only the head per member (2.5-4k, face kept) = ~4-6k tris and ~3 draws per near friend; LOD near 3-4 full / mid head + card body / far baked card: 20 friends ≈ 4 × 5k + 6 × 3k + 10 × 2 ≈ 38k tris, ~20 calls. Simplifying the existing Tripo meshes below ~2.4k (body) / 3.2k (Bati) tears them (holes), so the ultra-light rig needs a hand-made low-poly body/Bati.

## 24. Friends v2 (leaf-arms) in the meadow, flap / trail / ink tweaks (2026-12-18)
- **Friends = v2** (design/style-ac/planetmini/rounds/r63-friend-leaf-arms.jpg; `components/meadow/friendsV2.ts`, procedural, no Tripo): the member's own head GLB (unchanged, face kept) on a small round dotted body (12x9 sphere, ~200 tris, per-friend colour + dots in the shader), cream fur collar + acorn charm (~300 tris, vertex coloured), two long low-set leaf-arm cards (2 x 16 tris, painted leaf texture tinted per friend: coral, butter, lilac, peach, cream, sky). The leaf flap is in the vertex shader (per-instance rate / phase), so all arms are ONE draw. Draws for any number of friends: body 1 + collar/acorn 1 + arms 1 + head cards 1 + one per full head. The N nearest (`?friends3d=N`, default 12, cap 20) are 3D; the nearest `?fullheads=` (default 3) wear the real 3D head (4k tris each), the others a baked head card; farther friends are a baked v2 card (4x4 atlas: figures in rows 0-1, heads in rows 2-3; baked once with the globe bend off). Friends turn toward the player when near (< 9) or picked. `?look=base` keeps the R111 rider cards.
- **Cost** (software render, q=hi): 41 calls, ~94k tris (base default 35 / 75k): the 3 full heads are 12k of it.
- **Brush trail / tap ripple / keep splash** now at the fliers' height (trail just behind the Bati along its motion, camera-facing dabs), **hero flap** follows the Bati's speed (glide 0.9x idle → 2.8x flutter at speed / dash, eased), **3D friend flap** livelier. **`?ink=shodo`**: calligraphy ink (width swells and tapers, dry-brush breaks where thin); same draws/tris, ~+10 % frame time in software, opt-in.
- **`?tex=a..e`** (prepared): painted tiles as colour-preserving detail (ground by uv, crowns / bushes / trunks / cliff triplanar), tiles generated by design/style-ac/planetmini/meadow/tex1/jobs.json.

## 25. Painted texture sets `?tex=a..e` (2026-12-18)
GPT Image tiles (design/style-ac/planetmini/meadow/tex1, 20 x ¥8.3 ≈ ¥166): a gouache dabs, b oil strokes, c ink wash + shodo accents, d palette knife, e watercolour; each set = ground, leaf, bark, cliff. Made seamless offline (scripts/meadow/seamless.py: half-offset cross-blend), 512 px webp, 125-185 KB per set (public/lab/trip-jupiter/meadow-tex). Used as colour-preserving detail (tile / its own mean colour), ground by uv (12 units a tile), crowns / bushes / trunks / cliff by a 3-axis object-space lookup; mipmapped, anisotropy 4, loaded once, no screen overlay, same draws and triangles. Cost in software rendering: +7-11 ms (45 → 52-56 ms, the triplanar lookups on the crowns are most of it); not yet measured on the iPad. Sheet: design/style-ac/tripjup/meadow-tex-sheet.jpg.

## 26. Butterfly friends (default) and the oshi uchiwa on the 8 pushed trees (2026-12-18)
- **Friends**: the v2 leaf arms read as hands (client: creepy) → default friend = the member's own head on an extra-small sphere body (r 0.1) with two BIG butterfly wing cards (3x3 grid each, cupped back so they never go edge-on, 36 tris for both), painted wing mask (shape, spots/band, veins) coloured per friend in the shader (base = instance colour, spots = a second per-friend colour), flap = rotation about the body's vertical axis in the vertex shader, rate from the friend's speed / being picked. Same draws as v2 (body, collar+acorn, wings, head cards + full heads). `?friend=leaf` keeps v2.
- **Uchiwa** (`components/meadow/uchiwa.ts`, designs rounds/r64-oshi-tree-uchiwa-u1-u3 / u4-u6): same base tree, six add-ons assigned round the 8 trees (u1..u6, then u1, u2): bark tubes (+ green clover / leaves) in one vertex-coloured material, one instanced draw per variant; fans = ONE instanced draw of cards from a canvas atlas (shape + coloured rim + cream face + the category word + handle), turning (yaw, smoothed) toward the camera so the word always reads. Cost: +7 draws, +1.9k tris, ~0 ms in software rendering. `?uchiwa=off` removes them. Frames: design/style-ac/tripjup/meadow-butterfly-uchiwa.jpg.
- **Head size** (client hypothesis: a hero-sized head on a tiny body reads creepy): `?headscale=` scales only the friend's head (full 3D head, head card, pillow) against body / wings; default 0.6 for the butterfly (1.0 for `?friend=leaf`). Free (a scale). `?head=face`: every near friend wears a "pillow" head = the member's baked front head card bulged into a dome plus a hair-coloured back dome (256 tris, one instanced draw for all, lit by the toon ramp, no mesh simplification so no tearing) instead of the full head (~4k tris, 1 draw each). Crowd of 12: 49 calls / 77.7k tris (full heads for the nearest 3) vs 46 / 68.8k. From the top-down camera the pillow face is a little flatter than the real head; frames: design/style-ac/tripjup/meadow-friend-headscale.jpg.

## 27. R114 feedback: the oshi plaza, ink-wash grass, friend kits (2026-12-18)
- Ground grass uses the painted set `c` (ink wash) by default; crowns / bark / cliff stay plain (`?tex=a..e` still paints all parts for tests). The shodo outline stays opt-in (`?ink=shodo`).
- **Layout** (lib/meadow/world.ts): island RX 38 / RZ 46 / CZ 30 (~5 s across at 2x). My Tree at the back (north) with its own cluster (6, within ~10). The 8 oshi trees stand on the plaza IN FRONT (`PLAZA`): one at the centre (0, 38), seven on a ring round it (r 28, x stretched 1.1) that stays open toward My Tree; >= 22.8 units apart. Each has 3 butterflies (`CLUSTER`) at 2.9-4.3 from its trunk on small orbits, tinted with the tree's accent (`TREE_ACCENTS`, also the uchiwa rim). The minimap shows the clusters as dots in the tree colours. Tests cover spacing, "in front of My Tree", cluster ownership and the crossing time.
- **Friend kits** (lib/trip3d/friendKits.ts, shared by all planets; the host injects its toon ramp + material decorator): `?friend=cloud|butterfly|crane|mix` (default mix, a hash of the friend's id). Cloud = 4 low tinted puffs + 2 stubby wings flapping 2.6x faster (272 tris); butterfly = plain tiny ball + collar (no face/dots) + 2 big spotted wings (276); crane = origami facets, neck kept low under the chin, wings in a raised V flapping up/down (26). Heads at 0.6 (`?headscale`), full 3D head for the nearest 3, head cards for the rest, `?head=face` pillow heads. Every friend is a 3D kit now (no far cards): 2 draws per kit. `?friend=leaf` keeps v2.
- Measured (software rendering, q=hi, 30 friends): mix 49 calls / 74.0k tris / 42.6 ms; leaf 47 / 75.0k / 44 ms; head=face 46 / 69.6k / 40.5 ms. Frames: design/style-ac/tripjup/meadow-plaza-kits.jpg.
- **Uchiwa sprites** (R115 feedback "arms / fans look cheap"): default = painted cut-outs (public/lab/meadow/uchiwa/u1..u6 + uchiwa.json, made in planetmini/b69) via components/meadow/uchiwaSprites.ts: one 2048x1024 canvas atlas (each tree's sprite + its category word fitted into the fan face, rotated with it), ONE instanced draw of 8 camera-facing cards. The arm root sits on the trunk's camera side at 0.34 x tree height, then the card is slid 3.6 units along the line to the camera and shrunk to match (same place on screen, but in front of the crown so leaves never cut it). Gentle bob / sway. Repeats (trees 7, 8 = u1, u2) and the green u5 get their rim hue turned (only pixels near the rim hue, so the brown arm stays); each tree's accent (its butterflies' tint, minimap) is measured from its fan rim. Cost vs off: +1 draw, +16 tris. `?uchiwa=proc` keeps the procedural ones (+7 draws), `?uchiwa=off`.
- **Crane pass**: the crane is now side-on to the viewer (long axis across, the friend still faces the player): neck + bent beak rising left, tail rising right, both clear of the face, wings in a tall creased V behind the head, so its silhouette reads as an origami crane from the high camera. 26 tris.
- R115 feedback: friend head scale default 0.5 (`?headscale` still overrides). Uchiwa words readable: sprite cards draw in front of the crown (slid toward the camera), trees east of the centre hold the fan mirrored (toward the plaza, not off the screen edge; the word is not mirrored), the word fits wider in round fans. No growth with distance (the globe bend hides far trees anyway). Weight: sprites +1 draw / +16 tris vs procedural +7 draws / +1.9k tris, so no simpler arms are needed. Frame: design/style-ac/tripjup/meadow-uchiwa-words.jpg (each tree from 12 units south).
- **Sit kit (default friend, client 2026-12-18 after R115)**: `?friend=sit` (default; cloud / butterfly / crane / mix / leaf stay selectable, mix = the three others). The member's head at 0.5 on a tiny seated body (about half the head, the member's clothing colour from `SIT_CLOTHES`, legs forward and hand nubs) sitting on a tiny plump Bati (a little bigger than the body, smaller than the head, tinted a pastel of its tree's accent, two calm dot eyes) with the HERO's own painted Bati wings (jupiter-wing2.webp, mirrored, the hero's resting angles and stroke) sized to the little Bati. One mesh with an aPart attribute for the colours: body+Bati 372 tris + wings 4, 2 draws for all friends. Crowd of 12: 39 calls / 77.9k tris (the nearest 3 wear full heads). Frame: design/style-ac/tripjup/meadow-friend-sit.jpg.
- Postures of the rider kit for comparison: `?friend=sit` (default), `?friend=stand` (upright on the Bati's top, feet under it), `?friend=lie` (on its tummy along the Bati like the hero, head forward at the front, feet up behind). Same sizes, wings and head 0.5; each 372 + 4 tris, 2 draws; crowd of 12: 39 calls / 77.9k tris for all three. From the front, `lie` hides the body behind the head, so `sit` stays the default. Sheet: design/style-ac/tripjup/meadow-friend-postures.jpg (close-up + crowd each).
- **Sit friend polish** (client: sit chosen): hands / feet in the member's SKIN (median texel of the cheeks from the head's own texture); NO NECK (the head is set 0.03 lower so its neck stub sinks into the robe's round shoulders; the body is a soft bell, wider at the hem); the body wears the ROBE every member wears (body-robe.glb: red #c23a2c, cream embroidered trim with a zigzag stitch at the collar / front opening / hem, a dark sash) as a 256x128 painted canvas on the body's uv; Bati opal pastel (its tree's accent lerped 50% to white + a little self-light so its shade stays pastel), two small calm eyes high on its front (low dots read as nostrils). 382 tris + 4 (wings), 2 draws. Self-check loops (own review, no image spend): 1) robe/skin/neck OK, Bati eyes read as nostrils, Bati greyish in shade -> 2) eyes moved up and smaller, Bati self-lit -> 3) at a tree the Bati tints match its fan; tris trimmed to <= 400. Frame: design/style-ac/tripjup/meadow-friend-sit-polish.jpg.

## 28. R116 feedback (2026-12-18)
- **Layout**: a round plaza (RX = RZ 38, centre at the origin) with My Tree at its exact centre; the 8 oshi trees on an even ring (r 25, 45 deg apart, offset 22.5 deg so the south is a gap), 12+ units clear of the rim, each with its cluster; the gate + path go south through that gap; START (0, 28): between the ring and the south rim, looking at My Tree with the far ring and its fans behind. Tests: centre, equal radius / angles, rim margin, path clearance, start, gate side.
- **Uchiwa arms**: the sprite's arm end sits beside the crown (OUT 0.7, y 2.45) and a procedural tapered bark tube (instanced, the curve built in the vertex shader from per-instance points, unlit like the art, a thin dark hull for the outline) grows from the trunk just above the root flare (y 1.1) out and up into it, radius = the sprite arm's own measured thickness (a little fuller at the trunk), its colour sampled from the arm; the joint sits just behind the card. Each tree has a mirrored cell too, and the fan always points toward the screen's middle (dead band, rarely flips). Cost: tube + hull 2 draws, ~2.3k tris; all uchiwa 3 draws.
- **Robe as data**: `RobeSpec {base, trim, pattern}` (`ROBE_RED` default) via `KitOptions.robeOf(who)`; one atlas row per distinct spec, per-instance row.
- **Head LOD**: far cards come from a yaw atlas (each member's real head rendered at 8 yaws from ~28 deg above, ortho, the card's exact square), picked by the friend's facing vs the camera, so far friends face their own way (no staring crowd); a friend notices the player within 11 (lets go past 13) and turns in ~0.5 s; the real head takes over only for the nearest 3 within 8 (gives back past 9.5), by a dither cross-fade (card dissolves, head alpha-hashes in) at the same place, size and yaw; tapped friends turn at once.
- **Contact shadow**: the 3D friends already sit in the shared blob-shadow draw; sized to the little Bati (0 extra draws).
- **Magic circle + tap**: a hand-brushed ring on every friend's back (one instanced draw, accent tint, slow turn / sway). On tap, brush dabs fly out of the circle into a ring above the head plus ~26 tiny white / silver twinkling paint dabs (no glow, no additive blending; the shared dab pool, 128). The overlay anchor: window event `meadow:friendTap` / `window.__meadowTap` (type `MeadowTapAnchor` in MeadowCanvas.tsx): phase start / move / end, friendId, who, accent, screenX/Y of the circle, circleVisible, ringX/Y/R (the round thumbnail spot above the head, clear of the friend and the hero), headTopY.
- Default scene: 40 calls / 70.6k tris (software rendering 49 ms, same as before within noise).
- **R118 feedback, uchiwa arm as ONE painted piece**: the separate bark tube is gone. Each sprite card is a 12x12 grid; per instance a split point B (a third of the way from the arm's cut end toward the fan's lower edge; lower for the two-arm hug u2) and the arm axis U (B -> cut end). In the vertex shader every vertex past B slides along U by L x (distance past B) / |AB| and slims 22% across the axis (no club), so only the forearm stretches; the fan, the hand and the paint stay as drawn. The card is placed so the stretched cut end lands on the trunk's camera side at y 1.45 (above the root flare) and the stretch runs along the arm's own axis (rise 0.95); the last stretch of the arm takes 40% of the trunk's bark tone. 1 draw (the connector's 2 draws and ~2.3k tris are gone; the cards are 8 x 288 tris).
- **Crisp words**: the cause was the weight and the sampling: iOS has no 900 round gothic (the fallback drew thin strokes), and trilinear mips at ~2x minification softened them. Now the words use the bundled round ExtraBold (uchiwa-word.ttf, M PLUS Rounded 1c subset, OFL) with a cream margin + a thin ink stroke under the fill, and the card samples the atlas with a mip bias of -0.75 (anisotropy 8). Frames: design/style-ac/tripjup/meadow-uchiwa-arm-stretch.jpg, meadow-uchiwa-words-crisp.jpg.

## 29. Sky exploration phase 1 (`?world=meadow`, lab, 2026-12-18; spec: design/spec/sky-explore.md §11)
- Client: 'build it once as Claude recommends, fix details later'. The meadow's gate (そとへ出る / the last stepping cloud) lifts you off
  (2 s painted-cloud cutscene, tap to skip) into the SKY: the same hold-to-move flight at a fixed high altitude over a cloud sea, 4 floating
  islands (ラーメン, Kポップ, ゲーム, ねこ; 8-14 s from home) with one big tree + uchiwa word each (min on-screen size, wooden tags, edge
  pointers for islands off the screen, compass, parchment map with ここへ飛ぶ). 降りる -> descent + ink wipe -> the ISLAND scene = the home
  meadow renderer on the island layout (big category tree in the middle, 8 fixed sub-concept trees with their posts as butterflies, a
  sleeping tree when it has none) -> tree panel 推す / 持ち帰る / 閉じる, swap picker when the 8-slot ring is full, 5 s もどす; the home
  ring updates at once. The gate / そら token = back to the sky; the home token = home.
- Flags: `?sky=off` (plain meadow), `?start=sky`, `?start=ramen|kpop|game|cat`, `?debug=1`; `?skypitch=` `?skydist=` `?skybend=` `?minfan=`.
- Pure logic in lib/sky (layout, post -> tree assignment, take / swap / undo, the flow state machine, flight; 25 tests). Only one scene
  (home / sky / one island) and one WebGL context at a time. Cost (software rendering, dpr 1): sky 23 draws / ~75k tris, island 41-46 /
  60-68k, home unchanged. Frames: design/style-ac/tripjup/sky-explore-phase1.jpg.
- **Quality pass (R119 follow-up)**: island posts on the tap card (`MeadowTapCard workOf`), lift-off anywhere on the home rim, empty
  first-run ring (`?ringdemo=full` for the picker), island arrival establishing shot, higher descent, cream/gold `BrushWipe`, layered
  cloud banks + drifting clouds + sky butterflies + flier shadow, per-island tint/shape, wind + brush-kit sounds, one-time hints,
  tappable edge chips, back button, reduced motion. Sky 26 draws / ~75k tris. Issue list + user decisions: sky-explore.md §12; frames:
  design/style-ac/tripjup/sky-explore-quality-before-after.jpg.

- **R118 arm colour fix + polish**: violet arms came from the rim recolour (hue-range only) catching the arm's reddish shading and from low mips bleeding a neighbouring cell into the arm's cut end at the cell edge. Now the recolour touches only the fan's rim ring (elliptic distance 0.85-1.5 from the fan; for u5 also its ribbons below) and never a bark-brown pixel, and every sprite sits with a 6-7% margin in its cell (size compensated, S 4.55). The arm leaves the trunk's flank on the fan's side (not across its front), and the stretch never pushes the fan more than ~1 unit sideways. Known: standing dead under the wide u3 star tree, its fan can still touch the screen edge. Crops: design/style-ac/tripjup/meadow-uchiwa-arm-fix.jpg.
- **R119 feedback, arm colour + lower root**: the stretched arm is graded to the trunk's on-screen bark (#cb8a38, the median of the lit/shaded trunk in thumb-zone frames) with a luminance-keeping transfer (out = trunk x pixel luminance / the arm's own mean luminance), 90% at the trunk end fading to the art's colour toward the hand, so strokes and outline stay. The arm now leaves the trunk at y 0.8 (just above the root flare, well under the crown) and the stretch is set by a sideways reach (REACH 1.1, at most RISE_MAX 1.45 up), so the fan hangs beside the crown. Island centre trees (scale 1.35) follow. Crops: design/style-ac/tripjup/meadow-uchiwa-arm-lower.jpg.
- **R119 feedback, fans in the safe area + u1-u4 only**: per frame each sprite card tries {its side, the other side} x {full stretch, 0.75, 0.5, 0.3, 0.12} and takes the first whose fan (projected through the bend) lies inside the SAFE area (NDC x -0.94..0.9, y <= 0.72, and out of the top-right HUD column x > 0.52 & y > 0.36: minimap, home / map tokens); the current side goes first and a flip waits 0.6 s; the stretch eases. The live rotation is u1 u2 u3 u4 u1 u2 u3 u4 (no neighbours alike; u5 / u6 dropped, `?uchiwa=all` keeps all six), the repeats' rims turned to violet / blue / orange / purple; a yellow rim (u3) may now be recoloured (the bark-brown guard only applies to non-yellow rims). u3's arm leaves the trunk further in (flank 0.1 instead of 0.32). Crops: design/style-ac/tripjup/meadow-uchiwa-safe-u1u4.jpg (all 8 trees + the 4 island arrivals, before / after).
- **Endless sky (R119 play feedback)**: a deterministic chunked island field round you forever (lib/sky/field.ts: per-user seed,
  weighted identity pool, spacing + same-identity rules, nearest-of-category search, live-set hysteresis; tested), speed parity with
  the meadow (~87 u/s seen from the sky camera = 15 u/s from the meadow's), meadow-pace spacing, origin rebasing, discovered-islands map,
  360 lift-off with a rim cue and the sky starting above the exit point. Sky 26-27 draws / <= 75k tris. Spec: sky-explore.md §13.


## 30. Inside My Tree: the exhibition room (2026-12-18; spec: mytree-interior.md §11)
- Pattern for any planet's "inside" room: a pure model (`lib/interior/model.ts`: floors as folders, 88 cap, arrivals floor, pins per floor, `syncRoom` as the single normaliser), ring math shared by JS picking and the vertex shader (`lib/interior/ring.ts`), and one small three.js scene (`components/interior/roomScene.ts`).
- **Many items, one size:** a closed ring up to 12 items; beyond that, a cover-flow window (front ±3) plus a scrubber. Only the visible instances are written each frame (16 per floor), and the thumbnail atlas is a 16-cell ring buffer painted as the window moves.
- **No real lights in the room:** everything is painted canvas textures or vertex-colour shading. Two lights are used only for the hero bake.
- **Bake a heavy rig into a flipbook card** when it is decoration: about 20k triangles and 7 draws become 2 triangles and 1 draw, ping-ponged so the loop has no seam.
- **StrictMode trap:** derive one-shot entry effects (such as the moving-in flights) in a `useState` initialiser and apply them once per scene instance. Effects run twice in dev and would otherwise lose them.
- **CSS trap:** an entry animation that ends in `transform: none` cancels `translateX(-50%)` centring. Centre with `left: 0; right: 0; margin: auto; width: fit-content` instead.
- **Gesture-first rooms (R120 feedback):** no buttons for navigation or editing.
  - Swipes move between floors and works; long-press a work = edit (wiggle, drag, screen edges scroll, drop on the + plate = new floor, drop on the Moon or flick up = recall).
  - Long-press the room = viewer settings (round or square, icons only).
  - Plates and hints fade: names show for a moment; a painted hand shows the swipes once.
  - Keep the frame look in one swap file (`components/interior/frameLook.ts`) so a shared frame kit can replace it in one place.

## 31. Showtime phase 1: the sofa next to My Tree (2026-12-18; spec: showtime.md §15)
- **Sofa:** the bean sofa (#4, soft lilac) beside My Tree. Tap it or fly onto it: a lilac wipe, the camera dips into the seat, and the posts of ダチ → 推し → 推しの木 (≤ 88 h, never your own) fly in as round winged wooden frames, one every 5 s, endlessly.
- **Background:** the garden is blurred (1/4-resolution gaussian) for immersion.
- **Gestures:** tap = icon controls for 3 s; swipe left / right = next / prev; swipe down = stand up; tap the picture = card A (tap = keep, swipe = skip).
- **Ambient:** no break reminder, no timeouts; it pauses only while the tab is hidden.
- **Code:**
  - `components/showtime/*`: the stage, sofa, frame swap point and card;
  - `lib/showtime/*`: queue, provider, machine, flags, layout, audio;
  - small hooks in `MeadowCanvas` (sofa mesh + pick) and `MeadowLab` (sit / stand, wipe).
- **Flags:** `?showtime=off`, `?start=showtime`, `?showfast=1`, `?showfx=left|right|below`, `?showbgm=1`, `?showempty=1`, `?showdachi=0`.
- **Cost:** seated 21 calls, 16k triangles. The frames are the shared DOM kit, placed from the 3D flight every frame.

- **Showtime look pass (2026-12-18):**
  - The sofa wears the meadow's ink hull and brushy toon: `?sofa=a|b|c` (cloud / bench / stump; `a` recommended).
  - Seat views: `?showseat=fp|back|pair`. The blurred viewers are baked cards of your own rig: no extra triangles, and they never block touch.
  - `?showauthor=with`: the creator's mini rides with the frame.
  - Rich look: a painted vignette, paper grain and drifting petals; `?showrich=0` turns it off.
  - Review sheets: `design/style-ac/tripjup/showtime-{sofas-abc,seat-views,rich-author}.jpg`.
