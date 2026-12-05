import type { Step } from './script';
import { DAY6_LIGHT } from './days456';
import { learnMagic } from './magics';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { D6_MIKIE_MOON, D6_NEW, D6_NIGHT, D6_STUDIOS, D6_STUDIOS_FROM, d6Studio, journeyNotes, replaceStretch, withNewHomes } from './newHomeScenes';
import { sendSteps, TOLD, toWorkshop } from './workshop';
import { kimorinBack } from './kimorinBack';

/**
 * DAY 6 【月 → 火星 → 月の工房】 — wip/P04/c01.md D07-S001 → S002 → S004 → S005 → S005b → S007 (M-R349, the planet
 * first; S003 and S006 are cut; the scene ids say D07 but it is day 6).
 *  - the Moon morning, short: OBOLON 「、、、火星へ、遊びに行け。」; at the rocket MIKIE⭐︎DRILL (M-R351) — she names
 *    him KIMORIN⭐︎ (the caption sets the flag: lib/story/kimorinStar.ts) and rides along; the rocket leaves the Moon —
 *    the day's 88 minutes start here ('clock', SYS-S001 ①)
 *  - Mars: ヒポキン and the city of screens with the UFOs (D07-S002: a stranger's UFO); after his oshi screen her new MV
 *    on the towers and she stays on Mars as an oshi (D6_MIKIE_MARS); {bati}「工房に行こう！」
 *  - the Moon workshop through Bluena's gate (the 88 minutes stop there, workshop.ts): OBOLON 「お前は、ついに、映像を、
 *    作れるようになる。」 (TOLD, ⑥); Bluena gains the play-triangle shelf; KIMORIN⭐︎'s 「全部です」 and his slide MV in his
 *    chat, then {neo}'s MV in {bati}'s chat (the 'atelier' step), sent with the card's three buttons (M-R352:
 *    f_send_scope_d07 = planet / dachi / mine). MIKIE⭐︎DRILL waves at the gate and stays on Mars
 *  - still in the workshop (M-R352): Mars on Bluena's screen — KIMORIN⭐︎'s UFO, {neo}'s マイシアター (D07-S005b); that
 *    night {bati} a little see-through (not for f_join_early), the Mars stamp, the fifth slot (Venus), the ticket's star map
 *    and the locked curtain of the Mars Theater (M-R203/M-R204); the screen goes. M-R354: in the Moon temple KIMORIN asks
 *    OBOLON what happens when the mana runs out — Obolo Order, 月に88円, decide after every planet; then the night.
 *    Nothing is made on Mars itself (M-R208).
 */
/** D07-S005's 〔画面：飛ばし先は3つ｜…〕 (M-R352) */
export const D6_SEND_NOTE =
  '飛ばし先は3つ｜〔火星に飛ばす〕みんなが見られます（映像がUFOになり、88時間、火星の未来都市の画面から画面へ飛び、火星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが見られます（UFOは、ダチのスタジオの空へ飛んでいきます）｜〔マイシアターに飛ばす〕{neo}だけが見られます｜どれを選んでも、火星の{neo}のマイシアターにかかります。{neo}は全部、ダチは〔火星〕と〔ダチ〕のもの、ダチでない人は〔火星〕のものだけが見られます｜見られる範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY6_OLD: Step[] = [
  // D07-S001 月の朝／映像が作れる
  { t: 'scene', id: 'D07-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '6日目' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  ...kimorinBack(6), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。' },
  { t: 'say', who: 'OBOLON', text: '、、、火星へ、遊びに行け。' },
  ...D6_MIKIE_MOON, // M-R351: MIKIE⭐︎DRILL at the rocket — KIMORIN becomes KIMORIN⭐︎
  { t: 'action', label: 'ロケットで火星へ' },

  // D07-S002 ヒポキン／UFOの町
  { t: 'scene', id: 'D07-S002' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'sprite', image: ['@bati', 'unchi-pinpon'] },
  { t: 'wait', s: 1.2 },
  // M-R360: no MONBAN on Bluena's screen any more — KIMORIN's guess is said to himself in the rocket
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'Obolo Orderは全員、、、台所にあるもの、なんです。' },
  { t: 'say', who: 'KIMORIN', text: 'たこ焼き、大根、冷蔵庫ときて。次は、電子レンジが、いるのでしょう。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/rocket-mars' },
  { t: 'se', sound: 'whoosh' },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：赤い砂の平原に、塔が何十本も立つ未来都市。塔の壁も、橋の裏も、ぜんぶ画面
  { t: 'still', image: 's/arr-mars-city', fade: 1.2 },
  { t: 'cam', move: 'in', focus: '50% 60%' },
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true }, // the day's 88 minutes start as the rocket lands on the planet (SYS-S001 ①, M-R359)
  { t: 'bgm', track: 'mars' },
  { t: 'caption', text: '火星に着いた' },
  { t: 'cam', move: 'out' },
  { t: 'still', image: 's/mars-screens', fade: 1 }, // 〔背景 mars-city〕
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] }, // 黒い大画面の陰から、カバがのっそり。頭に小さな冠、首からメガホン
  { t: 'caption', text: 'ヒポキンが現れた' },
  { t: 'say', who: 'KIMORIN', text: '……電子レンジでは、ありませんでしたか。' },
  { t: 'say', who: 'ヒポキン', text: '火星へ、ようこそ。' }, // メガホンを下ろして
  { t: 'say', who: 'ヒポキン', text: '火星は、映像の星だ。……見てみろ。' },
  { t: 'se', sound: 'knock' }, // 指をパチン。塔の画面と画面のあいだを、小さなUFOが、何機も、すいすい飛びかう
  { t: 'bgm', track: 'mars-play' },
  { t: 'notice', text: 'ここには、この88時間に火星へ飛ばされた映像が、UFOになって飛んでいます（ダチの分も、ほかの人の分も）。UFOをタップすると、近くの画面で見られます' },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  { t: 'say', who: 'ヒポキン', text: '88時間、飛んだら、UFOは、自分のスタジオへ帰る。' },
  // UFOが一機、すいっと近づく。KIMORINがタップすると、空いっぱいに、知らない誰かの映像（夜の海辺を、自転車で走る一本）
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },

  // D07-S004 撮影のチュートリアル — となりのチャットで、KIMORINが先に話している
  { t: 'scene', id: 'D07-S004' },
  // M-R352: 〔MIKIE⭐︎DRILLは、門の前で手をふって、火星に残る〕 (no rocket home any more)
  { t: 'sprite', image: 'mikie' },
  { t: 'se', sound: 'sparkle' },
  { t: 'wait', s: 1.4 },
  ...toWorkshop(), // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている。となりの作業台で、KIMORINも、うんちピンポンくんとのチャットを開く〕
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、映像を、作れるようになる。' },
  TOLD, // ⑥: from here the video can be made (the Moon atelier too)
  ...learnMagic('movie'), // M-R387: {bati}が『ムービー魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'say', who: 'OBOLON', text: 'きのうの曲に、映像をつける。MVだ。、、、カメラは、いらない。撮りたい場面を、話せばいい。' },
  { t: 'say', who: 'KIMORIN', text: '話すだけで、映画が撮れる。……監督の仕事が、なくなりますね。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // Bluenaの上の青い光の球に、小さな棚が、もう一つ。棚の右下に、再生の三角の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（再生の三角）が増えた。作った映像は、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '曲は、もちろん『プリプリ・ボカン』。最初の場面は……炎の中から現れる私。いえ、雷の中……いえ、夜明けの崖の上……全部です。' },
  { t: 'say', who: 'OBOLON', text: '、、、全部は、映らない。一つだけだ。' },
  // D07-S005 となりのチャットで、KIMORINのMVのカードができる。赤い丘に巨大な金色の滑り台。『プリプリ・ボカン』のバラード、ボカーン！
  { t: 'se', sound: 'crackers' },
  { t: 'say', who: 'OBOLON', text: '、、、いい画だ。' },
  {
    t: 'atelier',
    kind: 'video', // 曲のカード → 場面を話す（〔おまかせ〕）→ 三つの場面 → 最初の場面 → 注文 → マナ → the MV card (〔もう一回（1回だけ）〕)
    lines: [
      { t: 'say', who: 'バティ', text: '今日は、MVだね！　どの曲にする？' },
      { t: 'say', who: 'バティ', text: 'どんな場面を見たい？　話してみて。' },
      { t: 'say', who: 'バティ', text: 'じゃあ、曲の景色から考えるね！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、三つの場面にするね！' },
      { t: 'say', who: 'バティ', text: '最初の場面は、{neo}が決めて！' },
      // 〔曲の景色から〕〔木星のアートから〕〔{neo}が歩いてくる〕〔真っ暗から〕 (f_d07_first_frame)
      { t: 'say', who: 'バティ', text: '定番だね！　見る人が、迷わない！' },
      { t: 'say', who: 'バティ', text: '自分の絵から入るの、いいね！' },
      { t: 'say', who: 'バティ', text: '主役が先だね！' },
      { t: 'say', who: 'バティ', text: '黒から入るの、渋い！' },
      { t: 'say', who: 'バティ', text: 'カメラの動きとか、色とか、注文があったら、言ってね！' },
      { t: 'say', who: 'OBOLON', text: '、、、カメラの動きも、魔法の言葉の、うちだ。' },
      { t: 'say', who: 'バティ', text: '撮影に、マナを使うけど、いい？' },
      { t: 'say', who: 'バティ', text: '場面は、ここに残しておくね！' },
      { t: 'say', who: 'バティ', text: '〈{neo}の場面〉——ここに、ひかりを。' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっとぶれちゃった……。場面は残ってるよ。もう1回唱えてもいい？' },
      { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
      { t: 'say', who: 'バティ', text: 'できたー！　{neo}が主役だよ！' },
      { t: 'say', who: 'OBOLON', text: '、、、飛ばす前に、〔再生〕で、見ろ。最初に見るのは、作った者だ。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
    ],
  },

  // D07-S005 再生して見て、火星へ飛ばす
  { t: 'scene', id: 'D07-S005' },
  { t: 'notice', text: 'MVを、Bluenaの再生の三角の棚にしまいました。{neo}だけが見られます' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、作った映像は、飛ばせる。誰に見せるかは、{name}が、選べ。' },
  // チャットのMVのカードの下に、ボタンが三つ光る：〔火星に飛ばす〕〔ダチに飛ばす〕〔マイシアターに飛ばす〕
  { t: 'notice', text: D6_SEND_NOTE },
  { t: 'say', who: 'KIMORIN', text: 'では、私も。' }, // 滑り台の一本のカードの〔火星に飛ばす〕
  { t: 'se', sound: 'whoosh' },
  ...sendSteps('mars', {
    planet: [{ t: 'se', sound: 'whoosh' }], // {neo}の一本から、UFOが一機、映像をぶら下げて、天井の窓から宇宙へ
    dachi: [{ t: 'se', sound: 'whoosh' }],
    mine: [{ t: 'se', sound: 'sparkle' }], // 映像が、すうっと光になって、火星の{neo}のマイシアターへ
  }),

  // D07-S005b {neo}のマイシアター（M-R352: 工房のまま、Bluenaのスクリーンで火星を見る）
  ...d6Studio(false),

  // D07-S007 火星のスタンプ／切符の裏（工房のスクリーン）→ スクリーンが消える → M-R354: 月の神殿でOBOLONの話 → 月の夜
  ...D6_NIGHT,
];

/** the day on the planet's screen of before: played until the planet's switch is on */
export const DAY6_BEFORE: Step[] = journeyNotes(6, DAY6_OLD);

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). Played only when the planet's switch is on (lib/planetHomes.ts, off by default).
 */
/** M-R401 (client 2026-12-03): days 4–6 as one block, in day 3's shape (lib/onboarding/days456.ts) */
export const DAY6_NEW_HOME: Step[] = DAY6_LIGHT;
/** the day as written before M-R401 (kept for reference; not played) */
export const DAY6_BEFORE_MR401: Step[] = journeyNotes(6, withNewHomes(replaceStretch(DAY6_OLD, 'D07-S002', D6_STUDIOS, { from: D6_STUDIOS_FROM }), D6_NEW));

/** the day as played: its steps of before, unchanged, until mars's switch is on */
export const DAY6: Step[] = planetHomeIsNew('mars', PLANET_HOMES_ENV) ? DAY6_NEW_HOME : DAY6_BEFORE;
