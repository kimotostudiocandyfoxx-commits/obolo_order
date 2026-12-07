# 効果音のライセンス（Sound effect licences）

アプリで使っている録音済みの効果音の出どころとライセンスです。どれも **CC0（パブリックドメイン）** で、商用利用OK・クレジット表記は不要です（Kenney のライセンス文: "You may use these assets in personal and commercial projects. Credit … would be nice but is not mandatory."）。
取得日: 2026-12-07。加工: 先頭の無音を削除、ラウドネスを調整（ワンショット −15〜−16 LUFS / 短い音はピーク −3 dBFS、エンジン音は −26 LUFS + ローパス）、モノラル MP3 に変換。

| アプリ内のファイル | 元のファイル | パック（ページ） | 作者 | ライセンス |
|---|---|---|---|---|
| apps/web/public/sfx/ui/tap.mp3 | select_002.ogg | Interface Sounds — https://kenney.nl/assets/interface-sounds | Kenney (kenney.nl) | CC0 1.0 |
| apps/web/public/sfx/ui/pop.mp3 | drop_002.ogg | Interface Sounds — https://kenney.nl/assets/interface-sounds | Kenney | CC0 1.0 |
| apps/web/public/sfx/transition/riser.mp3 | phaserUp3.ogg | Digital Audio — https://kenney.nl/assets/digital-audio | Kenney | CC0 1.0 |
| apps/web/public/sfx/endcard/fanfare-sax.mp3 | Sax jingles/jingles_SAX03.ogg | Music Jingles — https://kenney.nl/assets/music-jingles | Kenney | CC0 1.0 |

## 効果音ラボの音（2026-12-07 から優先して使う）

効果音ラボ（https://soundeffect-lab.info/ ）の利用規約（https://soundeffect-lab.info/agreement/ 、2026-12-07 に確認）より：

> 使用にあたっての報告、リンク、クレジット表記不要（禁止ではなく任意）
> 個人、法人、公的機関問わず無料で使用可能（商用利用無料）
> 再配布禁止 … 効果音を改変して利用することは問題ないが、改変したものを再配布することは禁止
> 効果音ファイルへの直リンク禁止 / AI学習用のデータとして利用することは禁止
> 再配布でないケース 例1）アプリに操作音として効果音を組み込む（音源ファイルむき出しでも可）
> 再配布に該当するケース 例1）効果音を自由に鳴らせるアプリを作る（ポン出しサンプラー的なもの）

アプリの操作音・演出音として組み込むのはOK、クレジット不要。ファイルはアプリの中に置いて（直リンクしない）、音だけを配ること・AI学習には使いません。
**ユーザーが好きなだけ鳴らせる音（応援タップのエアホーンや歓声など）には使いません**（「効果音を自由に鳴らせるアプリ」に当たるおそれがあるため。そこは Pixabay の音のまま）。

加工: 先頭の無音を削除、短く切ってフェードアウト、モノラル、ラウドネスを調整（ワンショット −16〜−17 LUFS、エンジンは −27 LUFS のくり返し）、MP3 160 kbps（エンジンは 128 kbps）。元の音は 44.1/48 kHz・約 194 kbps のステレオで、置き換えた Kenney の音（帯域が 0.5〜6 kHz までしかなかったもの）よりはっきり広い帯域があるものだけを選びました。

| アプリ内のファイル | 効果音ラボの音（タイトル） | ページ | 使いどころ | ライセンス |
|---|---|---|---|---|
| apps/web/public/sfx/lab/sparkle.mp3 | キラッ1 | https://soundeffect-lab.info/sound/anime/ | レースでコロリンを取ったとき・サイファーの応援の節目 | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/power.mp3 | アイテムを入手1 | https://soundeffect-lab.info/sound/anime/ | レースの「ジャスト！」 | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/chime.mp3 | キラッ2 | https://soundeffect-lab.info/sound/anime/ | レースの輪のゲート | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/fanfare.mp3 | ジャジャーン | https://soundeffect-lab.info/sound/anime/ | 終わりのカード | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/whoosh.mp3 | 超高速ダッシュ | https://soundeffect-lab.info/sound/anime/ | ワープ | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/confirm.mp3 | 決定ボタンを押す44 | https://soundeffect-lab.info/sound/button/ | 決定の音・ビートの頭でゲートをくぐったとき | 効果音ラボ 利用規約 |
| apps/web/public/sfx/lab/engine-loop.mp3 | 車のアイドリング（12〜19 秒をつないだ 5 秒のくり返し） | https://soundeffect-lab.info/sound/machine/machine2.html | レースのカートのエンジン音 | 効果音ラボ 利用規約 |

置き換えて消した Kenney の音: ui/confirm、pickup/sparkle、pickup/power、warp/whoosh、race/engine-loop、endcard/fanfare。

## Pixabay の音（土星のサイファー）

ユーザーが pixabay.com から手でダウンロードして送ってくれた音です（元ファイルは design/sfx-src/pixabay/）。**Pixabay Content License**: 商用利用OK・クレジット表記は不要。受け取り日: 2026-12-07。加工: 先頭の無音を削除、長さを短く切ってフェードアウト、ラウドネスを調整（エアホーン −14 LUFS / 観客 −16〜−17 LUFS）、MP3 に変換（エアホーンはモノラル、観客はステレオ）。

| アプリ内のファイル | 元のファイル | Pixabay の音（作者 "タイトル" ID） | 使いどころ | ライセンス |
|---|---|---|---|---|
| apps/web/public/sfx/cypher/horn-a.mp3 | airhorn-dj-39405.mp3 | freesound_community "DJ airhorn sound" 39405 | 応援のエアホーン（2つを交互に）・ドロップ | Pixabay Content License |
| apps/web/public/sfx/cypher/horn-b.mp3 | airhorn-273892.mp3 | waitwhatimsignedin "air horn" 273892 | 応援のエアホーン（2つを交互に） | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-cheer.mp3 | crowd-cheer-406646.mp3 | Dragon Studio "crowd cheer" 406646 | 応援の歓声 | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-applause.mp3 | crowd-applause-406644.mp3 | Dragon Studio "crowd cheer and applause" 406644 | 1周の終わりの拍手 | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-swell-a.mp3 | crowd-auditorium-236699.mp3（1.0–4.9 秒） | driken5482 "crowd cheer in school auditorium" 236699 | 応援の歓声（盛り上がり） | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-swell-b.mp3 | crowd-auditorium-236699.mp3（7.9–12.4 秒） | driken5482 "crowd cheer in school auditorium" 236699 | 応援の歓声（盛り上がり） | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-shocked.mp3 | crowd-shocked-352766.mp3 | Universfield "crowd shocked reaction" 352766 | 最後の人の前でビートが止まるとき（「オー！」） | Pixabay Content License |
| apps/web/public/sfx/cypher/crowd-aww.mp3 | crowd-disappointment-352718.mp3 | Universfield "crowd disappointment reaction" 352718 | 順番を飛ばしたとき（たまに、軽く） | Pixabay Content License |

## Mixkit の音（土星のサイファーのDJスクラッチ）

Mixkit の「Sound Effects Free License」（https://mixkit.co/license/#sfxFree 、2026-12-07 に確認）より：

> Items under the Mixkit Sound Effects Free License can be used in your commercial and non-commercial projects for free.
> You are licensed to use the Item to create an End Product that incorporates the Item as well as other things, so that it is larger in scope and different in nature than the Item. … in video games …
> You can't redistribute the Item on its own, as stock, in a tool or template, or with source files. You're also not allowed to claim them as your own or register them on any rights management service.

アプリ（音を組み込んだ、より大きな作品）の中で使うのはOK。クレジット表記は求められていません。音だけを単体で配ること、自分の物だと主張すること、権利管理サービスへの登録はしません。
（Mixkit の一覧の先頭に出る Envato Elements の音は有料なので、使っていません。）

| アプリ内のファイル | Mixkit の音（ID とタイトル） | ページ | 使いどころ | ライセンス |
|---|---|---|---|---|
| apps/web/public/sfx/cypher/scratch-wiki.mp3 | 703 "Vinyl forward and back fast scratch" | https://mixkit.co/free-sound-effects/scratch/ | 人が交代するときのスクラッチ（5つを順番に） | Mixkit Sound Effects Free License |
| apps/web/public/sfx/cypher/scratch-baby.mp3 | 705 "Vinyl forward and back scratch" | https://mixkit.co/free-sound-effects/scratch/ | 同上 | Mixkit Sound Effects Free License |
| apps/web/public/sfx/cypher/scratch-flourish.mp3 | 702 "Record player vinyl scratch" | https://mixkit.co/free-sound-effects/scratch/ | 同上 | Mixkit Sound Effects Free License |
| apps/web/public/sfx/cypher/scratch-swipe.mp3 | 708 "DJ record swipe" | https://mixkit.co/free-sound-effects/scratch/ | 同上 | Mixkit Sound Effects Free License |
| apps/web/public/sfx/cypher/scratch-grit.mp3 | 712 "Vinyl record distorted scratch" | https://mixkit.co/free-sound-effects/scratch/ | 同上 | Mixkit Sound Effects Free License |

どれも前後の無音を切り、いちばん音の詰まった最大 0.42 秒だけを使い（アプリは次の人の 0.3 秒前に鳴らすので、声にかぶらない長さ）、モノラルにして、約 −20 LUFS（控えめ）・ピーク −1 dB 以下にそろえています。

## 使っていない音

- **YouTube から取ったスクラッチ**（送ってもらったもの）: ライセンスが確かめられないため、使っていません。
