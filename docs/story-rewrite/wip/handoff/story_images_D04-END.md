# 使う絵の一覧（D04 土星 〜 M-END 本部の門）

2026-12-10 時点。絵はすべて `design/story/out/` にあります（同じ名前の `-1` `-2` は候補違い。下に書いた番号を使ってください）。

- **確定**：この絵を使う。
- **試作**：場面の中身は確定。絵はあとで差し替えるかもしれない（差し替えても、ファイル名が変わるだけ）。
- 絵の中に文字は入れていません（アプリのテロップで出す）。

## 話す人ごとの背景（M-R472）
| 場所 | 絵 | 使い方 |
|---|---|---|
| 土星（夕方） | `bg-saturn-brother-*` / `bg-saturn-sister-*` / `bg-saturn-sushi-*` / `bg-saturn-kimorin-*` | たこ焼きブラザー／シスター／スシモン／KIMORIN が話す時 |
| 土星の夜 | `bg-saturn-eve-a-*` / `bg-saturn-eve-b-*` | 切り返し |
| 月の神殿 | `bg-moon-a-1` / `bg-moon-b-1` / `bg-moon-c-1` | 話す人ごとに向きを変える |
| 地球の神殿 | `bg-earth-k-*`（KIMORIN）/ `bg-earth-o-*`（OBOLON・MONBAN） | |
| 各星のホーム | `bg-jupiter-a-1` / `bg-mercury-a-1` / `bg-mars-a-1` / `bg-venus-a-1` / `bg-uranus-a-1` | 既存の背景と向きを変えたもの |
| 本部の門 | `bg-hqgate-a-1` | |

背景は確定。アプリの話す人のズームと組み合わせてください。

## 場面ごとの一枚絵
| 場面 | 内容 | 絵 | 状態 | 決定 |
|---|---|---|---|---|
| D07-S007（火星の夜） | 光るのに読めない金色のページ | `moon-spellbook-golden-1` | 試作（アプリでは既存のスペルブックの画面で光らせる方がよい） | M-R478 |
| M-FAST-S003（10日目の夜） | Bluena から光が出る | `moon-bluena-light-1` | 確定 | M-R475〜477 |
| M-FAST-S003 | 壁に光が当たる | `moon-wall-light-2` | 確定 | M-R476 |
| M-FAST-S003 | 壁のスクリーンに MONBAN が映る | `moon-monban-screen-1` | 確定 | M-R477 |
| D08-S002 | 帰ってくる大広間（人なし。2人はアプリのキャラを重ねる） | `earth-hall-empty-1` | 確定 | M-R488 |
| D08-S002 | ピン | `cutin-kimorin-pin-a-2` | 確定 | |
| D08-S002 | 咳払い | `kimorin-cough-calm-1` | 確定 | M-R477 |
| D08-S002 | 88円の雷 | `cutin-kimorin-thunder-b-2` | 確定 | M-R473 |
| D08-S002 | 床に崩れ落ちる | `kimorin-collapse-1` | 確定 | M-R487 |
| D08-S002 | 立ち去る背中（地球儀なし） | `kimorin-walkaway-noglobe-2` | 確定 | M-R487 |
| D08-S002 | 止まる足のアップ | `kimorin-feet-stop-2` | 確定 | M-R487 |
| D08-S002 | バトル漫画風の名推理 | `kimorin-detective-2` | 確定 | M-R487 |
| D08-S006 | ロケット場の黒い玉（＝OBOLON の体） | `sun-black-sphere-1` | 試作 | M-R466・M-R486 |
| D08-S006 | 黒い玉の中 | `sun-black-sphere-inside-2` | 試作 | M-R486 |
| D08-S007 | 太陽に入った所の光の大樹 | `sun-gold4-tree-2` | 確定 | M-R481・M-R482 |
| D08-S007 | 大樹と2人の小さな背中（会話の間） | `sun-gold6-tree-two-1` / `sun-gold6-tree-two-2` | 確定（2人はセリフ欄より上に） | M-R482・M-R486 |
| D08-S011 | 根元のエクリプス | `sun-gold6-eclipse-two-2` | 確定 | M-R484・M-R486 |

## 使わない絵（間違えて使わないで）
- `kimorin-deadpan-*`（真顔のカット。M-R487 でなくした）
- `kimorin-walkaway-*`（地球儀あり。`noglobe` の方を使う）
- `sun-great-tree*` `sun-void*` `sun-tree-far*` `sun-tree-eclipse*` `sun-gold2-*` `sun-gold4-eclipse*` `sun-gold4-three*` `sun-gold5-*`（古い試作。OBOLON が写っているもの・遠さが足りないものを含む）
- `bg-stree-*`（古い太陽の背景）

## 音
- 88円の効果音「月額88円を伝えられた時」（約97秒）：**リポジトリに入れません。** 依頼主から直接受け取ってください（M-R473）。

## 半月編（P06）の基準の絵（2026-12-11 依頼主決定）
| 内容 | 絵 | 使い方 |
|---|---|---|
| 冬と夏のたまご（水の器の上） | `half-eggs-winter-summer-1` | HALF-S001。割れる絵などは、この見た目に合わせて作る |
| {bati2}の見本（3〜4頭身・少し立派） | `half-bati2-winter-wolf-2` / `half-bati2-summer-cat-2` / `half-bati2-winter-penguin-2` / `half-bati2-summer-dragon-2` | 動物ガチャで作る{bati2}の絵柄・頭身の基準（本番は{animal}×冬／夏で作る）。背景は緑（切り抜き用） |
| 月が満ちるマナジェム | `half-gem-moon-phases-1` | 左から ニュームーン／ハーフムーン／フルムーン。マナジェムとプロフィールの月の形の基準 |
| 声のたね（赤・青・黄） | `half-voice-seeds-2` | HALF-S002。赤＝いつもの声・青＝ささやき・黄＝変な声 |
使わない：上の番号以外の `half-*`。
