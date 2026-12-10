import type { Step } from './script';
import { countdown, morning, liftOff, chat, toHall, say, set, secondOn, learnWith, warpBack } from './days456Kit';
// ───────────────────────────── day 5: Mercury ─────────────────────────────
// story a1c383a6 (P03/c03–c04: M-R431 一日の形, M-R437 フリージーの名乗り, M-R435 KIMORINの曲, M-R445 歌詞の札, M-R456 声のたね)
export const DAY5_LIGHT: Step[] = [
  // D06-S001 月の朝／Bluena／ソング船（{name}とKIMORINに、一つずつ）
  ...morning('D06-S001', 5),
  say('KIMORIN', 'おはようございます、{name}さん。'),
  say('OBOLON', '、、、来たな。その前に、、、'),
  // 光の柱から、丸いものが二つ、ふわりと降りてくる。一つは{name}の前に、一つはKIMORINの前に
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' },
  { t: 'se', sound: 'sparkle' },
  say('OBOLON', '、、、これを、持っていけ。Bluenaだ。'),
  say('OBOLON', '、、、星で、気に入った物を見つけたら、ここに、しまえ。いつでも、見返せる。'),
  // （作った物がある人）きのうのアートと、土星のコロリンが、小さく浮かんでいる
  { t: 'branch', key: 'd4.f_d05_art', cases: { none: 'd6-bluena-empty' }, otherwise: 'd6-bluena-made' },
  { t: 'label', id: 'd6-bluena-made' },
  say('OBOLON', '、、、{name}が作った物も、もう、入っている。'),
  { t: 'label', id: 'd6-bluena-empty' },
  { t: 'caption', text: 'Bluenaを手に入れた' },
  set('f_bluena'),
  { t: 'still', image: 's/moon-hall', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……宇宙の、押し入れですね。'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、今日行く惑星は、ソング船が浮かぶ、水星だ。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'ソング船？'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、説明するより、見た方が早い。よし、ロケットに乗れ。'),
  { t: 'action', label: 'ロケットで水星へ' },

  // D06-S002 水星へ／冷蔵庫のフリージー（M-R437：名乗り → KIMORINが煽る）
  ...liftOff('D06-S002'),
  { t: 'still', image: 's/rocket-mercury' }, // ロケットの中から、窓の外に、水星が近づいてくる
  { t: 'se', sound: 'arrive' },
  { t: 'bgm', track: 'mercury' },
  // 到着カット：夜の海。オーロラと大きな満月、両岸の遠くに光るおとぎ話の城
  { t: 'arrive', image: 's/arr-mercury-sea', caption: '水星に着いた' },
  { t: 'sprite', image: 'freezy' },
  say('フリージー', '音楽の星、水星へようこそ。'),
  say('フリージー', '俺の名前は、フリージーだ。'),
  // KIMORINが、フリージーの顔に、めちゃくちゃ近くまで顔を寄せる。煽り顔
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'で？　推してほしいんですか？', { shot: 'punch' }),
  { t: 'sprite', image: 'freezy' },
  say('フリージー', 'あ、ああ……推してくれるなら、うれしい。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'うれしいでちゅね？　この天才のKIMORIN様に、推していただけて！　さぞかし、うれしいでちゅよねー？'),
  { t: 'sprite', image: 'freezy' },
  say('フリージー', '、、、、、、。'),
  { t: 'sprite', image: null },

  // D06-S005 水星のホーム／ソング船の海（M-R431：木星と同じ一日の形。誘導は弱め）
  { t: 'scene', id: 'D06-S005' },
  { t: 'bgm', track: 'mercury-play' },
  { t: 'homestage', planet: 'mercury', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'フリージーが、推しになった', bond: true },
  { t: 'sprite', image: 'freezy' },
  say('フリージー', '見てみろ。ホームに、ダチや推しの、ソング船が来ている。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'まさか、これも、触ったら、、、'),
  { t: 'sprite', image: null },
  // フリージーの船が光って、タップをうながす → 再生の画面
  { t: 'homestage', planet: 'mercury', stage: 'pop', pops: 1 },
  set('f_d06_touched'),
  // 〔Bluenaにしまう〕：押すまで先へ進まない（{name}がはじめて自分で使う所）
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'この曲、とっておきたいですね。……そうだ、朝もらった、Bluenaです。'),
  { t: 'sprite', image: null },
  { t: 'action', label: 'Bluenaにしまう' },
  { t: 'se', sound: 'sparkle' },
  set('f_d06_bluena_save'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'これで、いつでも聴けますね。'),
  { t: 'sprite', image: null },
  // ほかの船も：3つタップするまで、先へ進まない
  { t: 'homestage', planet: 'mercury', stage: 'pop', pops: 2 },
  { t: 'sprite', image: 'freezy' },
  say('フリージー', 'そこのビーチチェアに座ったら、ショータイムだ。'),
  { t: 'sprite', image: null },
  // ショータイム（船のパレード）→ 作品が3つ出たら
  { t: 'homestage', planet: 'mercury', stage: 'seat', pops: 3 },
  set('f_d06_showtime'),
  say('フリージー', '水星クルーズだ。', { play: true }),
  // 水星の旅の画面（ランタンの小舟。今の島めぐり）→ 曲を集めよう 0/2 → 上空ボタン（光の輪だけ）
  { t: 'homestage', planet: 'mercury', stage: 'race', pops: 2, count: '曲を集めよう' },
  set('f_d06_flight'),
  { t: 'homestage', planet: 'mercury', stage: 'skybtn' },
  { t: 'homestage', planet: 'mercury', stage: 'raceland', pops: 2, count: '曲を集めよう' },
  set('f_d06_sky'),
  // 夕方の水星のホーム（会話の画面）→ {bati}のワープで、一瞬で月の神殿へ（M-R422）
  ...warpBack('s/bg-mercury-a-1', say('KIMORIN', '……いろんな歌が、ありますね。私も、歌ってみたくなりました。')),

  // D06-S006 {bati}とのチャットで、はじめての曲
  ...chat('D06-S006'),
  ...learnWith('song', say('OBOLON', '、、、言葉を、、、一曲の歌に、変える魔法だ。')),
  say('バティ', 'よし、曲を作ろう！'),
  say('バティ', 'きのうのアート、歌にしちゃおう！'),
  // 声のたねを〔あとで〕にした人だけ（d3.f_voice_seed = later）：もう一度だけ誘う（M-R456）
  { t: 'branch', key: 'd3.f_voice_seed', cases: { later: 'd6-seed-ask' }, otherwise: 'd6-seed-end' },
  { t: 'label', id: 'd6-seed-ask' },
  say('バティ', '声のたね、いま、作っておく？　いつか、{name}の声で、歌えるようになるよ！'),
  { t: 'choice', key: 'f_d06_seed_ask', options: [{ label: '声のたねを作る', goto: 'd6-seed' }, { label: 'あとで', goto: 'd6-seed-end' }] },
  { t: 'label', id: 'd6-seed' },
  { t: 'bgm', track: null, fade: 0.4 },
  // 作る時は、土星と同じ流れ（the same cards and lines: lib/onboarding/voiceSeed — not repeated here）
  { t: 'voiceseed', key: 'f_voice_seed' },
  { t: 'bgm', track: 'moon' },
  { t: 'label', id: 'd6-seed-end' },
  {
    t: 'atelier',
    autoFirst: true,
    // ジャケットは4日目のアート（〔ほかのアートにする〕）→ 〈{food}〉（金）→ 3つの問い（緑の歌詞の札）→ 曲調（ピンク）→ 飾り（白）→ 錬成陣
    kind: 'song',
    lines: [
      { t: 'say', who: 'バティ', text: 'なんで、{food}が好きなの？' },
      { t: 'say', who: 'バティ', text: '{food}を食べると、どんな気分になる？' },
      { t: 'say', who: 'バティ', text: '{name}は、どんな音楽が好き？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、曲のスペルは、こんな感じになるね！' },
      { t: 'say', who: 'バティ', text: 'よし、ソング魔法、唱えちゃおう！　指で、まるを描いて！　錬成陣が、発動するよ！' },
      { t: 'say', who: 'バティ', text: 'スペルは、ここに残しておくね！' },
      { t: 'say', who: 'バティ', text: '〈{food}〉〈……〉〈……〉——ここに、ふしを。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？' },
      { t: 'say', who: 'バティ', text: '錬成陣、ちょっと凍っちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。歌詞は、とっておくね！' },
    ],
  },
  ...secondOn('水星', 'マイアイランド', '曲'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d06_song', cases: { none: 'd6-noflight' }, otherwise: 'd6-flight' },
  { t: 'label', id: 'd6-flight' },
  // はじめての曲は、ひとりでに水星へ：帆にアートをつけた船になり、甲板で小さな{name}が DJ をしながら、画面の上へ
  say('バティ', 'できた！　水星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-ship' }, // the first work flying off to 水星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、水星へ、飛んだな。'),
  { t: 'label', id: 'd6-noflight' },

  // D06-S008 明日は、火星（M-R435：KIMORINが、自分で作った曲をプレゼントする）
  ...toHall('D06-S008'),
  { t: 'sprite', image: 'obolon' },
  { t: 'branch', key: 'f_d06_song', cases: { none: 'd6-nosong' }, otherwise: 'd6-song' },
  { t: 'label', id: 'd6-nosong' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd6-song' },
  say('OBOLON', '、、、Bluenaにしまった物は、、、ダチに、送ることも、できる。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '{name}さん。水星で、とてもいい曲を見つけたので、プレゼントします。'),
  // KIMORINの手から、小さなソング船が一隻、{name}の前に浮かぶ（3日目のKIMORINのコロリンと同じ見せ方）
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'spark', image: 's/fly-ship' },
  { t: 'caption', text: 'KIMORINから、曲が届いた' },
  { t: 'action', label: 'タップしてみよう' },
  // 帆が開いて、KIMORINの曲が流れる（約30秒。曲は依頼主が作る：M-R447）。曲は、そのままBluenaにしまわれる
  set('f_d06_kimorin_song'),
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、、、、'),
  say('OBOLON', '、、、明日は、また、別の惑星へ行く。'),
  // うんちピンポンくんと一緒に、お布団に入って、スタンバイしている
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  say('KIMORIN', 'はい！　寝ます！　寝ればいいんでしょ？'),
  set('f_d06_done'),
  ...countdown,
];
