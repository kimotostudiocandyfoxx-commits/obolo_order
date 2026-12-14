# 消す候補（まだ消していません）

古い画面・試作・重複したコードの一覧です。「昔の画面に戻る」事故の元になるので、③の大掃除で消します。
**消すのは依頼主のOKのあと。** 1つ消すたびに、見た目のテスト（写真）と通しのテストが通ることを確かめます。

印：◎ すぐ消してよさそう ／ ○ 確認してから ／ △ 残す理由がある（テスト用など）

## 1. 物語の古い版

| 何 | どこ | 理由 | 印 |
|---|---|---|---|
| 各星の「前の家」用の物語（DAY3_BEFORE〜DAY7 の BEFORE、DAY3_OLD など） | `apps/web/lib/onboarding/day3.ts` 〜 `day7.ts`、`outer.ts` | 全部の星が新しい家（`PLANET_HOMES_ON_BY_DEFAULT` = 全部）。Vercel の `NEXT_PUBLIC_PLANET_HOMES*` で戻せるだけ | ○（Vercel の環境変数を確認） |
| `STORIES` と `STORIES_NEW_HOMES` の二重の表 | `apps/web/lib/onboarding/stories.ts` | 会員の画面は `STORIES`、台本のチェック（story-sync）は `STORIES_NEW_HOMES` を見ている。今は中身が同じだが、ずれると「チェックは通るのに画面が違う」になる | ◎（1つにまとめる） |
| 9日目・10日目（前の海王星・天王星の日） | `SKIPPED_DAYS`、`STORIES[9]`・`[10]`、`DAY9/10_*` | M-R341 で8日目の中に入った。飛ばされるだけの日 | ○ |
| 入会後の3日（会員1〜3：天王星・冥王星・海王星）と二周目の門 | `lib/onboarding/after.ts`、`components/lap2/*`、API `completeLap2` | 8日の旅の頃のアカウントだけ（`JOURNEY_EIGHT_KEY`）。本番に会員はいない | ○ |
| 金星の古い DJ 手順（`t: 'venus'`） | `lib/onboarding/script.ts` | 「1周目には、もうない（M-R208）」 | ○ |
| 古い待ち時間の説明（「4日目と8日目へは飛ばせない」） | `packages/shared/src/journey.ts` のコメント | 今は `NO_SKIP_INTO_DAYS = []`（全部の日で飛ばせる）。説明だけ古い | ◎（説明を直す） |

## 2. ペルソナ（姿）とバティの古い版

| 何 | どこ | 理由 | 印 |
|---|---|---|---|
| 姿のガチャ v1・v2・v3 | API `LOOK_GEN`、`look/steps.service.ts`、shared `lookGachaV2.ts`・`lookGachaV3.ts` | 正解は v1plus。persona v7 に移るなら v1plus も後で | ○ |
| AC ペルソナ（新しい世界の姿） | API `AC_PERSONA`、`AcPersonaService`、テスターのボタン、shared `acPersona.ts` | persona v7 が後継。v7 に決まったら消す | ○ |
| バティの生まれ方 v1、絵の classic | API `BATI_GEN=v1`、`BATI_LOOK=classic`、テスターの〔バティを今の絵にもどす〕 | 既定は v2・ac | ○ |
| ペルソナの試作ページ | `/lab/persona5`、`/lab/persona7` | 試作 | ○（v7 が本番になったら） |

## 3. チャットの古い版

| 何 | どこ | 理由 | 印 |
|---|---|---|---|
| チャットの見た目の試作ページ | `/lab/chat-style`、`/lab/chat-style-room`、`/lab/chat-unified`、`/lab/chat-fx`、`/lab/chat-brush`、`/lab/text-clean` | 正解は筆（＋神々しい・バトル漫画・アニメ） | ◎ |
| 確認用ページの会話の試作 | `/kakunin-5798f28713/chatfx`、`talk`、`bati-chat` | 同上 | ○ |
| `CHAT_BRUSH` の切り替え | API `config.ts` | 筆を既定にするか決まったら、切り替えごと消す | ○ |

## 4. 星の家・旅の試作

| 何 | どこ | 理由 | 印 |
|---|---|---|---|
| 火星の旅の試作 | `/lab/mars-trip`、`/lab/mars-chase`、`/lab/mars-living`、`/lab/trip-instant`、`/lab/ufo3d`、`/lab/mufo-compare` | 正解は1本の映画（`MarsFilm`・`course.m3u8`）。古い走り方（3D の UFO・つなぎの動画）のコードも | ○ |
| 家の試作 | `/lab/ac-home`、`/lab/planet-home`、`/lab/living-sky`、`/lab/brush`、`/lab/bati-circle` | 本番の家は `AcHomeScene`。living-sky は今作業中（筆の空） | ○（筆の作業が終わってから） |
| その他の試作 | `/lab/cast-clock`、`/lab/sigil-clock`、`/lab/spell-tags`、`/lab/group-tiers`、`/lab/voice-fix`、`/lab/pouch`、`/lab/bluena`、`/lab/dj-booth` | 試作・確認用。dj-booth は物語モードの確認に使っている | ○ |
| 星の「前の画面」 | `planetHomeIsNew` が false の時の各星の画面（`components/saturn/*` の一部など） | 全部の星が新しい家 | ○ |

## 5. テスト・確認用（本番の会員には出ないが残す物）

| 何 | 理由 | 印 |
|---|---|---|
| ブラウザの中のデモ API（`lib/api/demo.ts`） | 見た目のテストと確認用ページが使う。消すとテストができない | △ |
| 確認用ページ `/kakunin-5798f28713/play` | 見た目のテスト・通しのテストの入口 | △ |
| テスターの〔テスト〕つまみ | 300人テストの運営に使う | △ |
| 端末だけの旅 `/tameshi-bfa206409f` | 確認用ページと役目が重なる | ○ |

## 6. 気づいたこと（コードの事故の元）

- 物語の表が2つ（上の1.）。台本チェックが会員の画面と違う表を見ている。
- 星の家・物語・チャットに「新しい版／前の版」の切り替えが多い（環境変数・サーバーの設定・テスターのボタン・コスモス後）。
  どの組み合わせが本番か、を design/spec/README.md に1つだけ書き、使わない組み合わせは消す。
