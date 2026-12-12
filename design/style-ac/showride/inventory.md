# 見て楽しむ・旅して楽しむ・上空：一覧と設計（2026-12-12）

依頼主：新しいホームと同じ AC の絵のタッチ・世界観で、各星の「見て楽しむ（すわる物）」「旅して楽しむ（乗り物）」「上空」を本番レベルにする。機能はいまのまま全部残し、見た目と使い心地だけ上げる。

## しくみ（どの星も共通）

| 入口 | 画面 | コード |
|---|---|---|
| すわる物 → 見て楽しむ（watch） | 各星のショー | `components/player/<星>Show.tsx`（土星は `CypherView`、木星は `JupiterShow`） |
| 乗り物 → 旅して楽しむ（play） | 同じショーの play モード | 同上（土星は `RaceView`） |
| モードの題字 | 題字の板（字はコードで描く） | `components/player/stage/ModeTitle.tsx` ＋ `public/planets/mode-logos/logo-<星>-<モード>.webp` |
| 上空 | 空の大陸（ジャンル別の島）・自分の島・空へのジャンプ | `components/planetTemplate/sky/SkyExplore.tsx`, `components/player/stage/SkyJump.tsx` ＋ `public/planets/continents/<星>/`, `public/planets/sky-jump/` |
| マイ〇〇（場所のページ） | 自分の部屋・場所 | `components/player/Place.tsx` ほか ＋ `public/planets/rooms/<星>/`, `mars-room/`, `public/places/` |
| 共通の枠・ボタン・文字 | 再生の枠、終わりのカード、題字 | `components/player/stage/*`, `components/player/controls/*` |

## 星ごとの絵（いまは全部 AC 前の絵）

| 星 | 見て楽しむ | 旅して楽しむ | 絵のフォルダ（枚数） | 上空 | 部屋 |
|---|---|---|---|---|---|
| 土星 | サイファー | レコードレース | `saturn/cypher-*` 4, `saturn/race` 12, `saturn/floor,speaker` | continents 32, sky-jump 1 | rooms 60（6種×10色） |
| 木星 | パーティー | 森の旅 | `jupiter/show` 15, `jupiter/kakejiku-*` 4 | continents 32 | rooms 60 |
| 水星 | 船のパレード | 島めぐり | `mercury-ship` 25（DJのミニはホームの姿の担当）, `ships` 4 | continents 32, sky-jump 2 | なし |
| 火星 | 空のドライブインシアター | UFOチェイス | `mars-show` 34 | continents 32 | `mars-room` 80（8種×10色） |
| 金星 | ダイヤルを回す | 雲のサーフィン | `venus-show` 22, `places/venus-radio` | continents 32 | rooms 60 |
| 海王星 | 深海の水族館 | 潜水艦ダイブ | `neptune-show` 22, `places/neptune-arcade` | continents 32, sky-jump 1 | rooms 60 |
| 冥王星 | 本の流れ星 | 雪原のそり | `pluto-show` 16, `pluto-book` 2, `places/pluto-*` | continents 32, sky-jump 1 | rooms 60 |
| 天王星 | ランウェイ | 風船さんぽ | `uranus-show` 9, `uranus-walk` 12 | continents 32 | rooms 60 |
| 共通 | — | — | `mode-logos` 16（各星2枚） | — | — |

## 見た目の方向（設計）

- **絵**：その星の新しいホームの絵（`public/ac/stage/<星>.webp`）を色と光の見本、`design/style-ac/refs/style-ref-1.jpg` を筆のタッチの見本にして、いまの絵の構図のまま描き直す。下から見上げる・神秘的・アニメ映画の一場面。
- **文字**：チャットの試作と同じ型。題字・名前は Shippori Mincho B1、ボタンやラベルは Zen Maru Gothic（`controls/index.tsx` の MAGIC_SERIF / MAGIC_ROUND を切りかえ済み。全部のショーにそのまま効く）。
- **枠・ボタン**：いまの光るガラスのボタンのまま、星の色で光らせる（コードは同じ）。
- **出入り**：ホームで浮いているすわる物・乗り物をタップ → その道具の光がふくらんで画面全体の魔法陣になり、ショーの題字が出る → 終わると光が道具にもどる。ホームの部品はホームの担当なので、ショー側の入り口（題字の前）で光の輪を出す形で入れる。
- **部屋（60〜80枚）**：色ちがいの10枚は、1種類だけ描いて、色はコードで付ける形にすると 1/10 の費用ですむ（次の段階で）。

## 基準の星：火星（いまやっている）

- 描き直し：`mars-show` 33枚（光の線 beams は透明の光なのでそのまま）＋ 題字の板2枚 ＋ 上空の大陸32枚 ＝ 66枚。
- 画面の穴（映画の画面）は、いまのショーが使っている位置にそのまま開け直すので、コードは動かさない。
- 部屋 `mars-room` 80枚は次の段階（色付けをコードにする形）。

## 残りの8つの星の見こみ

| 星 | 枚数（ショー＋題字＋上空＋部屋の元絵6〜8） | 費用の見こみ |
|---|---|---|
| 土星 | 約59 | 約¥270 |
| 木星 | 約59 | 約¥270 |
| 水星 | 約50 | 約¥230 |
| 金星 | 約63 | 約¥290 |
| 海王星 | 約64 | 約¥290 |
| 冥王星 | 約61 | 約¥280 |
| 天王星 | 約61 | 約¥280 |
| 火星の部屋 | 8 | 約¥40 |
| 合計 | 約425 | 約¥1,950 |

1枚あたり約¥4〜5（gpt-image 2.5 Sunburst、中くらいの品質）で計算。部屋を色ちがい全部描くと、さらに約¥2,400 かかる。
