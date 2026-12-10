import { learnMagic } from './magics';
import type { Step } from './script';
import { FEAT_READY_KEY } from './atelierReport';
import { countdown, featArrives, morning, liftOff, toMoon, chat, toHall, say, set, secondOn } from './days456Kit';
// ───────────────────────────── day 5: Mercury ─────────────────────────────
export const DAY5_LIGHT: Step[] = [
  // D06-S001 月の朝／Bluena（{name}とKIMORINに、一つずつ）
  ...morning('D06-S001', 5),
  say('KIMORIN', 'おはようございます。今日は、水星ですね。'),
  // 光の柱から、丸いものが二つ、ふわりと降りてくる。一つは{name}の前に、一つはKIMORINの前に
  { t: 'still', image: 's/bluena' },
  { t: 'se', sound: 'sparkle' },
  say('OBOLON', '、、、これを、持っていけ。Bluenaだ。'),
  say('OBOLON', '、、、星で、気に入った物を見つけたら、ここに、しまえ。いつでも、見返せる。月から、ダチに、届けることも、できる。'),
  say('OBOLON', '、、、{name}が作った物も、もう、入っている。'),
  { t: 'caption', text: 'Bluenaを手に入れた' },
  set('f_bluena'),
  { t: 'still', image: 's/moon-hall', fade: 0.6 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', '……宇宙の、押し入れですね。'),
  say('OBOLON', '、、、水星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで水星へ' },

  // D06-S002 水星へ／冷蔵庫のフリージー
  ...liftOff('D06-S002'),
  { t: 'still', image: 's/rocket-over-sea' }, // 雲の下は、見わたすかぎりの青い海
  // client 2026-12-03: no talk on arrival or on each tap (KIMORIN's sea joke, フリージー's welcome and tap lines cut)
  { t: 'still', image: 's/mercury-ice' }, // 海の向こうに、白く光る氷の大陸。ロケットが着陸する
  { t: 'se', sound: 'arrive' },
  { t: 'bgm', track: 'mercury' },
  { t: 'caption', text: '水星に着いた' },

  // D06-S005 水星のホーム／音楽の船の海（推しの船は、もう来ている）
  { t: 'scene', id: 'D06-S005' },
  { t: 'bgm', track: 'mercury-play' },
  { t: 'homestage', planet: 'mercury', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'フリージーが、推しになった', bond: true },
  // テロップ：タップしてみよう → 船が光る。タップすると、その船の歌
  { t: 'homestage', planet: 'mercury', stage: 'pop', pops: 1 },
  set('f_d06_touched'),
  // 〔Bluenaにしまう〕：朝もらったBluenaに、気に入った曲をしまう（KIMORINの一言だけ残す）
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'この曲、とっておきたいですね。……そうだ、朝もらった、Bluenaです。'),
  { t: 'se', sound: 'sparkle' },
  set('f_d06_bluena_save'),
  say('KIMORIN', 'これで、いつでも聴けますね。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'mercury', stage: 'pinch' },
  { t: 'homestage', planet: 'mercury', stage: 'land' },
  set('f_d06_sky'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……私も、自分の声で、歌ってみたくなりました。'),
  ...toMoon,

  // D06-S006 {bati}とのチャットで、はじめての曲
  ...chat('D06-S006'),
  ...learnMagic('song', ['、、、言葉を、、、歌に、変える魔法だ。']),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'song', // ジャケットは4日目のアート（〔ほかのアートにする〕）→ 話す → 曲の種類 → 歌詞の下書き → one card, 〔作り直す（1回だけ）〕
    lines: [
      { t: 'say', who: 'バティ', text: 'きのうのアート、Bluenaに入ってるよ！　あのアートを、曲のジャケットにしよう！' },
      { t: 'say', who: 'バティ', text: '今日あったこと、話してみて！　言葉が、そのまま、歌詞になるよ！' },
      { t: 'say', who: 'バティ', text: 'どんな曲にする？' },
      { t: 'say', who: 'バティ', text: '歌詞は、こんな感じかな！　直したかったら、言ってね！' },
      { t: 'say', who: 'バティ', text: 'マナを、少し使うけど、いい？' },
      { t: 'say', who: 'バティ', text: '歌詞は、ここに残しておくね！' },
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、ふしを。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっと凍っちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。歌詞は、とっておくね！' },
    ],
  },
  ...secondOn('水星', 'マイアイランド', '曲'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d06_song', cases: { none: 'd6-noflight' }, otherwise: 'd6-flight' },
  { t: 'label', id: 'd6-flight' },
  // はじめての曲は、ひとりでに水星へ：帆にアートをつけた船になり、へさきに船長姿の小さな{name}
  say('バティ', 'できた！　水星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-ship' }, // the first work flying off to 水星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、水星へ、飛んだな。'),
  // M-R407 (client 2026-12-04): チャットの画面のはしから、KIMORINが、ひょいと顔を出す — the feat. KIMORIN⭐︎ version
  // (only for a song made: f_d06_song = made). It is made in the background; it comes at D06-S008 or the next morning
  say('KIMORIN', '……その曲、私に、歌わせてもらえませんか。'),
  { t: 'choice', key: 'f_d06_feat_ask', options: [{ label: '歌ってもらう', goto: 'd6-feat-yes' }, { label: 'このままでいい', goto: 'd6-feat-no' }] },
  { t: 'label', id: 'd6-feat-yes' },
  set('f_d06_feat_kimorin', 'asked'),
  { t: 'feat', who: 'kimorin' }, // TODO(mana): no mana for it yet (undecided; the story session proposes none)
  say('KIMORIN', '作詞作曲が、あなた。歌が、私。……フィーチャリング、ですね。'),
  say('バティ', 'KIMORINの歌は、できるまで、ちょっと時間がかかるよ。できたら、届けるね！'),
  { t: 'goto', id: 'd6-noflight' },
  { t: 'label', id: 'd6-feat-no' },
  set('f_d06_feat_kimorin', 'declined'),
  say('KIMORIN', '……そうですか。では、また、いつか。'),
  { t: 'label', id: 'd6-noflight' },

  // D06-S008 明日は、火星
  ...toHall('D06-S008'),
  { t: 'branch', key: 'f_d06_song', cases: { none: 'd6-nosong' }, otherwise: 'd6-song' },
  { t: 'label', id: 'd6-song' },
  say('OBOLON', '、、、飛ばした曲を聴きたくなったら、いつでも水星に行け。{name}の島も、もう、浮かんでいる。'),
  say('KIMORIN', '島まで。……今度は、別荘ですね。'),
  { t: 'goto', id: 'd6-tomorrow' },
  { t: 'label', id: 'd6-nosong' },
  say('OBOLON', '、、、歌詞は、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd6-tomorrow' },
  // M-R407: KIMORIN⭐︎'s version, when it is ready by now (f_d06_feat_ready); otherwise tomorrow morning (D07-S001)
  { t: 'branch', key: FEAT_READY_KEY, cases: { true: 'd6-feat-arrive' }, otherwise: 'd6-feat-later' },
  { t: 'label', id: 'd6-feat-arrive' },
  ...featArrives,
  { t: 'label', id: 'd6-feat-later' },
  say('OBOLON', '、、、明日は、火星だ。'),
  set('f_d06_done'),
  ...countdown,
];
