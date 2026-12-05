import type { Step } from './script';
import { DAY7_LIGHT } from './days7to10';
import { learnMagic } from './magics';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { D7_BOOTHS, D7_BOOTHS_FROM, d7Booth, journeyNotes, replaceStretch, withNewHomes } from './newHomeScenes';
import { sendSteps, TOLD, toWorkshop } from './workshop';
import { kimorinBack } from './kimorinBack';

/**
 * DAY 7 【月 → 金星 → 月の工房】 — wip/P04/c01v.md D07V-S001 → S003 → S001b → S002 → S004 (M-R349, the planet
 * first; M-R190: Venus is the radio planet).
 *  - the Moon morning, short: OBOLON 「、、、金星へ、遊びに行け。」; the rocket leaves the Moon — the day's 88 minutes
 *    start here ('clock', SYS-S001 ①)
 *  - Venus: the king guess, ボスGたち, the radio cloud (D07V-S003, f_d07v_arrived: a stranger's show), {bati}「工房に行こう！」
 *  - D07V-S001b, the Moon workshop through Bluena's gate (the 88 minutes stop there, workshop.ts): OBOLON 「お前は、ついに、
 *    ラジオを、作れるようになる。」 (TOLD, ⑥); Bluena gains the broadcast shelf; KIMORIN⭐︎'s sample show in his chat
 *    (『プリプリ・ボカン』, すね毛が三倍); {neo}'s show in {bati}'s chat (D07V-S002, the 'atelier' step) and 〔金星へ飛ばす〕
 *    with the card's three buttons (M-R352: f_send_scope_d07v = planet / dachi / mine)
 *  - still in the workshop (M-R352): Venus on Bluena's screen — KIMORIN⭐︎'s show, {neo}'s マイラジオ局 and the fifth stamp
 *    (D07V-S004, f_d07v_done); the screen goes and the night is on the Moon, so day 8 (Pluto) starts there.
 * Nothing is made on Venus itself (M-R208; the easy DJ practice is gone).
 */
/** D07V-S002's 〔画面：飛ばし先は3つ｜…〕 (M-R352) */
export const D7_SEND_NOTE =
  '飛ばし先は3つ｜〔金星に飛ばす〕みんなが聴けます（番組が小さなラジオ（電波）になり、88時間、金星の雲の上を漂い、金星のホームにも並びます。近づくと聞こえます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが聴けます（電波は、ダチのブースへ漂っていきます）｜〔マイラジオ局に飛ばす〕{neo}だけが聴けます｜どれを選んでも、金星の{neo}のマイラジオ局に並びます。{neo}は全部、ダチは〔金星〕と〔ダチ〕のもの、ダチでない人は〔金星〕のものだけが聴けます｜聴ける範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY7_OLD: Step[] = [
  // D07V-S001 月の朝／番組が作れる
  { t: 'scene', id: 'D07V-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '7日目' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  ...kimorinBack(7), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。……切符の欄は、あと一つですね。' },
  { t: 'say', who: 'OBOLON', text: '、、、金星へ、遊びに行け。' },
  { t: 'action', label: 'ロケットで金星へ' },

  // D07V-S003 金星へ／電波の雲
  { t: 'scene', id: 'D07V-S003' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'sprite', image: ['@bati', 'unchi-pinpon'] },
  { t: 'wait', s: 1.2 },
  // M-R360: no MONBAN on Bluena's screen any more — KIMORIN's guess is said to himself in the rocket
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'Obolo Orderは全員、、、王様、なんです。' },
  { t: 'say', who: 'KIMORIN', text: '大根の皇帝に、冠のカバ。次は、女王様が、いるのでしょう。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/rocket-venus' },
  { t: 'se', sound: 'whoosh' },
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true }, // the day's 88 minutes start as the rocket lands on the planet (SYS-S001 ①, M-R359)
  { t: 'bgm', track: 'venus' },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：金色にかすむ金星。星ぜんたいが巨大なレコード。金色の雲に、小さなラジオ
  { t: 'arrive', image: 's/venus-stage', caption: '金星に着いた' }, // 〔背景 venus-booth（仮）〕: no booth picture yet
  { t: 'set', key: 'f_d07v_arrived', value: 'true' },
  { t: 'cam', move: 'in' },
  { t: 'sprite', image: ['hatg', 'bossg', 'longg'] },
  { t: 'caption', text: 'ボスGたちが現れた' },
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……女王様では、ありませんでしたか。' },
  { t: 'say', who: 'ボスG', text: '金星へ、ようこそ。' },
  { t: 'say', who: 'ボスG', text: 'ここは、ラジオの星だ。……近づけば、聞こえる。' },
  { t: 'cam', move: 'out' },
  { t: 'notice', text: 'ここには、この88時間に金星へ飛ばされた番組が、小さなラジオになって漂っています（ダチの分も、ほかの人の分も）。近づくと聞こえます' },
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  { t: 'say', who: 'ボスG', text: '88時間、漂ったら、番組は、自分のブースに帰る。' },
  // 電波の輪の一つに近づく。知らない誰かの、眠そうな声のあいさつと、やさしいギターの曲
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },

  // D07V-S001b 月の工房／番組が作れる（M-R349: 金星で聴いたあと、Bluenaの門で月の工房へ）
  { t: 'scene', id: 'D07V-S001b' },
  ...toWorkshop(), // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている。となりの作業台で、KIMORINも、うんちピンポンくんとのチャットを開く〕
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、ラジオを、作れるようになる。' },
  TOLD, // ⑥: from here the show can be made (the Moon atelier too)
  ...learnMagic('radio'), // M-R387: {bati}が『ラジオ魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'say', who: 'OBOLON', text: '自分の声で、話す。自分の曲を、かける。、、、それを、録っておく。それが、番組だ。' },
  { t: 'say', who: 'OBOLON', text: '声と、曲を、混ぜて、届ける。' },
  { t: 'say', who: 'KIMORIN', text: '……混ぜて、届ける。宅配の、魔法ですか。' },
  { t: 'say', who: 'OBOLON', text: '、、、ラジオだ。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // Bluenaの上の青い光の球に、小さな棚が、もう一つ。棚の右下に、放送の電波の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（放送の電波）が増えた。作った番組は、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'notice', text: '番組は、このチャットで録ります。〔マイクのボタン〕で話すと、話し終わったあとに、選んだ曲がかかります' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'KIMORIN', text: 'では、お手本を。' }, // 『プリプリ・ボカン』のカードを押し、〔マイクのボタン〕を押す
  { t: 'say', who: 'KIMORIN', text: 'こんばんは。天才、KIMORIN⭐︎です。今夜の一曲は、『プリプリ・ボカン』。' },
  { t: 'se', sound: 'sparkle' }, // KIMORINの声のあとに、『プリプリ・ボカン』の大合唱
  { t: 'say', who: 'KIMORIN', text: '……サビだけ、三回、かけてください。' },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポン♪' },
  { t: 'cam', move: 'shake' }, // すね毛、すね毛、すね毛楽しい！と、神々しく、工房じゅうに響きわたる
  { t: 'say', who: 'KIMORIN', text: 'すね毛が、三倍ケン!!　……失礼。三倍です。' },
  { t: 'say', who: 'KIMORIN', text: '……完璧です。' }, // 番組のカード。〔聞き直す〕。もう一度、すね毛が三倍
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、録り直しは、何度でも、できる。' },
  { t: 'say', who: 'KIMORIN', text: '要りません。' },

  // D07V-S002 {neo}の番組／金星へ飛ばす
  { t: 'scene', id: 'D07V-S002' },
  {
    t: 'atelier',
    kind: 'radio', // 曲のカード → マイクで話す（〔曲だけにする〕）→ 曲がかかる → the show card (〔聞き直す〕〔録り直す〕)
    lines: [
      { t: 'say', who: 'バティ', text: '{neo}の番だよ！　どの曲、かける？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、マイクで話して！　話し終わったら、曲をかけるよ！' },
      { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
      { t: 'say', who: 'バティ', text: '何回でも、いいよ！' },
    ],
  },
  { t: 'notice', text: '番組を、Bluenaの放送の電波の棚にしまいました。{neo}だけが聴けます' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、作った番組は、飛ばせる。誰に聴かせるかは、{name}が、選べ。' },
  // チャットの番組のカードの下に、ボタンが三つ光る：〔金星に飛ばす〕〔ダチに飛ばす〕〔マイラジオ局に飛ばす〕
  { t: 'notice', text: D7_SEND_NOTE },
  { t: 'say', who: 'KIMORIN', text: 'では、私も。' }, // すね毛三倍の番組の〔金星に飛ばす〕。小さな光の粒になって、天井の窓から宇宙へ
  { t: 'se', sound: 'whoosh' },
  ...sendSteps('venus', {
    planet: [{ t: 'se', sound: 'whoosh' }], // 番組のカードが、小さな光の粒になって、天井の窓から宇宙へ飛んでいく
    dachi: [{ t: 'se', sound: 'whoosh' }],
    mine: [{ t: 'se', sound: 'sparkle' }], // 番組のカードが、すうっと光になって、金星の{neo}のマイラジオ局へ
  }),

  // D07V-S004 {neo}のマイラジオ局／5つ目のスタンプ（M-R352: 工房のまま、Bluenaのスクリーンで金星を見る）→ 月の夜
  ...d7Booth(false),
];

/** the day on the planet's screen of before: played until the planet's switch is on */
export const DAY7_BEFORE: Step[] = journeyNotes(7, DAY7_OLD);

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). Played only when the planet's switch is on (lib/planetHomes.ts, off by default).
 */
/** the day before M-R403 (the Moon workshop, KIMORIN⭐︎'s sample show, the stamp) */
export const DAY7_BEFORE_MR403: Step[] = journeyNotes(7, withNewHomes(replaceStretch(DAY7_OLD, 'D07V-S003', D7_BOOTHS, { from: D7_BOOTHS_FROM }), { 'D07V-S004': d7Booth(true) }));

/** the day as played: its steps of before, unchanged, until venus's switch is on */
/** M-R403 (client 2026-12-03): day 7 in M-R401's shape — lib/onboarding/days7to10.ts */
export const DAY7_NEW_HOME: Step[] = DAY7_LIGHT;
export const DAY7: Step[] = planetHomeIsNew('venus', PLANET_HOMES_ENV) ? DAY7_NEW_HOME : DAY7_BEFORE;
