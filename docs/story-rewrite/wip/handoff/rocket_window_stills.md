# 本番チャットへの指示：ロケットの中から星が見える絵の差しかえ（依頼主 2026-12-09）

**何が違うか**：木星から先の「ロケットの窓から、着く星が見える」絵は、金色の丸窓の内装になっている。正しいロケットの内装は、土星へ向かう豪華映像（`lib/onboarding/mv/rocket.json`）に入っている、ネオンの回転寿司の客室（`public/onboarding/mv/rocket/s30-window`・`s25-awe`・`s27-sushi` の3つの見た目）。

**新しい絵**（`design/mv-art/out/appsb/`、720×1280。キャラは入っていない。KIMORINなどはアプリの絵を重ねる）：

| 星 | 新しい絵 | 内装の見た目 | 差しかえる今の絵 |
|---|---|---|---|
| 木星 | `rocket-jupiter.jpg` | 大きな窓（s30） | `onboarding/s/rocket-jupiter.jpg`、`onboarding/marr-jupiter-in`（.jpg/.mp4） |
| 水星 | `rocket-mercury.jpg` | 客室の通路と窓（s25） | `onboarding/s/rocket-mercury.jpg` |
| 火星 | `rocket-mars.jpg` | 回転寿司ごしの窓（s27） | `onboarding/s/rocket-mars.jpg`、`onboarding/marr-mars-in`（.jpg/.mp4） |
| 金星 | `rocket-venus.jpg` | 大きな窓（s30） | `onboarding/s/rocket-venus.jpg` |
| 冥王星 | `rocket-pluto.jpg` | 客室の通路と窓（s25） | （今はない。使う場面があれば） |
| 海王星 | `rocket-neptune.jpg` | 回転寿司ごしの窓（s27） | （今はない。使う場面があれば） |
| 天王星 | `rocket-uranus.jpg` | 大きな窓（s30） | （今はない。使う場面があれば） |
| 地球（帰り） | `rocket-earth.jpg` | 客室の通路と窓（s25） | `onboarding/s/rocket-earth.jpg` |
| 太陽（エクリプス） | `rocket-sun.jpg` | 回転寿司ごしの窓（s27） | `onboarding/s/rocket-sun.jpg`、`onboarding/marr-sun-in`（.jpg/.mp4） |

- 月（2日目）と土星（豪華映像）は、今のままで正しい。
- `marr-*-in.mp4` は動画なので、絵をそのまま置きかえられない。新しい絵を止め絵＋ゆっくり寄るカメラで使うか、新しい絵から動画を作り直す（どちらにするかは依頼主に確認）。
