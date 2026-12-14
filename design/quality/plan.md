# 全惑星を磨く順番と分け方（ぶつからない進め方）

2026-12-14。目的：クライアントが 1 つずつ指摘しなくても、全惑星が `bar.md` の合格ラインに届くこと。そして、**ある惑星を直したら別の惑星が壊れる・昔の UI に戻る、をなくすこと**。

## なぜ今までぶつかったか

- 全惑星が共通のファイルを使っている（`components/planetTemplate/PlanetTemplateHome.tsx` 1,620 行、`Profile.tsx`、`components/player/stage/*`、`components/player/trip/PlanetTrip.tsx` 1,509 行）。惑星ごとの係がこれを別々に直すと、あとから来た方が前の直しを上書きする。
- ボタンやパネルを、惑星ごとにその場で作っていた（金のピル、白のピル、ガラスの丸…）。

## 進め方：2 段階

### 第 1 段階：共通の部分を 1 人で（並行しない）

**係 A「共通の枠」**だけが、下のファイルを触ります。この間、ほかの係はこれらを触りません。

| ファイル | 直すこと（gaps.md の番号） |
|---|---|
| `components/planetTemplate/PlanetTemplateHome.tsx` | 白い吹き出しのヒント → `InkCoach`、ヒントがタップを横取りしない（C13）、小さな丸ボタン → `InkIconButton`（名前つき、C14）、名前の札と UI の iPad 拡大（C8）、`BrushUi` で包む |
| `components/planetTemplate/Profile.tsx`、`WorkView.tsx`、`TopBar.tsx` | 人をタップした画面のボタンの重なり（C2）、金・白・灰のピル → `InkButton`（C1） |
| `components/player/stage/ModeTitle.tsx`、`Warp.tsx`、`LoadProgress.tsx`、`EmptyState.tsx`、`screens.tsx` | 旅・ショーの始まりのタイトルを全惑星同じ筆のやり方に（C5）、黒い読み込み画面 → 筆の場面転換＋`InkProgress`（C4）、空のマイ〇〇の見せ方（C7） |
| `components/player/stage/AnimeCutIn.tsx` | 中身を `InkCutIn` の見た目に（リボン・放射線をやめる、文を切らない、C3）。呼び出し側はそのまま |
| `components/player/stage/SkyJump.tsx` の〔上空へ〕ボタン | 何のボタンか分かる絵と言葉に（C6） |
| 書体（C9）とヒントの文（C10） | 共通の部分のぶんだけ |
| 月の会話（`components/talk/*` の iPad の左端） | C8 |

- これだけで、gaps.md の共通問題（C1〜C14）が**全惑星で一度に**片付きます。
- 終わったら、全惑星 × 5 サイズを撮り直して `rounds-common.md` に記録し、安全ネット係のスクショ比較テストに登録します。
- 目安：2〜3 日。

### 第 2 段階：惑星ごと（2〜3 人まで並行）

各係は**自分の惑星のファイルだけ**を触ります。共通ファイルを直したくなったら、自分で直さずに係 A（またはまとめ役）に頼みます。

| 順 | 惑星 | 係が持つファイル | 理由 |
|---|---|---|---|
| 1 | 土星 | `components/player/CypherView.tsx`、`RaceView.tsx`、`SaturnRecord.tsx`、`components/saturn/*`、`lib/saturn/*` | 物語で最初に着く惑星。いちばん多く見られる。ネオンの文字が多い |
| 2 | 水星 | `MercuryShow.tsx`、`MercuryPlayer.tsx`、`components/mercury/*`、`lib/mercury/*`、生きた絵（`lib/brush/gl/*` は係 A と相談） | ヒントの不具合（C13）の確認と、いちばん重い（実機で測る） |
| 3 | 冥王星 | `PlutoShow.tsx`、`PlutoLibrary.tsx` | 絵がいちばん完成していて、早く合格できる。縦書きの改行 |
| 4 | 木星 | `JupiterShow.tsx`、`JupiterParty.tsx`、`components/jupiter/*` | パーティーのベクター感がいちばん強い |
| 5 | 金星 | `VenusShow.tsx`、`VenusRadio.tsx`、`components/venus/*` | |
| 6 | 天王星 | `UranusShow.tsx`、`UranusWalk.tsx`、`components/uranus/*` | |
| 7 | 海王星 | `NeptuneShow.tsx`、`NeptuneArcade.tsx` | |
| 8 | 火星 | `MarsShow.tsx`、`MarsFilm.tsx`、`Theater*.tsx`（旅は今の火星の係が終わってから） | 火星の旅の係とぶつからないよう最後 |

- **旅（`components/player/trip/PlanetTrip.tsx`）は全惑星の旅が 1 つのファイル**です。惑星の係が同時に触るとぶつかるので、旅の見た目は第 1 段階の係 A が共通部分として直し、惑星ごとの中身（障害物、景色）は 1 人ずつ順番に（同時に 2 人が持たない）。
- 並行は 2〜3 人まで。組み合わせ例：〔土星〕〔冥王星〕→〔水星〕〔木星〕→〔金星〕〔天王星〕→〔海王星〕〔火星〕。
- 1 惑星あたり 1〜2 日。全体で 2 週間弱。

## 1 つの惑星の磨き方（全員同じ）

1. 自分の惑星を 5 サイズで録画・撮影し、`bar.md` で採点して `rounds-<惑星>.md` に書く。
2. いちばん点の低いところから、**キットの部品に置きかえる**形で直す（新しい部品を自分で作らない。足りない部品は係 A に頼んでキットに足す）。
3. 撮り直して採点。3 周以上、赤信号 0・全項目 4 点以上まで。
4. fps は直す前より下げない（同じ環境で比べる）。
5. 合格した画面を、スクショ比較テストに登録（安全ネット係の `apps/web/e2e` に、新しいファイルを足すだけ）。
6. まとめ役に、スマホと iPad の短い録画を渡す。クライアントに見せるのはそのあと。

## ぶつからないための決まり

- 共通ファイルは第 1 段階の間は係 A だけ。第 2 段階では誰も触らない（直したいときはまとめ役経由）。
- キット（`components/brushui`）を変えるときは、全惑星の見本を撮り直す（`kit.md`）。
- 各係は自分の作業用のコピー（sparse worktree）で作業し、細かく commit して push する。リリース中は push を止める。
- 合格した画面はスクショ比較テストで守る。昔の見た目に戻ったらテストが止める。
