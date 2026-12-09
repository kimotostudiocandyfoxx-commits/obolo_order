# はじめての土星（D04-S003〜D04-S004 の頭）— カットごとの素材の区別

絵コンテ動画の各カットの右上にも、同じ札（色つき）を出しています。

| 札 | 意味 | 本番での扱い |
|---|---|---|
| **デモ**（黄） | アプリの遊ぶ画面（ホームのタップ・サイファー・カート・上空・広場・チャット・ワープ）を、絵コンテ用に**再現しただけ** | 絵コンテの絵は使わない。**アプリの本物の画面・部品をそのまま使う**。物語の制御（数を数える・ボタンを止める・カットイン）だけをかぶせる |
| **使い回し**（青） | アプリに**すでにある絵**（背景・立ち絵・物・映像） | 下の表のパスの絵を、そのまま使う |
| **本番カット**（緑） | 背景を**新しく作った**カット | 下の表の新しい絵を、そのまま使う（キャラはアプリの立ち絵）。新しい絵は `design/mv-art/out/appsb/` にある。アプリの `apps/web/public/` の好きな場所へ、webp にして入れてよい |
| 不足（赤い枠） | まだない絵（絵コンテでは仮） | 絵ができたら、この表を更新して渡す |

会話のカットの「キャラ／物」は、そのカットで話す人（話す人だけが大きく出る）。

| カット | 場面 | 区別 | 素材 |
|---|---|---|---|
| C1 | D04-S003 | 使い回し | 映像：`豪華映像。既存の土星MVのアウトロ`（使い回し） |
| C2 | D04-S003 | 使い回し | 背景：`apps/web/public/planets/home-set/saturn-p.webp`（使い回し）<br>キャラ／物：`apps/web/public/planets/home-objects/saturn-ride.webp`（使い回し） |
| C3 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し） |
| C4 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し） |
| C5 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-think.webp`（使い回し） |
| C6 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し） |
| C7 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/sushi-sapon.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/sushi-kani.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/sushi-ebi.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/sushi-shari.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/sushi-gari.webp`（使い回し） |
| C8 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-shock.webp`（使い回し） |
| C9 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-talk.webp`（使い回し） |
| C10 | D04-S003 | デモ | 背景：`apps/web/public/planets/home-set/saturn-p.webp`（使い回し）<br>不足：`推しのコロリン9個（スシモン7・たこ焼き兄妹）の姿。今は仮で自分のコロリンを並べた`（仮（新しい絵が必要）） |
| C11 | D04-S003 | デモ | 背景：`apps/web/public/planets/home-set/saturn-p.webp`（使い回し） |
| C12 | D04-S003 | デモ | 画面：`土星のサイファー`（デモ（本番の画面を使う）） |
| C13 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-think.webp`（使い回し） |
| C14 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-a.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/planets/home-objects/saturn-ride.webp`（使い回し） |
| C15 | D04-S003 | デモ | 画面：`土星レースのスタート（RaceView）`（デモ（本番の画面を使う）） |
| C16 | D04-S003 | デモ | 画面：`土星レース（RaceView）`（デモ（本番の画面を使う））<br>台詞：`カットインの帯（AnimeCutIn）`（デモ（本番の部品を使う）） |
| C17 | D04-S003 | デモ | 画面：`土星レース（RaceView）`（デモ（本番の画面を使う））<br>台詞：`カットインの帯（AnimeCutIn）`（デモ（本番の部品を使う））<br>演出：`上空ボタンのスポットライト`（デモ（メモの数値どおりに組む）） |
| C18 | D04-S003 | デモ | 画面：`上空ジャンプの空の地図（SkyJump）`（デモ（本番の画面を使う））<br>台詞：`カットインの帯（AnimeCutIn）`（デモ（本番の部品を使う）） |
| C19 | D04-S003 | デモ | 画面：`上空ジャンプの着地後のレース（SkyJump→RaceView）`（デモ（本番の画面を使う））<br>不足：`広場ごとの空と道ばた（今は仮で土星レースの別の空）`（仮（新しい絵が必要）） |
| C20 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-eve.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-talk.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/planets/home-objects/saturn-ride.webp`（使い回し） |
| C21 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-eve.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し）<br>キャラ／物：`apps/web/public/planets/home-objects/saturn-ride.webp`（使い回し） |
| C22 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-eve.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-joy.webp`（使い回し）<br>キャラ／物：`apps/web/public/planets/home-objects/saturn-ride.webp`（使い回し） |
| C23 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-eve.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/talk/bati/stand.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-talk.webp`（使い回し） |
| C24 | D04-S003 | 本番カット | 背景：`design/mv-art/out/appsb/saturn-talk-eve.jpg`（本番カット（新規））<br>キャラ／物：`apps/web/public/onboarding/takoyaki-brother.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/takoyaki-sister.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-talk.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/unchi-pinpon.webp`（使い回し） |
| C25 | D04-S003 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う）） |
| C26 | D04-S003 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う）） |
| C27 | D04-S003 | デモ | 画面：`右下の{bati}のワープの演出`（デモ（本番の画面を使う）） |
| C28 | D04-S003 | 使い回し | 背景：`apps/web/public/talk/moon/temple-hall.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-joy.webp`（使い回し） |
| C29 | D04-S004 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う））<br>キャラ／物：`apps/web/public/talk/bati/stand.webp`（使い回し） |
| C30 | D04-S004 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う）） |
| C31 | D04-S004 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う）） |
| C32 | D04-S004 | デモ | 画面：`{bati}とのチャット`（デモ（本番の画面を使う）） |
| C33 | D04-S007 | 使い回し | 背景：`apps/web/public/talk/moon/temple-hall.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/obolon.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-talk.webp`（使い回し） |
| C34 | D04-S007 | 使い回し | 背景：`apps/web/public/talk/moon/temple-hall.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/obolon.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-think.webp`（使い回し）<br>不足：`Oboloカードの絵柄`（仮（新しい絵が必要）） |
| C35 | D04-S007 | 使い回し | 背景：`apps/web/public/talk/moon/temple-hall.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/obolon.webp`（使い回し）<br>キャラ／物：`apps/web/public/onboarding/kimorin-g-smug.webp`（使い回し） |
| C36 | D04-S007 | 使い回し | 背景：`apps/web/public/talk/moon/temple-hall.webp`（使い回し） |
| C37 | D04-S007 | 使い回し | 背景：`apps/web/public/talk/moon/temple-outside.webp`（使い回し）<br>キャラ／物：`apps/web/public/talk/bati/stand.webp`（使い回し） |
