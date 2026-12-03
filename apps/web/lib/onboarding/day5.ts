import type { Step } from './script';
import { DAY5_LIGHT } from './days456';
import { learnMagic } from './magics';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { D5_NEW, D5_STAMP, d5Island, journeyNotes, withNewHomes } from './newHomeScenes';
import { sendSteps, TOLD, toWorkshop } from './workshop';
import { kimorinBack } from './kimorinBack';

/**
 * DAY 5 【月 → 水星 → 月の工房】 — wip/P03/c03.md D06-S001 → S002 → S003, c04.md D06-S005 → S006 → S007 → S007b →
 * S008 (M-R349, the planet first; the scene ids say D06 but it is day 5).
 *  - the Moon morning, short: OBOLON 「、、、水星へ、遊びに行け。」; the rocket leaves the Moon — the day's 88 minutes
 *    start here ('clock', SYS-S001 ①)
 *  - Mercury: the food guess, フリージー, the sea of music ships (D06-S005: a stranger's ship), {bati}「工房に行こう！」
 *  - the Moon workshop through Bluena's gate (the 88 minutes stop there, workshop.ts): OBOLON 「お前は、ついに、曲を、
 *    作れるようになる。」 (TOLD, ⑥); Bluena gains the note shelf; KIMORIN⭐︎'s two songs on 『プリプリ・ボカン』 in his chat
 *    (D06-S006), then {neo}'s song in {bati}'s chat (the 'atelier' step: the card, 〔もう一回（1回だけ）〕, in Bluena at
 *    once), sent with the card's three buttons (M-R352: f_send_scope_d06 = planet / dachi / mine)
 *  - still in the workshop (M-R352): Mercury on Bluena's screen — KIMORIN⭐︎'s ship, {neo}'s island and マイアイランド
 *    (D06-S007b), the Mercury stamp; the screen goes and the night is on the Moon (D06-S008). Nothing is made on Mercury
 *    itself (M-R208).
 */
/** D06-S007's 〔画面：飛ばし先は3つ｜…〕 (M-R352) */
export const D5_SEND_NOTE =
  '飛ばし先は3つ｜〔水星に飛ばす〕みんなが聴けます（曲が音楽の船になり（帆に、曲のジャケット）、88時間、水星の海を遊泳し、水星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが聴けます（船は、ダチの島へ向かいます）｜〔マイアイランドに飛ばす〕{neo}だけが聴けます｜どれを選んでも、水星の{neo}のマイアイランドに並びます。{neo}は全部、ダチは〔水星〕と〔ダチ〕のもの、ダチでない人は〔水星〕のものだけが聴けます｜聴ける範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY5_OLD: Step[] = [
  // D06-S001 月の朝／曲が作れる
  { t: 'scene', id: 'D06-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '5日目' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  ...kimorinBack(5), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。……今日は、水星ですね。' },
  { t: 'say', who: 'OBOLON', text: '、、、水星へ、遊びに行け。' },
  { t: 'action', label: 'ロケットで水星へ' },

  // D06-S002 食べ物推理／氷の大陸に着陸
  { t: 'scene', id: 'D06-S002' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'sprite', image: ['@bati', 'unchi-pinpon'] },
  { t: 'wait', s: 1.2 },
  // M-R360: no MONBAN on Bluena's screen any more — KIMORIN's guess is said to himself in the rocket
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'Obolo Orderは全員、食べ物なんです。' },
  { t: 'say', who: 'KIMORIN', text: 'たこ焼き、大根ときて。次は、パスタ伯爵が、いるのでしょう。' },
  { t: 'sprite', image: null },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：雲の下は、見わたすかぎりの青い海
  { t: 'still', image: 's/rocket-over-sea' },
  { t: 'cam', move: 'in' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'ロケットを着陸させようにも、全部、海やん。' },
  { t: 'say', who: 'KIMORIN', text: 'あそこは、凍っていますね。氷の大陸が、あります。' }, // 海の向こうに、白く光る大地
  { t: 'sprite', image: null },
  { t: 'cam', move: 'out' },
  { t: 'se', sound: 'whoosh' }, // ロケットが、氷の大陸に着陸する
  { t: 'still', image: 's/mercury-ice' },
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true }, // the day's 88 minutes start as the rocket lands on the planet (SYS-S001 ①, M-R359)
  { t: 'bgm', track: 'mercury' },
  { t: 'caption', text: '水星に着いた' },

  // D06-S003 冷蔵庫のフリージー
  { t: 'scene', id: 'D06-S003' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'うー、寒い。やはり、冷えていますね。' },
  { t: 'say', who: 'KIMORIN', text: 'もしかして、、、近くに、冷蔵庫がいますか？' },
  { t: 'say', who: '？？？', text: 'その通りだ。', voice: 'フリージー' },
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] }, // 氷の上に、白い冷蔵庫が一台。ぶーん、と鳴っている
  { t: 'caption', text: 'フリージーが現れた' },
  { t: 'say', who: 'フリージー', text: '水星へ、ようこそ。' },
  { t: 'say', who: 'フリージー', text: '俺は、フリージーだ。海を、見せてやる。' },

  // D06-S005 音楽の船の海／音に乗っけると、100倍（見るだけ。飛ばした曲が、船になって88時間遊泳する）
  { t: 'scene', id: 'D06-S005' },
  { t: 'bgm', track: 'mercury-play' },
  { t: 'still', image: 's/mercury-port' }, // 氷の大陸のふちの、港の桟橋。沖じゅうを、帆にジャケットの小さな船が遊泳している
  { t: 'caption', text: '水星の、音楽の船の海' },
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  { t: 'say', who: 'フリージー', text: '実はな、音に乗っけると、100倍のパワーを持つ。' },
  { t: 'say', who: 'KIMORIN', text: '百倍。根拠は？' },
  { t: 'say', who: 'フリージー', text: '聴けば、わかる。' },
  { t: 'say', who: 'KIMORIN', text: '……では、聴いてから、計算します。' },
  { t: 'notice', text: 'ここには、この88時間に水星へ飛ばされた曲が、船になって遊泳しています（ダチの分も、ほかの人の分も）。船をタップすると聴けます' },
  { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
  { t: 'say', who: 'フリージー', text: '{neo}の日常も、立派な歌になる。また聴かせてくれ。' },
  // 帆に、知らない誰かのジャケット（青い空の写真）の船が一隻、近づいてくる。明るくて、軽い曲
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },

  // D06-S006 月の工房で、一曲（M-R349: 水星で聴いたあと、Bluenaの門で月の工房へ。KIMORINのチャット → {neo}の番）
  { t: 'scene', id: 'D06-S006' },
  ...toWorkshop(), // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている。となりの作業台で、KIMORINも、うんちピンポンくんとのチャットを開く〕
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、曲を、作れるようになる。' },
  TOLD, // ⑥: from here the song can be made (the Moon atelier too)
  ...learnMagic('song'), // M-R387: {bati}が『ソング魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'say', who: 'OBOLON', text: '今日食べたラーメンが、美味しかった。学校に、遅刻しそうだ。、、、そんな自分の日常を、話せばいい。言葉が、そのまま、歌詞になる。' },
  { t: 'say', who: 'OBOLON', text: 'きのうのアートを、曲の顔に、してもいい。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // Bluenaの上の青い光の球に、小さな棚が、もう一つ。棚の右下に、音符の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（音符）が増えた。作った曲は、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'KIMORIN', text: 'お待ちを。きのうのアートで。……天才の手本です。' },
  { t: 'say', who: 'KIMORIN', text: 'このアートで、泣ける曲を、お願いします。' },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポン♪' },
  // 曲のカード（ジャケットは『プリプリ・ボカン』・−2マナ）。しっとりと悲しい、泣ける曲（音源：docs/story-rewrite/音/kimorin-mercury-1.wav）
  { t: 'se', sound: 'magic' },
  { t: 'say', who: 'KIMORIN', text: '……なんか、違います。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、なら、そう、言え。' },
  { t: 'say', who: 'KIMORIN', text: 'とりあえず、もっと、壮大で、神々しく、感動的に、泣ける曲で、お願いします。……あと、『すね毛楽しい』という歌詞も足してください。' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'なるほど、わかった！　じゃあ、作り直すね！' },
  // 二枚目の曲のカード。壮大で、神々しい、感動の曲が、工房いっぱいに（音源：docs/story-rewrite/音/kimorin-mercury-2.wav）
  { t: 'se', sound: 'magic' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、いい曲だ。' },
  { t: 'say', who: 'KIMORIN', text: '……自分の曲で、泣くとは。' }, // サングラスの下から、涙が、ぽろぽろ
  { t: 'say', who: 'OBOLON', text: '、、、習うより、慣れろ、だ。次は、{name}だ。' },
  {
    t: 'atelier',
    kind: 'song', // きのうのアートに曲をつける／新しく作る → 言葉 → スタイル → 歌詞の下書き → マナ → the card (D06-S006〜S007)
    lines: [
      { t: 'say', who: 'バティ', text: 'このアートが、曲の顔になるね！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、今日あったことから作ろ！' },
      { t: 'say', who: 'バティ', text: '工房は、逃げないよ！' },
      { t: 'say', who: 'バティ', text: 'どんな気持ちだったか、足したかったら、声で言ってみて！　言葉が、そのまま歌詞になるよ！' },
      { t: 'say', who: 'バティ', text: '今日あったこと、話してみて！　言葉が、そのまま歌詞になるよ！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、アートの言葉だけで、歌詞にするね！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、この工房と、窓の地球から、歌詞を考えるね！' },
      { t: 'say', who: 'KIMORIN', text: '地球が、歌詞に。……スケールだけは、大きいですね。' },
      { t: 'say', who: 'バティ', text: 'どんな曲にしたい？　速さとか、雰囲気とか、できるだけ、くわしく教えて！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、言葉に合うのを、ボクが選ぶね！' },
      { t: 'say', who: 'バティ', text: '歌詞は、こんな感じかな！' },
      { t: 'say', who: 'バティ', text: '直したい所があったら、言ってね！' },
      { t: 'say', who: 'バティ', text: '作曲に、マナを少し使うけど、いい？' },
      { t: 'say', who: 'バティ', text: '下書きは、ここに残しておくね！' },
      { t: 'say', who: 'バティ', text: '〈{neo}の言葉〉——ここに、ふしを。' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっと凍っちゃった……。歌詞は残ってるよ。もう1回唱えてもいい？' },
      { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
      // D06-S007 〔もう一回（1回だけ）〕
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
    ],
  },

  // D06-S007 聴いて決める／水星へ飛ばす
  { t: 'scene', id: 'D06-S007' },
  { t: 'notice', text: '曲を、Bluenaの音符の棚にしまいました。{neo}だけの作品集です。誰にも送られていません。Bluenaから、いつでも聴けます' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、作った曲は、飛ばせる。誰に聴かせるかは、{name}が、選べ。' },
  // チャットの曲のカードの下に、ボタンが三つ光る：〔水星に飛ばす〕〔ダチに飛ばす〕〔マイアイランドに飛ばす〕
  { t: 'notice', text: D5_SEND_NOTE },
  { t: 'say', who: 'KIMORIN', text: 'では、私も。' }, // 自分の曲のカードの〔水星に飛ばす〕。曲が、光になって、天井の窓から宇宙へ
  { t: 'se', sound: 'whoosh' },
  ...sendSteps('mercury', {
    planet: [{ t: 'se', sound: 'whoosh' }], // 曲のカードが、光になって、天井の窓から宇宙へ飛んでいく
    dachi: [{ t: 'se', sound: 'whoosh' }],
    mine: [{ t: 'se', sound: 'sparkle' }], // 曲のカードが、すうっと光になって、水星の{neo}のマイアイランドへ
  }),

  // D06-S007b {neo}のマイアイランド（M-R352: 工房のまま、Bluenaのスクリーンで水星を見る）
  ...d5Island(false),

  // D06-S008 水星のスタンプ（工房のスクリーン）→ スクリーンが消える → 月の夜
  ...D5_STAMP,
];

/** the day on the planet's screen of before: played until the planet's switch is on */
export const DAY5_BEFORE: Step[] = journeyNotes(5, DAY5_OLD);

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). Played only when the planet's switch is on (lib/planetHomes.ts, off by default).
 */
/** M-R401 (client 2026-12-03): days 4–6 as one block, in day 3's shape (lib/onboarding/days456.ts) */
export const DAY5_NEW_HOME: Step[] = DAY5_LIGHT;
/** the day as written before M-R401 (kept for reference; not played) */
export const DAY5_BEFORE_MR401: Step[] = journeyNotes(5, withNewHomes(DAY5_OLD, D5_NEW));

/** the day as played: its steps of before, unchanged, until mercury's switch is on */
export const DAY5: Step[] = planetHomeIsNew('mercury', PLANET_HOMES_ENV) ? DAY5_NEW_HOME : DAY5_BEFORE;
