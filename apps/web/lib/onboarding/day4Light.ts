import { SPELLBOOK_SHOWN } from './magics';
import type { Step } from './script';
import { countdown, morning, liftOff, chat, toHall, say, set, secondOn, learnWith, warpBack } from './days456Kit';
// ───────────────────────────── day 4: Jupiter ─────────────────────────────
// story a1c383a6 (P03/c01–c02: M-R428 名乗り, M-R429 一日の形, M-R442 スペル, M-R454 錬成陣, M-R427 Oboloカード)
export const DAY4_LIGHT: Step[] = [
  // D05-S001 月の朝
  ...morning('D05-S001', 4),
  say('KIMORIN', 'おはようございます、{name}さん。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、アート蝶が集まる、木星だ。'),
  say('KIMORIN', 'アート蝶？'),
  say('OBOLON', '、、、説明するより、見た方が早い。よし、ロケットに乗れ。'),
  { t: 'action', label: 'ロケットで木星へ' },

  // D05-S002 木星へ／大根カイザー（M-R428：名乗りだけ戻した）
  ...liftOff('D05-S002'),
  { t: 'still', image: 's/rocket-jupiter' },
  { t: 'se', sound: 'whoosh' },
  { t: 'bgm', track: 'jupiter-mm' },
  { t: 'se', sound: 'arrive' },
  // 到着カット：緑の縞の雲が切れると、見わたすかぎりの大森林。木漏れ日の中を、光の粒が舞う
  { t: 'arrive', image: 's/arr-jupiter-canopy', caption: '木星に着いた' },
  // 森の中のひらけた所に降りると、大根カイザーが待っている（話している人だけを大きく）
  { t: 'sprite', image: 'daikon-kaiser' },
  say('大根カイザー', 'アートの星、木星へようこそ。'),
  say('大根カイザー', '私の名前は、大根カイザーだ。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '私は、発明家のKIMORINです。'),
  { t: 'sprite', image: 'daikon-kaiser' },
  say('大根カイザー', '会えたのも、何かの縁だ。よかったら、私のことを推してくれ。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'わかりました。バレない仕組みらしいので、後で外しておきます。'),
  { t: 'sprite', image: 'daikon-kaiser' },
  say('大根カイザー', '、、、、、。'),
  { t: 'sprite', image: null },

  // D05-S005 木星のホーム／蝶の森（M-R429：土星と同じ形の、物語の中だけの流れ）
  { t: 'scene', id: 'D05-S005' },
  { t: 'bgm', track: 'jupiter-play' },
  { t: 'homestage', planet: 'jupiter', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '大根カイザーが、推しになった', bond: true },
  { t: 'sprite', image: 'daikon-kaiser' },
  say('大根カイザー', '見てみろ。ホームに、ダチや推しの、アート蝶がいる。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'まさか、これ、触ったら、、、'),
  { t: 'sprite', image: null },
  // テロップ：タップしてみよう → 蝶を4つタップ
  { t: 'homestage', planet: 'jupiter', stage: 'pop', pops: 4 },
  set('f_d05_touched'),
  // ほかの蝶は押せなくなり、左手前の席（ソファー）が光る
  { t: 'sprite', image: 'daikon-kaiser' },
  say('大根カイザー', 'ここのソファーに座ったら、ショータイムが始まる。'),
  { t: 'sprite', image: null },
  // ショータイム（パーティー）：ダチや推しの蝶が、アートを持って次々にやってくる → アートが4つ出たら
  { t: 'homestage', planet: 'jupiter', stage: 'seat', pops: 4 },
  set('f_d05_showtime'),
  say('大根カイザー', 'ダチや推し以外のアートも、見に行くぜ。', { play: true }),
  say('大根カイザー', '木星フライトだ。', { play: true }),
  // 木星の旅の画面（プロペラ機で空から森へ。網で、アートを運ぶ蝶をつかまえる）→ 3つつかまえると、上空のボタン
  { t: 'homestage', planet: 'jupiter', stage: 'race', pops: 3, count: '蝶をつかまえよう' },
  set('f_d05_flight'),
  say('大根カイザー', '上空に、飛ぶぜ。', { play: true }),
  say('大根カイザー', '上空ボタンを、押せ。', { play: true }),
  { t: 'homestage', planet: 'jupiter', stage: 'skybtn', nudge: { t: 'say', who: '大根カイザー', text: 'ボタンを、押せ！' } },
  say('大根カイザー', '気になる大陸に、降りるんだぜ。', { play: true }),
  // テロップ：大陸を選ぼう → 降りて、蝶をつかまえよう 0/3 → ブラックアウト
  { t: 'homestage', planet: 'jupiter', stage: 'raceland', pops: 3, count: '蝶をつかまえよう' },
  set('f_d05_sky'),
  // 夕方の木星のホーム（会話の画面）→ {bati}のワープで、一瞬で月の神殿へ（M-R422）
  ...warpBack('s/bg-jupiter-a-1', say('KIMORIN', '……いろんな絵が、ありますね。私も、アートを作ってみたいです。')),

  // D05-S007 {bati}とのチャットで、はじめてのアート
  ...chat('D05-S007'),
  ...learnWith('art', say('OBOLON', '、、、言葉を、、、一枚の絵に、変える魔法だ。')),
  {
    t: 'atelier',
    autoFirst: true,
    // M-R442: 〈{name}〉〈{food}〉（金）から始まる → ポーズ・構図（青）→ タッチ（ピンク）→ 飾り（白）→ 錬成陣（M-R454）
    kind: 'art',
    lines: [
      { t: 'say', who: 'バティ', text: 'よし、アートを作ろう！' },
      { t: 'say', who: 'バティ', text: '{name}の好きな食べ物、{food}を、アートにしよう！' },
      { t: 'say', who: 'バティ', text: 'どんな感じにしたい？　持ってる感じ？　食べてる感じ？　それとも、調理してる感じ？' },
      { t: 'say', who: 'バティ', text: 'どんな感じのタッチにする？' },
      { t: 'say', who: 'バティ', text: 'これが、スペル！　スペルの組み合わせで、できるアートが、変わるよ！' },
      { t: 'say', who: 'バティ', text: 'よし。このスペルで、作っちゃおう！　指で、まるを描いて！　錬成陣が、発動するよ！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、また決まったら、教えてね！' },
      { t: 'say', who: 'バティ', text: '〈{name}〉〈{food}〉〈……〉〈……〉——ここに、かたちを。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？' },
      { t: 'say', who: 'バティ', text: '錬成陣、ちょっと焦げちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。字だけのアートなら、できるよ！' },
    ],
  },
  ...secondOn('木星', 'マイアトリエ', 'アート'),
  // OBOLON が、スペルブックを手渡す（M-R442：〔書きこむ〕で保存。自動保存はやめた）
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、そうだ。{name}に、渡したい物がある。'),
  say('OBOLON', '、、、受け取れ。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'magic' },
  // 光の柱から、古い革表紙の分厚い本が、ゆっくり降りてくる。1ページ目『サーチ魔法』、2ページ目『ボイス魔法』、3ページ目『アート魔法』
  { t: 'spellbook', intro: 'appear', giver: 'obolon' },
  { t: 'spellbook', intro: 'pages' },
  { t: 'caption', text: 'スペルブックを手に入れた' },
  set(SPELLBOOK_SHOWN),
  set('f_spellbook'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、気に入ったスペルがあれば、ここに、書きこんでおけ。'),
  { t: 'sprite', image: null },
  say('バティ', 'このスペル、いいね！　書きこもう！'),
  // ボタン：〔書きこむ〕 → 光の札が一枚ずつ、アート魔法のページに飛びこみ、色ごとの金の文字になる
  { t: 'action', label: '書きこむ' },
  { t: 'spellbook', intro: 'absorb' },
  say('バティ', 'また使いたくなったら、「スペルブック出して」って言ってね！'),
  { t: 'spellbook', intro: 'close' },
  // はじめてのアートは、飛ばし先を選ばず、ひとりでに木星へ：アートの中から、{name}を小さくした蝶が生まれ、画面の上へ
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d05_art', cases: { none: 'd5-noflight' }, otherwise: 'd5-flight' },
  { t: 'label', id: 'd5-flight' },
  say('バティ', 'じゃあ、木星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-butterfly' }, // the first work flying off to 木星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、木星へ、飛んだな。'),
  { t: 'label', id: 'd5-noflight' },

  // D05-S009 明日は、水星／Oboloカード（M-R427：3日目から移した）
  ...toHall('D05-S009'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '森の蝶に、ダチの顔が、ありましたね。……ダチを増やしたい時は、どうすればいいんですか？'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、周りに、obolo を始めた者がいるなら、Obolo カードで、ダチになれる。'),
  // {name}のOboloカードが、ふわりと出る（小さくて、シンプルな、魔法のカード）。タップすると、すっとしまわれる
  { t: 'sprite', image: null },
  { t: 'obolocard', small: true },
  set('f_obolo_card_seen'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、ダチが作った物は、、、明日から行く星にも、並ぶ。'),
  // 「招待してきた母」：KIMORINをアプリに招待した、KIMORINの母（{inviter}ではない）
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'なるほど。でも、私の周りには、招待してきた母くらいしか、いないと思います。'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、明日は、水星だ。'),
  set('f_d05_done'),
  ...countdown,
];
