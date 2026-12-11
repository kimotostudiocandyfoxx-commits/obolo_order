# 機能マップ：台本で決めたこと ↔ 今のコード

対象：開発ブランチ `claude/solar-system-home-planets-ew766y`（HEAD 388a15f1）。パスは `apps/web/` からの相対です。

## まず読むこと（いちばん大事）

- この資料の各機能には、次の4つのどれかが書いてあります。
  - **変更**：今ある機能を直す。作り直さない。
  - **新規**：今は無いので、新しく作る。
  - **削除・置き換え**：今ある古い作りを消すか、差し替える。
  - **済み**：ほぼできている。調整だけ。
- 台本（`docs/story-rewrite/wip/`）は、決まったことを書いた物語の仕様です。コードの作り方を指示するものではありません。迷ったらこの表を見てください。
- `docs/handoff/brief.md` と `current-script.md`（2026-10-09）は古いです。見ないでください。

## 日付の番号のずれ（全部に関係します）

台本の番号（D04 など）とアプリの日（journeyDay）は、土星から1つずれます。

| 台本 | 星 | アプリの日 |
|---|---|---|
| D04 | 土星 | 3 |
| D05 | 木星 | 4 |
| D06 | 水星 | 5 |
| D07 | 火星 | 6 |
| D07V | 金星 | 7 |
| M-PLUTO / M-NEPTUNE / M-URANUS | 冥王星・海王星・天王星 | 8 / 9 / 10 |
| D08 | 地球→太陽 | 11（`JOURNEY_PAYMENT`） |
| M-END | おわり | 12（`JOURNEY_DONE`） |

- 対応表は `lib/onboarding/sceneDays.ts`（`SCENE_DAY`）と `packages/shared/src/journey.ts`（`JOURNEY`）です。
- `SCENE_DAY` は `M-FAST-*` に null を返します。新しい場面IDは、ここに足してください。
- 各日の台本は `_BEFORE` と `_NEW_HOME` / `_LIGHT` の2つがあります。直すのは `_LIGHT` / `NEW_HOME` の方です（`planetHomeIsNew()`）。

## 機能ごとの表

| # | 機能 | 種類 | どこを触るか | 気をつけること |
|---|---|---|---|---|
| 1 | スペル札の色分け（5色） | **変更** | `packages/shared/src/spell.ts` の `SpellTag.group` → 色の対応を足す。表示は `AtelierChat.tsx` `FloatingSpell.tsx` `spellCharm.tsx` `spellLooks.tsx` | 作り直さない。今の土台に色の仕組みを足すだけ。詳しくは `spell_cards_spec.md`。今の色は作品の種類（`SPELL_LOOK_BY_KIND`）で決まっているので、壊さずに上に重ねる。**金色は今「ひみつのスペル」（`FloatSpell.gold`）の意味**なので、ぶつかる（下の「判断待ち A」） |
| 1b | {bati} が足す白い札 | **新規** | `SPELL_GROUPS` に1グループ足す | |
| 1c | 札をタップして別の言葉に替える | **新規** | 今のタップは `tapTag` → ヒントを出すだけ | |
| 1d | スペルブック：OBOLON が手渡す・〔書きこむ〕で保存 | **削除・置き換え** | 自動保存（`AtelierChat` ~L936 `saveSpell`、`lib/spellKeep.ts` `keepSpellQuietly`、`introBook`）と、{bati} の手のひらから出す登場（`magics.ts` / `days456.ts` `{t:'spellbook',intro:'appear'}`） | 自動保存は止める。本は `SpellBook.tsx` と `spell_book` テーブルをそのまま使う |
| 2 | 錬成陣を指でなぞって唱える | **新規**（古い「はい」を置き換え） | 今は言葉で「はい」→ `accept()` → `castNow()`。台本側にも `{t:'choice'}`〔使う〕〔やめる〕と「マナを、少し使うけど、いい？」がある（`days7to10.ts` L127–184, L266、`days456.ts` L147/252/441） | 物語では、言葉の「はい」と〔使う〕〔やめる〕を**両方とも**錬成陣に置き換える。残すと2回聞くことになる。円の見た目は `spellCharm` / `FloatingSpell` のものを使う。錬成陣は、マナを使わない魔法（ラジオ・クラフト・ボイス）も含めて、全部の魔法で出す（M-R469(4)） |
| 3 | マナ：最初の旅は数字を出さない | **変更** | `ManaChip.tsx`、`FloatingSpell` L346「使うマナ N」、プランの `price` | 今は隠す仕組みが無い。数字を出す所すべてに `onFirstTrip()` の判定を足す |
| 3b | 地球の神殿のマナの表 | **新規** | 値は `manaPricesNow()` を使う | 数字は開発で決める。表には、マナを使う魔法だけを載せる（ラジオ・クラフト・ボイスは載せない：M-R469(4)） |
| 3c | 古いマナの話・早い入会 | **削除** | 火星のマナの話（`days456.ts` ~L484–505, `f_mana_talk`）、SYS-S002（`sys002.ts`）、`app/settings/order-early`、`joinFlags.ts` の `canJoinEarly`、`day11.ts` の透明な {bati}（`@bati-weak`） | |
| 4 | 声のたね | **移動**（最初の旅からはなくす） | 土星の12枚のカラオケ、水星の前の誘い、`f_voice_seed` | M-R497：最初の旅には声のたねを出さない。入会後の中級ボイス魔法（`P06/c01.md` HALF-S002）で、3つのたね（赤・青・黄）を録る。声のクローンは ElevenLabs、録音は自社の R2 に置き、**ElevenLabs のアカウントに声を残さない**（読ませる時だけ一時的に作って消す想定。上限と遅さを確認）。今の声の仕組み（`apps/api/src/voice/*`）の中身を替える。2つ目の仕組みは作らない |
| 5 | {bati} とのチャット・会話画面 | **済み**（調整） | `StoryBatiChat.tsx` `BatiChat.tsx`、`Stage.tsx` の bust（話す人だけ大きく、背景をぼかす） | `staging_D08_END.md` の大きさ・位置・ぼかしは調整の値。作り直さない |
| 6 | 2人で同時に言うセリフ（`OBOLON・KIMORIN「…」`） | **新規** | `script.ts` の `say.who`、`lib/story/parse.ts` L155 | **今の正規表現は「・」を名前に入れない**。このまま取り込むと、話す人が KIMORIN だけになり「OBOLON・」が地の文として残る（金星のギャグが壊れる）。話す人の型、名前の札、声の割り当て、story-sync、`Stage` の並べ方も必要 |
| 7 | ショックのカットイン（ピン・雷） | ほぼ**済み** | `{t:'spark', image, sound}`（`StoryPlayer` L729）。D02 のピンで使用中 | 雷は、画像と新しい `SoundFx` を足す。上下の黒い帯は新規かも。土星のサイファーのカット（`CypherView` `cyCut`）や `AnimeCutIn.tsx` は使わない |
| 8 | 早送り（M-FAST） | **新規** | 早送り・VHS の見た目・速さの表示は無い | 冥王星・海王星・天王星の日（`outer.ts` DAY8–10 など）は**消さない**。入会後の「初めて行く」流れに付け替える（`after.ts` の `AFTER_DAYS` が使える） |
| 8b | 待ち時間はすべて飛ばせる | **変更** | `NO_SKIP_INTO_DAYS=[4,7]` | 古い決定（M-R415/418）の残り。M-R423 では全部飛ばせる |
| 8c | ワープ | **済み** | `player/stage/Warp.tsx` | |
| 9 | 地球の神殿 → 支払い → エクリプス | **変更** | `{t:'order'}` と `EclipsePay.tsx`（Stripe・KOMOJU）、`users.orderedAt`、`f_join` `f_order` | 支払いの仕組みはそのまま使う。`f_eclipse_done` は新規。`day11.ts` から、D08-S001 の朝、`f_d08_how` の3択、`f_join_early` の分かれ道、D08-S009 を消す |
| 9b | 金色の星えらび | **新規** | `day11.ts` にコメントと効果音しか無い | |
| 10 | エクリプス：黒い玉、光の木、本部の門のおわり | **削除・置き換え** | `day11.ts` のロケットの場面（`s/launch-pit` `s/rocket-sun` `s/sun-inside` `s/eclipse-ring`、`rec3-*`、「ロケットに乗る」）、`outer.ts` の `M_END`（ロケットの窓、「調査は、続けます」、`s/mend-window-works`） | 動画・静止画の仕組み（`still` `video` `whiteout` `bgvideo`、`MvPlayer.tsx`）はそのまま使う。新しい背景は `srocket` `sinside` `stree` `secl` `hqgate` |
| 11 | エクリプスから MIKIE・MISAKO を外す | **削除** | `day11.ts` の MIKIE のセリフと MISAKO⭐︎ の場面（`f_mikie_reveal` `f_misako_dachi`） | **サーバーにも影響あり**：`apps/api/src/dachi/dachi-voice.service.ts` ~L122–127 は、どちらかのフラグで MISAKO の DM を開く。場面を消すと、誰に DM が開くかが変わる。すでにフラグがある人はそのまま |
| 11b | 最初の旅は KIMORIN（⭐︎なし） | **変更** | `lib/story/kimorinStar.ts`（`KIMORIN_STAR_DAY=6` で自動で⭐︎）、`days456.ts` L364 `f_d07_kimorin_star` | 最初の旅では、最後（エクリプス・おわり）にも⭐︎を付けない。ずっと KIMORIN（M-R471）。`kimorinStarOf` の自動の⭐︎（`KIMORIN_STAR_DAY`）と、火星の `f_d07_kimorin_star` は止める。⭐︎をいつ付けるかは、最初の旅のあとの話として、まだ決めない。火星の MISAKO（L335–383）と feat. KIMORIN（`featArrives` `f_d06_feat_*`）も古い |
| 12 | ブルーナの投影と歌 | **済み**（10日目の夜は**変更**） | `{t:'screen'}`（`workshop.ts` `projection()`）、`lib/bluena/music.ts` | 10日目の夜（M-FAST-S003）は、〔Bluenaをつける〕→ 壁の前へ移動 → 壁のスクリーンに MONBAN を映す（3Dのホログラムではない。M-R475〜477）。絵は `moon-bluena-light-1` `moon-wall-light-2` `moon-monban-screen-1`。錬成陣を描いても光らない所（魔法が唱えられない）もある |
| 13 | 物語のフラグ | 決まりに合わせる | `set` で書く → サーバーが `d<アプリの日>.<key>` で保存（`users.service.ts` L389） | **前の日のフラグは、前に付く番号ごと読む**。例：土星（アプリの日3）の `f_voice_seed` は `d3.f_voice_seed`。そのまま `f_voice_seed` で読むと空になる。または `StoryDay.tsx` L165 で渡す |
| 14 | 地球の神殿に帰ってくる | **新規**（演出） | `day11.ts` の D08-S002 の頭 | ブラックアウト → `earth-hall-empty-1` に、{name}と KIMORIN のキャラを重ねて、こちらへ歩かせる → テロップ（M-R488）。「先回り、ですか。」は消す（M-R490） |
| 15 | 88円のくだりの一枚絵と間 | **新規**（演出） | `{t:'still'}` と `{t:'spark'}`、文字送りの速さ | 雷 → 崩れ落ち（セリフなし約2秒）→ ゆっくりのセリフ → 立ち去る背中 → 止まる足 → 名推理（M-R487）。真顔のカットは無い。文字送りと声を、この区間だけゆっくりにする仕組みが要るかも。絵は `story_images_D04-END.md` |
| 15b | 88円の効果音 | **新規** | `SoundFx` | 雷の音の代わりに、依頼主の音源（約97秒、M-R473）。**リポジトリに無い。依頼主から直接受け取る** |
| 15c | 咳払い・ふむふむ | 台本どおり | | `kimorin-cough-calm-1`（M-R477）。マナの表で「ふむふむふむふむ……。」（M-R485） |
| 16 | 黒い玉＝OBOLON の体 | **変更** | `day11.ts` の D08-S006〜S011、`Stage` のキャラの出し方 | ロケット場から先は OBOLON のキャラを出さない。セリフは声と文字だけ（名札は OBOLON）。「、、、乗れ。」「……これ、乗り物、なんですか？」「、、、これは、OBOLONだ。」を足す（M-R480・483・486） |
| 17 | 太陽の場面はキャラのズームなし | **変更** | `Stage.tsx` の bust | 太陽（D08-S007・S011）は話す人のズームを使わない。2人の小さな背中は絵に描きこみ済み。2人がセリフ欄に隠れないよう、絵を上にずらす（M-R482） |
| 18 | 金色の読めないページ | **新規**（小さい） | `SpellBook.tsx` | 火星の夜（D07-S007）、スペルブックに光るのに読めないページが1枚ある（M-R478）。中身はまだ出さない |
| 20 | 半月編（入会後の中級魔法） | **新規** | `P06/c01.md`（HALF-S001〜S010、HALF-CLOCK） | 2体目の相方、88分ごとに開く中級魔法8つ、ハーフムーンのランク。注意書きとモデル・マナの目安は台本の頭にある |
| 21 | 金星のラジオを4ステップに | **変更** | D07V-S003、DJブース | M-R497：曲紹介のマイクをやめ、録音開始 → 左＝自分のコロリン → 右＝水星の曲 → 録音停止。錬成陣は録音停止でひとりでに描かれる |
| 22 | 水星の曲は BPM 135 | **変更** | `song` の ACE-Step の設定 | M-R497：中級ラジオでつなぐため |
| 19 | 早送りの「夕方」なし | **変更** | 早送り（#8） | M-FAST-S002 は「着地 → ワープ」。夕方のカットは入れない（M-R489） |

## 起きやすいミス 12

1. 声のクローンの仕組みを、もう1つ作ってしまう。ElevenLabs へは、今の声の仕組み（`apps/api/src/voice/*`・`app/voice`）の中身を替えて切りかえる（M-R470）。
2. 2人のセリフが、KIMORIN 1人のセリフとして取り込まれる。
3. スペルの画面を作り直してしまう。`SpellTag.group` に色を割り当てるだけでよい。
4. 錬成陣の横に、言葉の「はい」や〔使う〕〔やめる〕が残る。
5. `kimorinStarOf` が6日目のあと自動で⭐︎を付ける（最初の旅では⭐︎を付けない。止める：M-R471）。
6. 場面を消したのに、フラグ経由で MISAKO の DM が開く。
7. 前の日のフラグを番号なしで読む。台本の D 番号をアプリの日と取り違える。
8. 早送りと、サーバーの `journeyDay` 8〜10、星が開く日（`PLANET_OPEN_DAY`）がかみ合わない。
9. 最初の旅でマナの数字が出る。
10. `_BEFORE` の方を直してしまい、アプリが変わらない。
11. 太陽の場面やロケット場の先で、OBOLON のキャラの絵を重ねてしまう（黒い玉が OBOLON の体。M-R486）。
12. 使わない絵（真顔・地球儀ありの背中・古い太陽の試作）を使ってしまう。`story_images_D04-END.md` の番号を使う。

## 古いまま作られているもの（新しい決定と食い違う）

| 古い作り | 新しい決定 |
|---|---|
| スペルの自動保存・{bati} の手から本が出る | M-R442 |
| 飛ばせない待ち時間 `[4,7]` | M-R423 |
| 早い入会（SYS-S002、`order-early`、`f_join_early`） | M-R433 |
| 火星のマナの話 `f_mana_talk` | M-R433 |
| 火星の MISAKO、火星の KIMORIN⭐︎、feat. KIMORIN | M-R435 |
| 透明な {bati} | M-R433 |
| D08-S001 の朝、`f_d08_how` | M-R461 |
| D08-S009、オボロ＝祭り | M-R465 |
| ロケットで太陽へ、ロケットの窓のおわり | M-R464〜466 |
| エクリプスの MIKIE・MISAKO | M-R440 / M-R464 |
| Fish Audio の声のクローン（録音は最大30秒） | M-R470（中身を ElevenLabs に） |
| `kimorinStarOf` の自動の⭐︎、`f_d07_kimorin_star` | M-R471 |

## 決めたこと（依頼主OK・M-R491）

- **A. 金色の意味**：スペル札の金色（自分・主題）はそのまま。「ひみつのスペル」（`FloatSpell.gold`）は、金色ではなく光るふちどりで見分ける。
- **C. 早送りとアプリの日**：早送りを見終えたら、冥王星・海王星・天王星を「行った」にして、アプリの日を 11（`JOURNEY_PAYMENT`）へ進める。8〜10 の日の台本は、入会後に初めて行く流れで使う（#8）。
