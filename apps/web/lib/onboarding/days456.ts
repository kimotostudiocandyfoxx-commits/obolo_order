import { KIMORIN_STAR_FLAG } from '../story/kimorinStar';
import { D3_COUNTDOWN } from './day3';
import { learnMagic, SPELLBOOK_SHOWN } from './magics';
import type { ScriptLine, Step } from './script';
import { TOLD } from './workshop';
import { FEAT_READY_KEY } from './atelierReport';

/**
 * M-R407: KIMORIN⭐︎'s version of the day-5 song handed over — 「……できました。」, Bluena glows: the same jacket, one more
 * song, 「feat. KIMORIN⭐︎」 by its title (D06-S008 when ready by then, else D07-S001)
 */
const featArrives: Step[] = [
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……できました。' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'Bluenaに、「feat. KIMORIN⭐︎」の曲が届いた' },
  { t: 'set', key: 'f_d06_feat_arrived', value: 'true' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
];

/**
 * M-R401 (client 2026-12-03, reviewed three times — the story session's 96e8c381): days 4–6 (Jupiter, Mercury, Mars)
 * played as one block, each day in day 3's shape — the morning great hall (OBOLON and KIMORIN, no {inviter}), the rocket,
 * the planet's home (the oshi already there: they cross the planets; the resident joins as an oshi; tap a work, pinch up,
 * land), KIMORIN's or the resident's cue → black → {bati}'s chat, where the day's magic is learned and the first work is
 * made (the atelier step: AtelierChat in the story) and flies to the planet by itself → the great hall → the countdown.
 * The tools come one a day: the スペルブック (day 4), Bluena (day 5 morning, one each for {name} and KIMORIN), {bati}'s
 * コンパス (day 6, in the chat). {bati} talks only in its chat; on the planets KIMORIN says what the member feels. Days 4
 * and 5 end with 〔待ちきれない〕; day 6 not (NO_SKIP_INTO_DAYS). KIMORIN becomes KIMORIN⭐︎ at the end of D07-S002 on Mars
 * (KIMORIN_STAR_FLAG and f_d07_kimorin_star): shown so in every scene after it. No workshop, no KIMORIN sample, no ticket
 * stamps, no rocket food guesses, no mana numbers.
 */

export const say = (who: ScriptLine['who'], text: string, extra: Partial<Extract<Step, { t: 'say' }>> = {}): Step => ({ t: 'say', who, text, ...extra }) as Step;
export const set = (key: string, value = 'true'): Step => ({ t: 'set', key, value });

/** the morning in the Moon temple's great hall (OBOLON and KIMORIN; the {inviter} is not there, M-R401) */
export const morning = (sceneId: string, day: number): Step[] => [
  { t: 'scene', id: sceneId },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: `${day}日目` },
  { t: 'still', image: 's/moon-hall' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
];
/** the rocket leaves the Moon (the arrival cut follows) */
export const liftOff = (sceneId: string): Step[] => [
  { t: 'scene', id: sceneId },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 0.6 },
  { t: 'se', sound: 'rocket' },
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'wait', s: 1.2 },
];
/** back to the Moon from the planet: the day's 88 minutes stop, black */
export const toMoon: Step[] = [
  { t: 'clock', on: false },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 1 },
  { t: 'black', fade: 1.2 },
  { t: 'wait', s: 0.6 },
];
/** {bati}'s chat screen from black (the day's magic is learned there) */
export const chat = (sceneId: string): Step[] => [{ t: 'scene', id: sceneId }, { t: 'bgm', track: 'moon' }, { t: 'chatroom', fade: 1 }, TOLD];
/** after the first work has flown: black, then the great hall */
export const toHall = (sceneId: string): Step[] => [
  { t: 'scene', id: sceneId },
  { t: 'black', fade: 1 },
  { t: 'wait', s: 0.6 },
  { t: 'still', image: 's/moon-hall', fade: 0.8 },
  { t: 'bgm', track: 'moon' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
];
/** the countdown (day 3's mysterious way) and the day's end */
export const countdown: Step[] = [{ t: 'sprite', image: null }, { t: 'countdown', text: D3_COUNTDOWN }, { t: 'end' }];
/**
 * the second work on: the three fly buttons (〔〇〇に飛ばす〕〔ダチに飛ばす〕〔マイ〇〇に飛ばす〕) and their lines — the first
 * one flies by itself, so these are passed over in the day (kept as its lines: the script, their voices); the Moon atelier
 * flies the later ones on its cards (mode 'fly')
 */
let skipN = 0;
const secondOn = (planet: string, mine: string, kind: string): Step[] => {
  const past = `second-on-${++skipN}`;
  return [
    { t: 'goto', id: past },
    say('バティ', `${mine}に、しまったよ。{name}だけの、ひみつの${kind}だね。`),
    say('OBOLON', '、、、無事に、ダチのもとへ、飛んだな。'),
    say('OBOLON', `、、、無事に、${mine}へ、飛んだな。`),
    { t: 'label', id: past },
  ];
};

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
  { t: 'clock', on: true }, // the day's 88 minutes from the arrival (SYS-S001)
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
  { t: 'clock', on: true },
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

// ───────────────────────────── day 6: Mars ─────────────────────────────
export const DAY6_LIGHT: Step[] = [
  // D07-S001 月の朝
  ...morning('D07-S001', 6),
  say('KIMORIN', 'おはようございます。……火星。赤い星ですね。'),
  // M-R407: KIMORIN⭐︎'s version of yesterday's song, when asked for and not handed over at D06-S008
  { t: 'branch', key: 'd5.f_d06_feat_arrived', cases: { true: 'd7-feat-done' }, otherwise: 'd7-feat-asked?' },
  { t: 'label', id: 'd7-feat-asked?' },
  { t: 'branch', key: 'd5.f_d06_feat_kimorin', cases: { asked: 'd7-feat-arrive' }, otherwise: 'd7-feat-done' },
  { t: 'label', id: 'd7-feat-arrive' },
  ...featArrives,
  { t: 'label', id: 'd7-feat-done' },
  say('OBOLON', '、、、火星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで火星へ' },

  // D07-S002 火星へ／MISAKO⭐︎の新曲（M-R407：前は MIKIE⭐︎DRILL）
  ...liftOff('D07-S002'),
  { t: 'still', image: 's/rocket-mars' },
  { t: 'se', sound: 'whoosh' },
  // 到着カット：赤い砂の平原に、塔が何十本も立つ未来都市。塔の壁も、橋の裏も、ぜんぶ画面
  { t: 'still', image: 's/arr-mars-city', fade: 1.2 },
  { t: 'cam', move: 'in', focus: '50% 60%' },
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true },
  { t: 'bgm', track: 'mars' },
  { t: 'caption', text: '火星に着いた' },
  { t: 'cam', move: 'out' },
  { t: 'still', image: 's/mars-screens', fade: 1 },
  // client 2026-12-03: ヒポキン's welcome cut — straight to the town screens
  // 町じゅうの塔の画面が、いっせいに白く光る → M-R411 (client 2026-12-04): MISAKO⭐︎の新曲のサビだけ（5〜10秒、カウントも
  // 〔スキップ〕もなし。動画を強制して見せない — MV ぜんぶは D07-S003、彼女のシアターで）. Neither the song nor the MV is made
  // yet: MISAKO_MV is a placeholder (her poster), and the white screens are the pink still of before (design/misako-art-queue.json)
  { t: 'sprite', image: null },
  { t: 'still', image: 's/d6-mars-pink', fade: 0.4 },
  { t: 'se', sound: 'sparkle' },
  { t: 'bgm', track: null, fade: 1 },
  { t: 'song', id: 'misako', noSkip: true, sabi: true },
  set('f_d07_misako_sabi'),
  { t: 'bgm', track: 'mars-play' },
  { t: 'still', image: 's/mars-screens', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……すごい。'),
  say('KIMORIN', 'でも、あの人、、、どこかで、、、'),
  say('？？？', '……続きは、あなたのシアターで。', { voice: 'MISAKO⭐︎' }),
  // ふり返る。赤い砂の上に、小柄なおばあさんが、ふわりと浮いている。白い光の衣、うっすらと後光、手のひらに小さな水晶、丸いサングラス
  { t: 'se', sound: 'glint' },
  { t: 'still', image: 's/mars-sand', fade: 0.4 }, // 赤い砂の上（client 2026-12-03）
  { t: 'sprite', image: ['misako', 'kimorin-sun'] },
  say('KIMORIN', '……おばあさま？'),
  say('KIMORIN', 'いや、どう見ても、私の祖母じゃありませんか。'),
  say('MISAKO⭐︎', '祖母じゃない。ミサコ・ハードトランスよ。'),
  say('KIMORIN', 'おばあさま、なぜ、火星に、、、どういう仕組みで、、、'),
  say('MISAKO⭐︎', '仕組みなんて、どうでもいいの。大事なのは、ノリよ。'),
  say('MISAKO⭐︎', 'それから、あんた。名前に、星くらい、付けなさい。地味なのよ。'),
  say('MISAKO⭐︎', 'KIMORIN⭐︎。ほら、売れそうになった。'),
  say('KIMORIN', '……悪くありませんね。今日から、私は、KIMORIN⭐︎です。'),
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'KIMORINが、KIMORIN⭐︎になった' },
  // from here on he is shown as KIMORIN⭐︎ in every scene (Venus, day 8 on, SYS-S002 too)
  set(KIMORIN_STAR_FLAG),
  set('f_d07_kimorin_star'),

  // D07-S003 火星のホーム／「次は、あんたの番よ。」（推しの光の円盤は、もう飛んでいる）
  { t: 'scene', id: 'D07-S003' },
  { t: 'homestage', planet: 'mars', stage: 'oshi' },
  // client 2026-12-03: the residents' home talk and tap lines cut (ヒポキン, the resident's 「推しなさい」)
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ヒポキン、MISAKO⭐︎が、推しになった', bond: true },
  // M-R411 / M-R412 (client 2026-12-04) 「はじめてのシアター」: テロップ：タップしてみよう → MISAKOの光の円盤が光る。タップすると、
  // 今までどおり作品（MISAKOの新曲のMV。空いっぱいには流さない）と〔シアターで観る〕〔とじる〕 → テロップ：〔シアターで観る〕を
  // 押してみよう（押すまで先へ進まない）→ ワープ →「MISAKO⭐︎のシアター」で、着いた瞬間に MV が流れる → 〔もどる〕でホームへ
  // (最後まで観ても途中でもいい。最後まで観た時は f_d07_misako_mv — StorySaturnHome / Theater)
  { t: 'homestage', planet: 'mars', stage: 'theater' },
  set('f_d07_theater'),
  set('f_d07_touched'),
  { t: 'homestage', planet: 'mars', stage: 'pinch' },
  { t: 'homestage', planet: 'mars', stage: 'land' },
  set('f_d07_sky'),
  // the block's climax line stays (M-R401)
  { t: 'sprite', image: ['misako', 'kimorin-sun'] },
  say('MISAKO⭐︎', '次は、あんたの番よ。魔法で、ド派手なムービー、作ってきなさい。'),
  say('KIMORIN', '……私にも、あんなムービーが、作れるのでしょうか。'),
  say('MISAKO⭐︎', '作れるか、じゃないの。ノリで、唱えるのよ。'),
  ...toMoon,

  // D07-S004 {bati}とのチャットで、はじめてのムービー／コンパス
  ...chat('D07-S004'),
  ...learnMagic('movie', ['、、、言葉を、、、動く画に、変える魔法だ。']),
  { t: 'branch', key: 'd5.f_d06_song', cases: { none: 'd7-nosong' }, otherwise: 'd7-song' },
  { t: 'label', id: 'd7-song' },
  say('バティ', 'きのうの曲に、ムービーをつけよう！'), // チャットに、きのうの曲のカード（〔ほかの曲にする〕）
  set('f_d07_song', 'd06song'),
  { t: 'goto', id: 'd7-compass' },
  { t: 'label', id: 'd7-nosong' },
  say('バティ', '曲は、ボクが選んでおくね！'), // {bati}がおまかせで選んだ短い曲のカード（この曲のためのマナは使わない）
  set('f_d07_song', 'auto'),
  { t: 'label', id: 'd7-compass' },
  say('バティ', 'MISAKOみたいな、ド派手なのに、したいな！'),
  say('OBOLON', '、、、あんなムービーを、どう唱えるか、、、知りたいか。'),
  say('OBOLON', '、、、{bati}。これを、渡しておく。'),
  // 光の柱から、金の羅針盤が、{bati}の手もとへ降りてくる
  { t: 'spark', image: 's/bati-compass', sound: 'gem-hum' }, // 金の羅針盤が、光の柱から降りてくる
  say('OBOLON', '、、、コンパスだ。気に入った物の、スペルを、読める。'),
  say('OBOLON', '、、、絵でも、曲でも、映像でも、、、うまくいった物には、スペルがある。'),
  { t: 'caption', text: '{bati}が、コンパスを手に入れた' },
  set('f_compass'),
  say('バティ', 'じゃあ、MISAKOのMVを、読んでみるね！'),
  // チャットに、MISAKOのMVのカード。コンパスの針が、くるくる回って、ぴたりと止まる → 読んだスペルが光の文字で：
  // はじまりの物語（10秒）／曲／おわりの物語（10秒）／極端なアップ／拍で切りかわる／白いフラッシュ／光の粒
  { t: 'se', sound: 'sparkle' },
  say('バティ', 'わかった！　MISAKOのMVは、曲の前と後ろに、短い物語があるんだ！'),
  say('バティ', '{name}のムービーも、『はじまり』→『曲』→『おわり』で、唱えよう！'),
  // M-R407: the story around the song — {bati}'s 2–3 plans from the Saturn mutter, the Jupiter art and the Mercury
  // lyrics (lib/onboarding/movieStory.ts), or 〔おまかせ〕 / 〔物語なしで作る〕 (f_d07_story plan1/plan2/plan3/auto/none)
  say('バティ', '土星のつぶやきと、木星の絵と、水星の歌詞から、物語を考えてみたよ！'),
  { t: 'moviestory' },
  { t: 'branch', key: 'f_d07_story', cases: { auto: 'd7-story-auto', none: 'd7-story-none' }, otherwise: 'd7-story-plan' },
  { t: 'label', id: 'd7-story-plan' },
  say('バティ', 'ちょっと直したい所があったら、言ってね！'),
  { t: 'moviestory', edit: true }, // {name}が話すと、{bati}が案を少し書き直す（f_d07_story_edited）。そのままでもいい
  { t: 'goto', id: 'd7-story-done' },
  { t: 'label', id: 'd7-story-auto' },
  say('バティ', 'じゃあ、いちばん合うのにするね！'),
  { t: 'goto', id: 'd7-story-done' },
  { t: 'label', id: 'd7-story-none' },
  say('バティ', '曲だけの、ムービーにするね！'),
  { t: 'label', id: 'd7-story-done' },
  { t: 'notice', text: '台詞は、字幕で出ます' },
  say('バティ', '絵の感じは、どうする？'),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'video', // 答えの札：〔MISAKOのスペルで〕〔自分で話す〕〔おまかせ〕 → one card, 〔作り直す（1回だけ）〕
    lines: [
      { t: 'say', who: 'バティ', text: '主役は、{name}だよ！' },
      { t: 'say', who: 'バティ', text: 'どんな感じの絵に、したい？　話してみて！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、曲から考えるね！' },
      { t: 'say', who: 'バティ', text: 'マナを、少し多めに使うけど、いい？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、また決まったら、教えてね！' },
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、ひかりを。' },
      { t: 'say', who: 'OBOLON', text: '、、、最初に見るのは、作った者だ。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっとぶれちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！' },
    ],
  },
  ...secondOn('火星', 'マイシアター', 'ムービー'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-noflight' }, otherwise: 'd7-flight' },
  { t: 'label', id: 'd7-flight' },
  say('バティ', 'できたー！　{name}が、主役だよ！'),
  // はじめてのムービーは、ひとりでに火星へ：光の円盤が一枚、ムービーをぶら下げて、画面の上へ（窓の中で、小さな{name}が操縦かん）
  say('バティ', '火星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-ufo' }, // the first work flying off to 火星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、火星へ、飛んだな。'),
  say('バティ', '好きな絵や曲や写真があったら、見せてね。いつでも、コンパスで読めるよ！'),
  { t: 'label', id: 'd7-noflight' },

  // D07-S007 一本のムービーに、なった／88円
  ...toHall('D07-S007'),
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-nomv' }, otherwise: 'd7-mv' },
  { t: 'label', id: 'd7-mv' },
  // OBOLONの1行目（M-R401 review 4）：全部つながっている／木星から先がつながっている／それ以外 — the link is kept as f_d07_link
  { t: 'branch', key: 'f_d07_link', cases: { all: 'd7-all', jupiter: 'd7-jupiter' }, otherwise: 'd7-other' },
  { t: 'label', id: 'd7-all' },
  say('OBOLON', '、、、土星のつぶやきが、木星で絵になり、水星で歌になり、、、火星で、動きだした。'),
  { t: 'goto', id: 'd7-made' },
  { t: 'label', id: 'd7-jupiter' },
  say('OBOLON', '、、、木星の絵が、水星で歌になり、、、火星で、動きだした。'),
  { t: 'goto', id: 'd7-made' },
  { t: 'label', id: 'd7-other' },
  say('OBOLON', '、、、絵も、歌も、ムービーも、、、もう、唱えられるな。'),
  { t: 'label', id: 'd7-made' },
  say('KIMORIN', '3日で、ムービーまで。……祖母に、追いつきそうです。'),
  say('OBOLON', '、、、見たくなったら、いつでも火星に行け。'),
  { t: 'goto', id: 'd7-mana' },
  { t: 'label', id: 'd7-nomv' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd7-mana' },
  // KIMORIN⭐︎が、マナジェムを、手のひらで転がしている
  say('KIMORIN', 'OBOLONさん。マナジェムのマナを、全部使い切ったら、どうなるんですか？'),
  say('OBOLON', '、、、ダチと話すのも、星に遊びに行くのも、、、ずっと、できる。'),
  say('OBOLON', '、、、だが、マナを使う魔法は、唱えられなくなる。'),
  say('KIMORIN', 'では、マナを増やすには？'),
  say('OBOLON', '、、、Obolo Orderになれば、、、毎月、体から、マナが湧いてくる。'),
  say('OBOLON', '、、、月に、88円だ。'),
  // M-R420 (story 2026-12-08): KIMORIN⭐︎ calls it a fee and walks off to the gate; OBOLON's one line stops him
  say('KIMORIN', '出ました。ついに化けの皮が剥がれましたね。'),
  say('KIMORIN', '超高額入会費です。バカバカしい。'),
  say('KIMORIN', '私は地球に帰らせていただきます。'),
  // KIMORIN⭐︎が、くるりと背を向けて、大広間の門へ歩きだす。扇の尾が、ぴん、と立っている
  { t: 'sprite', image: 'obolon' },
  { t: 'se', sound: 'footsteps' },
  say('OBOLON', '、、、星は、まだ、半分だ。全部、見てから、決めればいい。'),
  // KIMORIN⭐︎の足が、門の手前で、止まる
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', '…………。'),
  say('KIMORIN', '……確かに、その通りですね。'),
  say('KIMORIN', '調査の途中で帰るのは、天才のすることでは、ありません。'),
  // こほん、と咳ばらいして、戻ってくる
  set('f_mana_talk'),
  // {bati}の光の体が、少しだけ透けている。{bati}は、気づいていない
  say('OBOLON', '、、、明日は、金星だ。'),
  set('f_d07_done'),
  ...countdown,
];
