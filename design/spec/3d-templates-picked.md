# 3Dテンプレの選定（ライセンス確認済み）

調査日: 2026-12-16。前回の調査（3d-templates.md）の続き。今回は**各リポジトリの LICENSE ファイルを直接取得して**確認した（raw.githubusercontent.com で取得。data.jsdelivr.com はこの環境のネットワーク設定で拒否されたため、ファイル一覧は git の浅いクローンで確認）。コードの取り込み（vendor）はまだしていない。費用 0円。

## 結論（先に）

- そのまま使える「完成品のゲーム」はやはり少ない。**コードを参考・部分流用し、絵・モデル・音はすべてうちのもの（Runware のモデル＋筆のタッチ）に差し替える**前提で選ぶ。
- **他人の絵・モデル・音は使わない**（ライセンスが書いてあっても出どころが不明なものが多いため）。使うのはコードだけ。
- 今のアプリは three 0.169 / R3F 9.8 / drei 10.7 / React 19。新しめのテンプレは three 0.179〜0.186 を前提にしているので、小さな手直しが要る（大きな問題になったら three を上げるかを別途判断）。

## 用途ごとの1番候補

| 用途 | 1番候補 | 版（HEAD） | コードのライセンス | 絵・音のライセンス | 使う部分 / 差し替える部分 | 今の環境との相性 | スマホ | 手直し日数 | 判定 |
|---|---|---|---|---|---|---|---|---|---|
| 土星のレース（コロリンが転がる） | **d3p1/r3f-zig-zag** | 4d18d72f24 | MIT（2025, 本文確認） | 絵・音の素材なし（形はコードで作る） | ボールを転がす・道を生成する・落下判定・カメラ追従・得点 / 見た目は全部うちのコロリンと土星の床に | R3F 9.3・rapier 2.1・React 19・three 0.179 → ほぼそのまま。three だけ 0.169 との差を確認 | 物体が少なく軽い | 2〜3日 | **使ってよい** |
| 土星のレース（参考） | pmndrs/racing-game | 7816a5d954 | MIT（本文確認） | README に「CC0 素材のみ」と記載。ただし素材は使わない | コース・カメラ・ゴースト・HUD の作り方を読む / 古い構成（R3F 8・cannon・three 0.139）なのでコードは移植せず参考のみ | 古い | 重め（車の物理） | 参考のみ | **使ってよい（参考）** |
| 飛ぶ旅（木星：蝶の羽で飛ぶ） | **instructa/viber3d（starter）** | ad11dfd3ca | MIT（本文確認） | 同梱の宇宙船モデル（glb）は出どころ不明 → **使わない** | 前へ進む飛行・弾避け・ECS（koota）の組み方 / 機体・敵・背景は全部差し替え | starter は R3F 8・rapier 1・three 0.173 → R3F 9 用に書き直しが必要 | 軽め | 3〜4日 | **コードは使ってよい・素材は使わない** |
| 飛ぶ旅（参考） | aiwongs/airplane_go_reborn | 5390c7f84b | MIT（本文確認） | 音（mp3/wav）は出どころ不明 → **使わない**。元にした akarsh-mahajan/3D-WebGL-Game は LICENSE が見つからない | 「前へ飛び、高さを変えて避ける・拾う」の遊び方を参考に読む / コードは素の three.js | three.js のみ（R3F ではない） | 軽い | 参考のみ | **要確認（参考のみ）** |
| 乗って進む旅（水星：クラゲ、金星：雲、冥王星：本） | **d3p1/r3f-zig-zag ＋ 火星の旅の自前コード** | 同上 | MIT | なし | 「奥へ自動で進む・指で左右に寄る・タップで拾う」の型を zig-zag の道生成と火星の旅の車線・UFO の作りから組む | 良い | 軽い | 3〜4日（1つ作れば惑星ごとに使い回し） | **使ってよい** |
| 乗って進む旅（参考） | akarlsten/cuberun | b3581ac0fb | MIT（本文確認） | 曲は作者の自作。素材のライセンス表記なし → **使わない** | 障害物が奥から来る走り方・速度の上げ方を読む / 古い構成（R3F 6・three 0.129） | 古い | 軽い | 参考のみ | **使ってよい（参考）** |
| 海の中を探検（海王星：貝の潜水艦） | **deadronos/vibe-aquarium-sim** | 027b083ead | MIT（本文確認） | 魚モデルは Microsoft Copilot 3D で作られたもの → **使わない** | 魚の群れ（boids）・えさ・時間帯の光の計算（src/sim、テスト付き） / 魚・背景は全部差し替え | R3F 9.6・React 19・three 0.184 → three の差を確認 | 群れの数しだい | 2〜3日 | **コードは使ってよい・素材は使わない** |
| 坂を滑る（冥王星のソリの代わり） | 完成品なし → **zig-zag の型＋@react-three/rapier の坂** で作る | — | MIT（rapier: MIT 本文確認） | — | 坂・重力・カーブを rapier で | 良い | 軽い | 2日（乗って進む型の派生） | **使ってよい** |
| 海王星のゲーム①積む・投げる | 完成品なし → **pmndrs/react-three-rapier の公式例**から作る | — | MIT（本文確認） | — | 物理（落ちる・積む・転がる）/ 積む物はユーザーの3Dグッズ | rapier 2.2 は R3F 9・React 19 対応 | 物の数しだい（20〜40個まで） | 2〜3日 | **使ってよい** |
| 海王星のゲーム②キャッチ | bert27/game3d-react-test | 737ad1d45e | MIT（本文確認） | 素材なし | 「左右に動いて落ちてくる物を取る」の流れを読む / 古い（R3F 7） | 古い → 参考のみ | 軽い | 1〜2日（自作） | **使ってよい（参考）** |
| 海王星のゲーム③走る | **d3p1/r3f-zig-zag** | 同上 | MIT | なし | 土星のレースと同じ型を流用 | 良い | 軽い | 1日（使い回し） | **使ってよい** |
| （予備）カートレース | alexandernanberg/motorsport | cc418f026d | MIT（本文確認） | 素材は使わない | 車の動きを読む / 古い（R3F 7） | 古い | 重め | 参考のみ | **使ってよい（参考）** |

## 部品（ライブラリ）

| 部品 | ライセンス | 相性 |
|---|---|---|
| @react-three/rapier（物理） | MIT（LICENSE 本文確認） | 2.2 が R3F 9・React 19 対応 |
| ecctrl（キャラ操作） | MIT（本文確認） | three ≥0.184・React ≥19.2.7・R3F ≥9.4 が必要 → 今の three 0.169 では使えない。three を上げる判断が先 |
| coldi/r3f-game-demo / simonghales/react-three-game-engine | MIT（本文確認） | どちらも古い（React 16〜17）。参考のみ |

## 使わないもの

| リポジトリ | 理由 |
|---|---|
| michaelkolesidis/zigzag、michaelkolesidis/beachy-beachy-ball、dammafra/hook-a-fish | **AGPL-3.0**（使うとアプリ全体の公開義務が出る） |
| elizanierwinska/Marble-race-game、shohail-DeV/Marble-Race、dvdjrnx/marble-race、iaruso/circuit-rush、R-zine/stackr、artginzburg/stack、darkksideyoda/maze3d、paseru/ciws、arkits/flyby、glsullivan/cessna、DanieloM83/R3F-Car-Racing、patrick-s-young/rgb-react-three-game、horumyy/R3FGame、PrakharGupta36/Bricks | **LICENSE ファイルがない**（＝使ってよいと言えない） |
| mat-sz/flight | BSD系（「All rights reserved」＋条件付き再配布可）。使えるが古く（React 16・three 0.111）、参考価値も低い |
| MarioKart.js | 任天堂のキャラ・名前（商標）を使っている |
| どのリポジトリでも、同梱の 3Dモデル・音・フォント | 出どころが不明、または AI 生成サービスの規約が別。**うちの素材に差し替える** |

## おすすめの進め方

1. **「転がる・乗って進む」型**を d3p1/r3f-zig-zag から作る（2〜3日）。土星のコロリンのレース、水星・金星・冥王星の旅、海王星の走るゲームに使い回す。
2. **「物理で遊ぶ」型**を @react-three/rapier の公式例から作る（2〜3日）。海王星の積む・投げるゲームに、ユーザーの3Dグッズを入れる。
3. **「飛ぶ」型**を viber3d の starter のコードを参考に作る（3〜4日）。木星の蝶の旅に使う。
4. 海の中は vibe-aquarium-sim の群れの計算だけ借りて、海王星の貝の潜水艦に使う。

取り込む時は、元のリポジトリの LICENSE 本文と著作権表示を、取り込んだフォルダにそのまま残す（MIT の条件）。

## 取得できなかったもの

- data.jsdelivr.com（ファイル一覧の API）はネットワーク設定で拒否された。代わりに git の浅いクローンで確認した。
- api.github.com は使っていない（最新コミットは `git ls-remote` で取得）。
