# ショーモードのビート：モデルの聞き比べ（試作 2026-12-07）

ビートはこちらで考えて作る（依頼 2026-12-07）。若い人向けにモダンで速く、DJアプリらしくダンスミュージック中心、トランス多め。モードごとに雰囲気を分け、最終的には1モード10〜20曲を入れかえで流す。

## 使えるモデル（Runware の資料で確認）

| モデル | Runware の ID | 歌なし | テンポ指定 | 長さ | 実際の値段（1曲） |
|---|---|---|---|---|---|
| ACE-Step v1.5 XL SFT | `runware:ace-step@v1.5-xl-sft` | 歌詞 `[instrumental]`＋除外プロンプト | `settings.bpm`・`keyScale`・`timeSignature` で指定できる | 30〜300秒を指定 | $0.009（75秒・50ステップ）≒1.4円 |
| Lyria 3 Pro（※「3.5」はなく、Runware 上は 3 Pro と 3 Clip） | `google:lyria@3-pro` | プロンプトで指定 | プロンプトで指定（パラメータなし） | 最大184秒、プロンプトで目安 | $0.08 ≒12.4円 |
| MiniMax Music 2.6 | `minimax:music@2.6` | `settings.instrumental: true`（歌詞と同時指定は不可） | 指定できない | 指定できない（今回は約3.5〜4.7分） | $0.15 ≒23.3円 |

値段は `includeCost` で返ってきた実額（1ドル=155円で換算）。

## 商用利用（Runware の利用規約 https://runware.ai/terms より）

- "As between you and Runware, you own your Outputs (the images, media, or other content generated through the Services based on your inputs …)."
- "Runware asserts no ownership of, and claims no intellectual property rights in, your Outputs."
- "For Partner Models, Runware has obtained rights from the model owner that permit you to use Outputs generated using those Partner Models for commercial purposes … You do not need to separately obtain a licence from or verify the licence with the model owner for such commercial use of Outputs from Partner Models."
- "You may use the Services for lawful commercial purposes, including generating Outputs for commercial use, except you may not: … (iii) misrepresent the origin of Outputs …"
- 注意：AI が作った音は著作権で守られない場合がある、と規約にある（"may not meet the requirements for human authorship necessary for copyright protection"）。また Runware は生成した音声に AI 生成の印（C2PA と見えない透かし）を付ける（Content Marking）。
- 各モデルのページに個別のライセンス表記はなかった。ACE-Step はオープンなモデル、Lyria（Google）と MiniMax は Partner Models にあたる。

## モードごとの曲の方向（案）

| モード | テンポ | 雰囲気 |
|---|---|---|
| アゲアゲ | 140〜150 | アップリフティング／ハードトランス＋EDM のドロップ |
| ラッパー | 140（ハーフタイム） | トラップ／ドリル＋暗いトランスのパッド |
| エモ | 160〜174 | 切ないメロディのトランス×ドラムンベース（スーパーソウ） |
| チル | 120〜126 | メロディアスなハウス／プログレッシブトランス |
| レース | 145〜150 | 疾走感のあるサイケトランス（アシッド） |
| 木星・そらをとぶ | 128〜132 | 明るいメロディックトランス／フューチャーベース |
| 木星・大樹をのぼる | 136〜140 | だんだん盛り上がる感動系トランス |

すべて歌なし、イントロ4小節以内、くり返しても切れ目が目立たない作り、音量をそろえる。

## 試作の結果（アゲアゲ・ラッパー・レース）

MiniMax のラッパーは予算（100円）を超えるので作っていない。テンポは自動測定の概算（±3 BPM ほど）。

| # | モデル | モード | テンポ | 音量 (LUFS) | ピーク (dBTP) | 帯域 99% | 長さ | 値段 |
|---|---|---|---|---|---|---|---|---|
| 1 | ACE-Step | アゲアゲ | 約144 | −22.9 | −10.7 | 16.5 kHz | 75秒 | 1.4円 |
| 2 | Lyria 3 Pro | アゲアゲ | 約144 | −13.0 | +0.4 | 17.0 kHz | 73秒 | 12.4円 |
| 3 | MiniMax | アゲアゲ | 約178（指定不可） | −12.0 | +1.6 | 17.5 kHz | 207秒 | 23.3円 |
| 4 | ACE-Step | ラッパー | 約144 | −23.0 | −7.1 | 13.8 kHz | 75秒 | 1.4円 |
| 5 | Lyria 3 Pro | ラッパー | 約144 | −14.3 | +0.1 | 15.9 kHz | 72秒 | 12.4円 |
| 6 | ACE-Step | レース | 約152 | −23.0 | −11.2 | 17.1 kHz | 75秒 | 1.4円 |
| 7 | Lyria 3 Pro | レース | 約152 | −13.7 | −0.2 | 13.4 kHz | 72秒 | 12.4円 |
| 8 | MiniMax | レース | 約215（指定不可） | −11.0 | +0.8 | 15.9 kHz | 281秒 | 23.3円 |

- 歌声らしい成分はどれもほぼなし（歌なしの指定は効いている）。
- ACE-Step は音が小さめ（−23 LUFS）だが、あとで音量をそろえれば問題ない。テンポとキーを数字で指定できるので、ビートに声を合わせるこのアプリにはいちばん扱いやすい。
- Lyria と MiniMax は最初から市販曲くらいの大きさで、ピークが 0 dB を少し超える（使うときに少し下げる）。
- MiniMax はテンポも長さも指定できず、1曲が長くて高い。くり返し用のビートには向きにくい。
- 合計の費用：約87.9円（上限100円以内）。

## おすすめ（耳で聞いて決める前の、数字から見た意見）

1. 量産の本命は **ACE-Step v1.5 XL SFT**：1曲1.4円なので、1モード20曲でも約28円。テンポとキーを指定でき、ビートに合わせるしくみと相性がいい。
2. 音の華やかさで ACE-Step が物足りなければ、**Lyria 3 Pro** を「目玉の曲」だけに混ぜる（1曲12.4円）。
3. MiniMax はテンポ指定ができず高いので、ビート用には使わない。

最終的な決定は聞き比べのあと。聞き比べ用：`scratchpad/beat-pilot.mp3`（ピッのあとに約20秒ずつ、順番は `beat-pilot.txt`）。

## 作り方（再現）

- 生成：`.github/workflows/beat-pilot.yml`（手動実行、`max_yen` で上限）→ `scripts/show-modes/beat-pilot.mjs` → `design/beats/pilot/<モデル>__<モード>/track.mp3`、費用は `ledger.json`。
- 測定と聞き比べ：`python3 scripts/show-modes/beat-measure.py design/beats/pilot <reel.mp3> <list.txt>` → `measure.json`。
- メモ：この作業環境からは Runware のキーが通らなかった（401）ので、生成は GitHub の workflow で行った。
