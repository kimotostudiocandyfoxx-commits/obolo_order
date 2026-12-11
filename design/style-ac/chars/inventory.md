# 物語のキャラの絵（いま使っているもの）と、AC の画風で作り直す部品

2026-12-11。依頼主「新しい絵のタッチで全部の背景・キャラを作り直す」。見た目は design/style-ac/charref（OK 済み）のまま、絵のタッチだけ AC に。
数字は、いまの日ごとの台本（apps/web/lib/onboarding/*.ts の sprite）で使われている回数。

角度：いまの舞台の向きは「正面・斜め（q3）・横（side）・後ろ（back）」。斜めと横は左向きに描いて、右向きは左右反転（lib/story/views.json）。
背景のアングル（話す人ごとに切りかえ）の担当と同じ id を使う：kimorin-sun / obolon / monban / takoyaki-brother / takoyaki-sister / kaiser1 / freezy / hipokin / unchi-pinpon / bossg / mikie / misako / crocopatra / onimonk / sushi-* / mii。

| id（絵の名前） | 名前 | 使用回数 | いまある部品 | AC で作る部品 | 作り方 |
|---|---|---|---|---|---|
| kimorin-sun（kimorin-xs-*） | KIMORIN（赤いローブ・サングラス） | 184 | 立ち絵＋表情9（talk・lecture・joy・point・shock・smug・tears・think・blush）、それぞれ 体・尾羽・口の層。向き q3・side・back・up | 立ち絵＋表情9 × 3枚（絵・口あけ・尾羽なし）＝30。向き3 | scripts/kimorin/make-queue-ac.py → build.py |
| obolon / obolon-pit | OBOLON | 79 | 1枚（＋後ろ） | 新しい金のコロナの1枚（charref）、後ろ | 1枚を切り抜くだけ |
| @bati / @bati2 | バティ | 62 | ユーザーごとに生まれる絵 | なし（誕生のしくみは別の作業で AC 化ずみ） | — |
| takoyaki-brother / -sister | たこ焼きブラザー・シスター | 24 / 18 | 立ち絵＋表情3（talk・joy・shock）＋口の層、向き3 | 表情3 × 2枚（絵・口あけ）＋立ち絵、向き3 | sprite-layers.py |
| unchi-pinpon | うんちピンポンくん | 16 | 同上 | 同上 | 同上 |
| hipokin / freezy / kaiser1 | ヒポキン・フリージー・大根カイザー | 11 / 11 / 10 | 同上 | 同上 | 同上 |
| bossg | ボスG | 11 | 1枚＋向き3 | 1枚＋向き3 | 切り抜き |
| monban | MONBAN | 10 | 立ち絵＋しぐさ4（talk・point・arms・stop）＋アップ＋後光、後ろ | 同じ数 | scripts/cast/build.py |
| mikie | MIKIE☆DRILL | 9 | 1枚＋向き3 | 1枚＋向き3 | 切り抜き |
| crocopatra / onimonk | クロコパトラ・オニモンク | 7 / 5 | 1枚 | 1枚 | 切り抜き |
| longg / hatg | ロングG・ハットG | 3 / 3 | 1枚 | 1枚 | 切り抜き |
| sushi-*（7体） | すしモン | 各2 | 1枚ずつ | 1枚ずつ | 切り抜き |
| misako / mii | MISAKO☆・ミーちゃん | 物語のみ | 1枚 | 1枚 | 切り抜き |

使っていないので作らないもの：KIMORIN の白衣（kimorin-i / -iu）、kimorin-n / -g / -1〜8 / dragon（どの日の台本にも出てこない）。
