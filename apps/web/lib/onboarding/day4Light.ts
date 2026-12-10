import { learnMagic, SPELLBOOK_SHOWN } from './magics';
import type { Step } from './script';
import { countdown, morning, liftOff, toMoon, chat, toHall, say, set, secondOn } from './days456Kit';
// ───────────────────────────── day 4: Jupiter ─────────────────────────────
export const DAY4_LIGHT: Step[] = [
  // D05-S001 月の朝
  ...morning('D05-S001', 4),
  say('KIMORIN', 'おはようございます、{name}さん。'),
  say('OBOLON', '、、、来たな。今日から、また、新しい星へ行く。'),
  say('OBOLON', '、、、木星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで木星へ' },

  // D05-S002 木星へ／大根カイザー
  ...liftOff('D05-S002'),
  { t: 'still', image: 's/rocket-jupiter' },
  { t: 'se', sound: 'whoosh' },
  { t: 'bgm', track: 'jupiter-mm' },
  { t: 'se', sound: 'arrive' },
  // 到着カット：緑の縞の雲が切れると、見わたすかぎりの大森林。木漏れ日の中を、光の粒が舞う
  { t: 'arrive', image: 's/arr-jupiter-canopy', caption: '木星に着いた' },
  // client 2026-12-03: no talk on arrival or on each tap — straight to the home, to touch (大根カイザー's welcome and tap
  // lines cut; docs/story-import/cut-2026-12-03.md)

  // D05-S005 木星のホーム／蝶の森（推しの蝶は、着いた時から舞っている）
  { t: 'scene', id: 'D05-S005' },
  { t: 'bgm', track: 'jupiter-play' },
  { t: 'homestage', planet: 'jupiter', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '大根カイザーが、推しになった', bond: true },
  // テロップ：タップしてみよう → 蝶を6つタップ（土星と同じ）
  { t: 'homestage', planet: 'jupiter', stage: 'pop', pops: 6 },
  set('f_d05_touched'),
  // client 2026-12-03: 再生ボタンだけが光る → 〔ショータイム〕が始まる（タップした蝶のアートが、次々に舞う）→ ホームに戻る
  { t: 'homestage', planet: 'jupiter', stage: 'play', pops: 6 },
  set('f_d05_showtime'),
  // テロップ：2本の指で、つまんでみよう → 上空 → テロップ：気になる広場をタップしよう → 広場に降りる
  { t: 'homestage', planet: 'jupiter', stage: 'pinch' },
  { t: 'homestage', planet: 'jupiter', stage: 'land' },
  set('f_d05_sky'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……いろんな絵が、ありますね。私も、アートを作ってみたいです。'),
  ...toMoon,

  // D05-S007 {bati}とのチャットで、はじめてのアート
  ...chat('D05-S007'),
  ...learnMagic('art', ['、、、言葉を、、、一枚の絵に、変える魔法だ。']),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'art', // 答えの札：〔きのうのコロリン〕〔写真を見せる〕〔おまかせ〕（マイクで話してもいい）→ one card, 〔作り直す（1回だけ）〕
    lines: [
      { t: 'say', who: 'バティ', text: 'なにを、絵にする？　話してみて！' },
      { t: 'say', who: 'バティ', text: 'きのうのコロリンを、絵にしてもいいよ！' },
      { t: 'say', who: 'バティ', text: 'きのうのコロリン、絵にしちゃおう！' },
      { t: 'say', who: 'バティ', text: 'この写真、どんな絵にする？　話してみて！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、ボクが考えるね！' },
      { t: 'say', who: 'バティ', text: 'マナを、少し使うけど、いい？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、また決まったら、教えてね！' },
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、かたちを。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
      { t: 'say', who: 'バティ', text: '写真は、使えないみたい。' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっと焦げちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。字だけのアートなら、できるよ！' },
    ],
  },
  ...secondOn('木星', 'マイアトリエ', 'アート'),
  // 唱えたスペルが光の文字で浮かんだまま → スペルブックが現れて、アート魔法のページに吸いこまれる（M-R389）
  say('バティ', 'このスペル、いいね！　とっておきたいな、、、'),
  { t: 'se', sound: 'magic' },
  { t: 'spellbook', intro: 'appear' },
  say('OBOLON', '、、、スペルブックだ。{bati}が覚えた魔法と、唱えたスペルは、、、ここに、残る。'),
  { t: 'spellbook', intro: 'pages' },
  { t: 'spellbook', intro: 'absorb' },
  { t: 'caption', text: 'スペルブックを手に入れた' },
  say('バティ', 'もう、3つも覚えたんだ！　また使いたくなったら、「スペルブック出して」って言ってね！'),
  { t: 'spellbook', intro: 'close' },
  set(SPELLBOOK_SHOWN),
  set('f_spellbook'),
  // はじめてのアートは、飛ばし先を選ばず、ひとりでに木星へ：アートの中から、{name}を小さくした蝶が生まれ、画面の上へ
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d05_art', cases: { none: 'd5-noflight' }, otherwise: 'd5-flight' },
  { t: 'label', id: 'd5-flight' },
  say('バティ', 'じゃあ、木星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-butterfly' }, // the first work flying off to 木星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、木星へ、飛んだな。'),
  { t: 'label', id: 'd5-noflight' },

  // D05-S009 明日は、水星
  ...toHall('D05-S009'),
  say('OBOLON', '、、、飛ばしたアートを見たくなったら、いつでも木星に行け。{name}の木も、もう、生えている。'),
  say('KIMORIN', '自分の木。……持ち家ですね。'),
  say('OBOLON', '、、、明日は、水星だ。'),
  set('f_d05_done'),
  ...countdown,
];
