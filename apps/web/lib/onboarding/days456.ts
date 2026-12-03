import { KIMORIN_STAR_FLAG } from '../story/kimorinStar';
import { D3_COUNTDOWN } from './day3';
import { learnMagic, SPELLBOOK_SHOWN } from './magics';
import type { ScriptLine, Step } from './script';
import { TOLD } from './workshop';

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
  { t: 'still', image: 's/jupiter-forest' },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'すごい、、、神秘的な森ですね。'),
  say('？？？', 'おい。', { voice: '大根カイザー' }),
  say('KIMORIN', 'ん？　どこですか？'),
  say('？？？', 'ここダ。', { voice: '大根カイザー' }),
  { t: 'still', image: 's/jupiter-daikon' }, // 並んだ木のうち、一本だけ、幹が白くて太い。てっぺんに、青い葉の冠。大根だった
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  say('KIMORIN', '……木だと、思っていました。'),
  say('大根カイザー', 'アートの星、木星へ、ようこそダ。'),
  say('大根カイザー', '我は、大根カイザー。この森の、主ダ。'),

  // D05-S005 木星のホーム／蝶の森（推しの蝶は、着いた時から舞っている）
  { t: 'scene', id: 'D05-S005' },
  { t: 'bgm', track: 'jupiter-play' },
  { t: 'homestage', planet: 'jupiter', stage: 'oshi' },
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  say('KIMORIN', 'おや。あの蝶、、、サーぽんでは、ありませんか。'),
  say('大根カイザー', '土星で推した者たちの、アートダ。推しは、どの星にも、飛んでくるダ。'),
  // テロップ：タップしてみよう → 蝶をタップすると、羽のアートが大きく広がる（いかチョロの蝶は、プロテインの絵）
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'jupiter', stage: 'pop', pops: 1 },
  set('f_d05_touched'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……いかチョロさんは、絵でも、プロテインですね。'),
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  say('大根カイザー', '我の蝶も、飛ばしてやるダ。我を、推すがいいダ。'),
  say('KIMORIN', 'なぜ、上から目線なんですか。'),
  say('大根カイザー', 'カイザーだからダ。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '大根カイザーが、推しになった', bond: true },
  // 森の奥から、大根カイザーの蝶が加わり、光って、タップをうながす（大根の油絵・水墨画・写真）
  { t: 'homestage', planet: 'jupiter', stage: 'pop', pops: 1 },
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  say('KIMORIN', '……全部、大根ですね。'),
  say('大根カイザー', '我の推しは、我ダ。'),
  say('大根カイザー', 'ほかのアートも見たければ、空に、上がるダ。'),
  // テロップ：2本の指で、つまんでみよう → 上空 → テロップ：気になる広場をタップしよう → 広場に降りる
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'jupiter', stage: 'pinch' },
  { t: 'homestage', planet: 'jupiter', stage: 'land' },
  set('f_d05_sky'),
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  say('KIMORIN', '……いろんな絵が、ありますね。私も、アートを作ってみたいです。'),
  say('大根カイザー', 'アートも、魔法で、作るダ。月へ、戻るダ。'),
  say('KIMORIN', 'また、月ですか。'),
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
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '着陸しようにも、全部、海やん。'),
  say('KIMORIN', '……失礼。'),
  { t: 'sprite', image: null },
  { t: 'still', image: 's/mercury-ice' }, // 海の向こうに、白く光る氷の大陸。ロケットが着陸する
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true },
  { t: 'bgm', track: 'mercury' },
  { t: 'caption', text: '水星に着いた' },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'うー、寒い。……もしかして、近くに、冷蔵庫がいますか？'),
  say('？？？', 'その通りだ。', { voice: 'フリージー' }),
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] }, // 氷の上に、白い冷蔵庫が一台。ぶーん、と鳴っている
  say('フリージー', '音楽の星、水星へ、ようこそ。'),
  say('フリージー', '俺は、フリージーだ。'),

  // D06-S005 水星のホーム／音楽の船の海（推しの船は、もう来ている）
  { t: 'scene', id: 'D06-S005' },
  { t: 'bgm', track: 'mercury-play' },
  { t: 'homestage', planet: 'mercury', stage: 'oshi' },
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  say('フリージー', '水星では、曲が、船になって、やってくる。'),
  say('KIMORIN', '推しの船ですね。もう、分かっています。'),
  say('フリージー', '話が、早いな。なら、俺の船も、来させてやる。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'フリージーが、推しになった', bond: true },
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  say('フリージー', '言葉はな、音に乗せると、百倍、届く。'),
  say('KIMORIN', '百倍。根拠は？'),
  say('フリージー', '聴けば、わかる。'),
  // テロップ：タップしてみよう → フリージーの船が光る。タップすると、ぶーんという低い音から始まる、しっとりした歌
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'mercury', stage: 'pop', pops: 1 },
  set('f_d06_touched'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……冷蔵庫の歌で、泣きそうです。'),
  say('KIMORIN', 'この曲、とっておきたいですね。……そうだ、朝もらった、Bluenaです。'),
  // 〔Bluenaにしまう〕：船の帆のジャケットが光になって、Bluenaへ吸いこまれる
  { t: 'se', sound: 'sparkle' },
  set('f_d06_bluena_save'),
  say('KIMORIN', 'これで、いつでも聴けますね。'),
  say('KIMORIN', '私も、しまっておきます。泣きたい夜のために。'),
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  say('フリージー', 'ほかの曲は、空から探せ。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'mercury', stage: 'pinch' },
  { t: 'homestage', planet: 'mercury', stage: 'land' },
  set('f_d06_sky'),
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  say('KIMORIN', '……私も、自分の声で、歌ってみたくなりました。'),
  say('フリージー', 'なら、月へ、戻れ。'),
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
  say('OBOLON', '、、、明日は、火星だ。'),
  set('f_d06_done'),
  ...countdown,
];

// ───────────────────────────── day 6: Mars ─────────────────────────────
export const DAY6_LIGHT: Step[] = [
  // D07-S001 月の朝
  ...morning('D07-S001', 6),
  say('KIMORIN', 'おはようございます。……火星。赤い星ですね。'),
  say('OBOLON', '、、、火星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで火星へ' },

  // D07-S002 火星へ／MIKIE⭐︎DRILLの新曲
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
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] }, // 黒い大画面の陰から、カバがのっそり。頭に小さな冠、首からメガホン
  say('ヒポキン', '映像の星、火星へ、ようこそ。俺は、ヒポキン。'),
  say('ヒポキン', '……ちょうどいい時に、来たな。'),
  say('ヒポキン', '今日は、MIKIE⭐︎DRILLの新曲が、公開される日だ！'),
  say('KIMORIN', 'みきえ、、、どりる？'),
  // 町じゅうの塔の画面が、いっせいにピンクに光る。どの画面にも、3、2、1 → 『MIKIE⭐︎ドリル』のMV（約108秒・ソロ）
  { t: 'sprite', image: null },
  { t: 'still', image: 's/d6-mars-pink', fade: 0.4 },
  { t: 'se', sound: 'sparkle' },
  { t: 'bgm', track: null, fade: 1 },
  // 初めて見る時は〔スキップ〕なし（M-R401。火星のホームでMIKIEのUFOをタップした2回目からは、スキップあり）
  { t: 'song', id: 'mikie-drill', noSkip: true },
  set('f_d07_mikie_mv'),
  { t: 'bgm', track: 'mars-play' },
  { t: 'still', image: 's/mars-screens', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……すごい。'),
  say('KIMORIN', 'でも、あの人、、、どこかで、、、'),
  say('？？？', 'あら、もう出たの。', { voice: 'MIKIE⭐︎DRILL' }),
  // ふり返る。赤い砂の上に、ひとりの女性。黒いボブ、丸いサングラス、ピンクのブラウス。腰に手を当てて、仁王立ち
  { t: 'se', sound: 'glint' },
  { t: 'still', image: 's/mars-sand', fade: 0.4 }, // 赤い砂の上（client 2026-12-03）
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  say('KIMORIN', '……母さん？'),
  say('KIMORIN', 'いや、どう見ても、私の母じゃありませんか。'),
  say('MIKIE⭐︎DRILL', '母じゃない。MIKIE⭐︎DRILLよ。'),
  { t: 'sprite', image: ['hipokin', 'mikie'] },
  say('ヒポキン', 'ほ、本人！？'),
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  say('KIMORIN', '母さん、なぜ、火星に、、、どういう仕組みで、、、'),
  say('MIKIE⭐︎DRILL', '仕組みなんて、どうでもいいの。大事なのは、ノリよ。'),
  say('MIKIE⭐︎DRILL', 'それから、あんた。名前に、星くらい、付けなさい。地味なのよ。'),
  say('MIKIE⭐︎DRILL', 'KIMORIN⭐︎。ほら、売れそうになった。'),
  say('KIMORIN', '……悪くありませんね。今日から、私は、KIMORIN⭐︎です。'),
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'KIMORINが、KIMORIN⭐︎になった' },
  // from here on he is shown as KIMORIN⭐︎ in every scene (Venus, day 8 on, SYS-S002 too)
  set(KIMORIN_STAR_FLAG),
  set('f_d07_kimorin_star'),

  // D07-S003 火星のホーム／「次は、あんたの番よ。」（推しのUFOは、もう飛んでいる）
  { t: 'scene', id: 'D07-S003' },
  { t: 'homestage', planet: 'mars', stage: 'oshi' },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  say('ヒポキン', '火星では、映像が、UFOに乗って、飛んでくる。'),
  say('KIMORIN', '……また、増えましたね。にぎやかです。'),
  { t: 'sprite', image: ['mikie', 'hipokin'] },
  say('MIKIE⭐︎DRILL', '推しなさい。私を。'),
  say('ヒポキン', '……俺も、頼む。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ヒポキン、MIKIE⭐︎DRILLが、推しになった', bond: true },
  // テロップ：タップしてみよう → MIKIEのUFOが光る。タップすると、空いっぱいに、さっきのMV（2回目なので〔スキップ〕あり）
  { t: 'homestage', planet: 'mars', stage: 'pop', pops: 1 },
  set('f_d07_touched'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……もう一回、見てしまいました。'),
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  say('ヒポキン', 'ほかのやつの映像は、空から探せ。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'mars', stage: 'pinch' },
  { t: 'homestage', planet: 'mars', stage: 'land' },
  set('f_d07_sky'),
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  say('MIKIE⭐︎DRILL', 'で、あんたたち。見てるだけ？'),
  say('MIKIE⭐︎DRILL', '次は、あんたの番よ。魔法で、ド派手なムービー、作ってきなさい。'),
  say('KIMORIN', '……私にも、あんなムービーが、作れるのでしょうか。'),
  say('MIKIE⭐︎DRILL', '作れるか、じゃないの。ノリで、唱えるのよ。'),
  say('MIKIE⭐︎DRILL', '私は、ここに住むわ。派手でいいじゃない、火星。'),
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  say('ヒポキン', 'ムービーの魔法は、月で唱えるもんだ。行ってこい。'),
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
  say('バティ', 'MIKIEみたいな、ド派手なのに、したいな！'),
  say('OBOLON', '、、、あんなムービーを、どう唱えるか、、、知りたいか。'),
  say('OBOLON', '、、、{bati}。これを、渡しておく。'),
  // 光の柱から、金の羅針盤が、{bati}の手もとへ降りてくる
  { t: 'spark', image: 's/bati-compass', sound: 'gem-hum' }, // 金の羅針盤が、光の柱から降りてくる
  say('OBOLON', '、、、コンパスだ。気に入った物の、スペルを、読める。'),
  say('OBOLON', '、、、絵でも、曲でも、映像でも、、、うまくいった物には、スペルがある。'),
  { t: 'caption', text: '{bati}が、コンパスを手に入れた' },
  set('f_compass'),
  say('バティ', 'じゃあ、MIKIEのMVを、読んでみるね！'),
  // コンパスの針が、くるくる回って、ぴたりと止まる → 読んだスペルが光の文字で：極端なアップ／拍で切りかわる／白いフラッシュ／紙吹雪
  { t: 'se', sound: 'sparkle' },
  say('バティ', 'わかった！　こういう魔法の言葉で、できてるんだ！'),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'video', // 答えの札：〔MIKIEのスペルで〕〔自分で話す〕〔おまかせ〕 → one card, 〔作り直す（1回だけ）〕
    lines: [
      { t: 'say', who: 'バティ', text: 'このスペルで、唱えてみる？' },
      { t: 'say', who: 'バティ', text: '主役は、{name}だよ！' },
      { t: 'say', who: 'バティ', text: 'どんな場面を、見たい？　話してみて！' },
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
  ...secondOn('火星', 'マイスタジオ', 'ムービー'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-noflight' }, otherwise: 'd7-flight' },
  { t: 'label', id: 'd7-flight' },
  say('バティ', 'できたー！　{name}が、主役だよ！'),
  // はじめてのムービーは、ひとりでに火星へ：UFOが一機、ムービーをぶら下げて、画面の上へ（窓の中で、小さな{name}が操縦かん）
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
  say('KIMORIN', '3日で、ムービーまで。……母に、追いつきそうです。'),
  say('OBOLON', '、、、見たくなったら、いつでも火星に行け。'),
  { t: 'goto', id: 'd7-mana' },
  { t: 'label', id: 'd7-nomv' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd7-mana' },
  // KIMORIN⭐︎が、マナジェムを、手のひらで転がしている
  say('KIMORIN', 'OBOLONさん。マナジェムのマナを、全部使い切ったら、どうなるんですか？'),
  say('OBOLON', '、、、ダチと話すのも、星に遊びに行くのも、、、マナは、いらない。ずっと、できる。'),
  say('OBOLON', '、、、だが、魔法は、使えなくなる。'),
  say('KIMORIN', 'では、マナを増やすには？'),
  say('OBOLON', '、、、Obolo Orderになれば、、、毎月、体から、マナが湧いてくる。'),
  say('OBOLON', '、、、月に、88円だ。'),
  say('KIMORIN', '88円。……安すぎて、逆に、怪しいですね。'),
  say('OBOLON', '、、、全部の星を、見てから、決めればいい。'),
  say('KIMORIN', 'そうですか。では、もう少し、調査を続けます。'),
  set('f_mana_talk'),
  // {bati}の光の体が、少しだけ透けている。{bati}は、気づいていない
  say('OBOLON', '、、、明日は、金星だ。'),
  set('f_d07_done'),
  ...countdown,
];
