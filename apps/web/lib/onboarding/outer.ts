import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { learnMagic } from './magics';
import { kimorinBack } from './kimorinBack';
import { oshiNote } from './newHomeScenes';
import { SEND_SCOPE_FLAGS } from '@obolo/shared';
import { moonNight, onlyPlanet, projection, screenGone, sendSteps, TOLD, toWorkshop, unlessMine } from './workshop';
import type { Speaker, Step } from './script';
import { DAY8_LIGHT, DAY9_LIGHT, DAY10_LIGHT } from './days7to10';

/**
 * The first journey's days 8–10 (story M-R341, 2026-11-27; handoff planets-08; script wip/P05m/c01.md, reordered as
 * 「最初の旅 8日目〜10日目」): the three outer planets are visited BEFORE becoming Obolo Order —
 *   8 冥王星 (stories: クロコパトラ) · 9 海王星 (games: オニモンク) · 10 天王星 (goods: MONBAN, who talks about money:
 *   making goods and showing them in your shop is for everyone, ordering the real thing is for an Obolo Order —
 *   〔購入〕 wears a lock) — and day 11 is the Eclipse (lib/onboarding/day11.ts), whose end is M-END-S001 below.
 * Each day: the Moon morning (KIMORIN, the star map's lock opens) → the rocket (the day's 88 minutes start) → the
 * resident says in a word how works live on this planet, and a sample (Pluto: one of the sky's lights; Uranus: obolo商店
 * and MONBAN's money talk, M-R349) → {bati}「工房に行こう！」 → through Bluena's gate to the Moon workshop (the 88 minutes
 * stop): OBOLON 「お前は、ついに、〜を、作れるようになる。」 (lib/onboarding/workshop.ts) → make it (the { t: 'l2', what:
 * 'm-…' } screens, components/after) → into Bluena → back on the planet, 〔公開する〕 → 「では、私も今日はここまで。」 →
 * the 24 hours.
 * Every character line is the script's line, word for word (scripts/story-sync.ts checks these against the M- scenes).
 *
 * These days were the three days AFTER joining until M-R341 (lib/onboarding/after.ts, with other residents and
 * another order); those stay as they were for the accounts of the eight-day journey only (shared lap2Applies).
 *
 * Two versions, like days 3–7 (M-R343): DAYn_BEFORE tells the planet over its stills (played while the planet's switch
 * is off); DAYn_NEW_HOME opens the planet's NEW home in the same form as days 3–7 — the resident's place (`host`), then
 * {neo}'s own place (`neo`, until the door is opened) — with the script's words as they are (the script has no lines
 * written for these two moments yet, so the 'home' steps stand where its words point at the places). The lines are the
 * same in both; only the screen notes that describe the screens of before are left out of the new-home days.
 * The 〔推しになった〕 notes and the stamps are in both (M-R343).
 */

/** day 8's screen note of the stills-version: it names 〔本の空〕〔my図書館〕 and the balloon ride, which the new home does not have */
const PLUTO_OLD_NOTE = '冥王星｜下に〔本の空〕〔マイライブラリー〕。行きたい場所をタップすると、気球でそこまで渡ります。図書館の形は、あとで{bati}と話して変えられます';
/** M-R349: Pluto's sample — one of the sky's lights is read (the script's 〔画面〕) */
const PLUTO_SKY_NOTE = '空の灯りをタップすると、その物語が読めます';
const NEPTUNE_BYE = 'よう遊んだのう。明日は、天王星じゃ。最後の星じゃな。';

/** Pluto's resident (her standing picture: onboarding/crocopatra.webp) */
const CROCO: Speaker = 'クロコパトラ';

/** 〔画面：〇〇が、{neo}の推しになった｜…〕 — whichever home the planet has (M-R343) */
function oshi(who: string): Step[] {
  return [{ t: 'se', sound: 'sparkle' }, { t: 'notice', text: oshiNote(who) }];
}

/** 〔{neo}の金色の切符に、〇〇のスタンプが、ぽん、と押される〕 — on arrival (M-R343: the ticket has eight slots) */
function stamp(planet: 'pluto' | 'neptune' | 'uranus'): Step[] {
  return [{ t: 'se', sound: 'stamp' }, { t: 'ticket', stamp: planet }];
}

/** steps put right after the first 'say' (or 'notice') whose text is `text` */
function afterSay(steps: readonly Step[], text: string, extra: Step[]): Step[] {
  let done = false;
  return steps.flatMap((s): Step[] => {
    if (!done && (s.t === 'say' || s.t === 'notice') && s.text === text) {
      done = true;
      return [s, ...extra];
    }
    return [s];
  });
}
/** steps put right before the first 'say' whose text is `text` */
function beforeSay(steps: readonly Step[], text: string, extra: Step[]): Step[] {
  let done = false;
  return steps.flatMap((s): Step[] => {
    if (!done && s.t === 'say' && s.text === text) {
      done = true;
      return [...extra, s];
    }
    return [s];
  });
}

/**
 * the rocket from the Moon to today's planet — the day's 88 minutes start as it lands (SYS-S001 ①, M-R359: days 3–10 count
 * from the morning's rocket; they stop in the Moon workshop, lib/onboarding/workshop.ts)
 */
function rocket(arrive: string, image: string): Step[] {
  return [
    { t: 'action', label: 'ロケットに乗る' },
    { t: 'sprite', image: null },
    { t: 'bgm', track: 'space' },
    { t: 'se', sound: 'rocket' },
    { t: 'still', image: 's/rocket-space' },
    { t: 'wait', s: 1.2 },
    { t: 'se', sound: 'arrive' },
    // 到着カット（止め絵＋ゆっくりしたカメラ） + 〔テロップ：〇〇に着いた〕
    { t: 'arrive', image, caption: arrive },
    { t: 'clock', on: true }, // M-R359: counted from the rocket's arrival on the planet

    { t: 'cam', move: 'in' },
  ];
}

/** M-R352: the three sends' screens of days 8–10 (〔画面：飛ばし先は3つ｜…〕) */
const PLUTO_SEND_NOTE =
  '飛ばし先は3つ｜〔冥王星に飛ばす〕みんなが読めます（お話が氷の結晶の本になり、冥王星の空に灯りがひとつともり、冥王星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが読めます｜〔マイライブラリーに飛ばす〕{neo}だけが読めます｜どれを選んでも、冥王星の{neo}のマイライブラリー（{neo}の図書館）の棚に並びます。〔冥王星〕と〔ダチ〕の本は、{neo}の顔のフクロウが抱えて、ダチの空をとび、また棚に戻ります。{neo}は全部、ダチは〔冥王星〕と〔ダチ〕のもの、ダチでない人は〔冥王星〕のものだけが読めます｜読める範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';
const NEPTUNE_SEND_NOTE =
  '飛ばし先は3つ｜〔海王星に飛ばす〕みんなが遊べます（深海の都のゲームセンターに、{neo}の館が並び、海王星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが遊べます｜〔マイパレスに飛ばす〕{neo}だけが遊べます｜どれを選んでも、海王星の{neo}のマイパレス（{neo}の館）に入ります。{neo}は全部、ダチは〔海王星〕と〔ダチ〕のもの、ダチでない人は〔海王星〕のものだけが遊べます｜遊べる範囲は、あとからプロフィールで変えられます｜遊ぶのにも、飛ばすのにも、マナは使いません。点数の順位や、人と比べる数は出ません';
const URANUS_SEND_NOTE =
  '飛ばし先は3つ｜〔天王星に飛ばす〕みんなが見られます（天王星の町に並び、天王星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが見られます（〔ダチの店〕から訪ねてきたダチに見えます）｜〔マイショップに飛ばす〕{neo}だけが見られます｜どれを選んでも、天王星の{neo}のマイショップ（{neo}のお店）の棚に並びます。注文はしません。{neo}は全部、ダチは〔天王星〕と〔ダチ〕のもの、ダチでない人は〔天王星〕のものだけが見られます｜見られる範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

// ---------------------------------------------------------------------------------------------------------------
// 8日目 — 冥王星（物語の星）
// ---------------------------------------------------------------------------------------------------------------
export const DAY8_BEFORE: Step[] = [
  // M-PLUTO-S001 物語の星
  { t: 'scene', id: 'M-PLUTO-S001' },
  { t: 'bgm', track: 'morning' },
  { t: 'still', image: 's/moon-temple' }, // 〔背景 moon-temple（仮）〕
  { t: 'caption', text: '8日目' },
  { t: 'sprite', image: 'kimorin-sun' },
  ...kimorinBack(8), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。……今日は、冥王星だそうです。' },
  // {neo}のBluenaが光る。正方形のスクリーンに、切符の裏の星図。錠の印のついた三つの星のうち、白い小さな星の錠が、かちり、と外れる
  { t: 'se', sound: 'blip' },
  { t: 'ticket', flip: true, unlock: 'pluto' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: '冥王星が開いた' },
  // 太陽からいちばん遠い、小さな冥王星→白い氷の平原、六角形の結晶に眠る本→暗い空の小さな灯り→三輪のバイカ（s/pluto-plain, M-R251 review）
  ...rocket('冥王星に着いた', 's/pluto-plain'),
  // M-R352: the arrival stamp is pressed after the send, in the workshop
  { t: 'bgm', track: 'night' },
  // 氷の平原に、気球が一つ降りてくる。かごから、ワインレッドのドレスのワニの貴婦人が、扇子をひらいて降りてくる。頭に小さなティアラ
  { t: 'sprite', image: 'crocopatra' },
  { t: 'say', who: CROCO, text: 'あら。冥王星へ、ようこそ、{neo}。わたくし、クロコパトラ。この星の書庫を、おあずかりしておりますの。' },
  { t: 'say', who: CROCO, text: '冥王星は、物語の星。' },
  { t: 'say', who: CROCO, text: '空の灯りは、ぜんぶ、どなたかの物語ですのよ。' }, // 扇子で空を指して
  // {neo}が、空の灯りの一つに触れる。氷の結晶の本が、ふわりと降りてきて、表紙が開く。どなたかの、短いお話（M-R349）
  { t: 'notice', text: PLUTO_SKY_NOTE },
  // 平原のはしに、{neo}の名前の札がかかった、小さな氷の書庫。中の棚は、まだ空いている
  { t: 'say', who: CROCO, text: 'こちらが、{neo}の図書館。公開なさった本が、ここに並びますわ。お書きになるのは、月の工房ですわ。' },
  ...oshi('クロコパトラ'),
  { t: 'notice', text: PLUTO_OLD_NOTE },

  // M-PLUTO-S002 お話を書いて、空に灯す
  { t: 'scene', id: 'M-PLUTO-S002' },
  // 氷の平原のまん中に、大きな本の形の氷の台。開いたページは、まだ白い
  { t: 'say', who: CROCO, text: 'お話は、{bati}とお話しして、お書きになるのよ。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },
  // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている〕 白い石の机に、開いた本。羽ペンが一本、ひとりでに立っている
  ...toWorkshop(),
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、物語を、作れるようになる。' },
  TOLD, // ⑥: from here the story can be made (the Moon atelier too)
  ...learnMagic('book'), // M-R387: {bati}が『ブック魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // {neo}のBluenaの上の青い光の球に、小さな棚が一つ、ふわりと浮かぶ。棚の右下に、本の形の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（物語）が増えた。作った物語は、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: '@bati' },
  { t: 'label', id: 'p-ask' },
  { t: 'say', who: 'バティ', text: 'どんなお話にする？　だれが、どこで、何をするのか、できるだけ、くわしく教えて！' },
  { t: 'sprite', image: null },
  // 〔画面：月の工房｜開いた本（お話）が選ばれた状態で開きます｜〔🎙 話してみよう〕｜〔おまかせ〕｜〔旅で作ったものから〕…〕 (the choice shows the rest)
  { t: 'notice', text: '〔旅で作ったものから〕（Bluenaの中のコロリンの言葉・アート・曲を、お話の材料にできます）' },
  {
    t: 'choice',
    key: 'pluto_pick',
    options: [
      { label: '話してみる', goto: 'p-talk' },
      { label: '旅で作ったものから', goto: 'p-trip' },
      { label: 'おまかせ', goto: 'p-auto' },
      { label: '今日は書かない', goto: 'p-none' },
    ],
  },
  { t: 'label', id: 'p-talk' },
  { t: 'set', key: 'f_m_pluto_story', value: 'talk' },
  { t: 'goto', id: 'p-seed' },
  { t: 'label', id: 'p-trip' },
  { t: 'set', key: 'f_m_pluto_story', value: 'trip' },
  { t: 'goto', id: 'p-seed' },
  { t: 'label', id: 'p-auto' },
  { t: 'set', key: 'f_m_pluto_story', value: 'auto' },
  { t: 'label', id: 'p-seed' },
  // 〔🎙 話してみよう〕／Bluenaから一枚選ぶ（光の糸がページへ）／{bati}がお話の種を選ぶ
  { t: 'l2', what: 'm-story-seed' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'じゃあ、スペルは、こうなるね！' },
  { t: 'sprite', image: null },
  { t: 'l2', what: 'm-story-cards' }, // スペルの札が並ぶ｜下に〔✏️ スペルを組み替える〕
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'このスペルで、お話を書くよ。マナを少し使うけど、いい？' },
  { t: 'choice', key: 'pluto_use', options: [{ label: '使う', goto: 'p-write' }, { label: 'やめる（話し直す）', goto: 'p-ask' }] },
  { t: 'label', id: 'p-write' },
  // バティのおなかが、ぽう、と光る。空中に光の円
  { t: 'se', sound: 'magic' },
  { t: 'say', who: 'バティ', text: '〈{neo}のお話〉——ここに、かたちを。' },
  { t: 'sprite', image: null },
  // 羽ペンが走りだす。開いたページに、字が流れこむ → 〔画面：お話ができました｜題と本文｜〔▶ 読む〕｜〔🖼 絵本にする〕〕
  { t: 'l2', what: 'm-story-write' },
  { t: 'choice', key: 'pluto_book', options: [{ label: 'このお話にする', goto: 'p-text' }, { label: '絵本にする', goto: 'p-make' }] },
  { t: 'label', id: 'p-make' },
  { t: 'set', key: 'f_m_pluto_picturebook', value: 'make' },
  // ページがひとりでにめくれる → ページごとに絵の作り方を選ぶ → 表紙に、一枚目の絵
  { t: 'l2', what: 'm-picturebook' },
  { t: 'caption', text: '絵本ができた' },
  { t: 'goto', id: 'p-kept' },
  { t: 'label', id: 'p-text' },
  { t: 'set', key: 'f_m_pluto_picturebook', value: 'text' },
  { t: 'label', id: 'p-kept' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
  { t: 'sprite', image: null },
  // M-R352: 工房の白い壁に、Bluenaのスクリーン。スクリーンの中に、冥王星の氷の平原。クロコパトラが、扇子をひらいて立っている
  ...projection('s/pluto-plain', 'night'),
  { t: 'sprite', image: 'crocopatra' },
  { t: 'say', who: CROCO, text: '次は、公開ですわ。' },
  { t: 'sprite', image: null },
  // チャットのお話のカードの下に、ボタンが三つ光る：〔冥王星に飛ばす〕〔ダチに飛ばす〕〔マイライブラリーに飛ばす〕
  { t: 'notice', text: PLUTO_SEND_NOTE },
  ...sendSteps('pluto'),
  // ボタンを押す。レンズの光がスクリーンの中の{neo}の図書館の棚に届き、お話が氷の結晶の本になって棚に収まる（絵本ならとなりに絵本の結晶）
  { t: 'l2', what: 'm-publish-book' },
  // （planet）暗い空に、小さな灯りが、ひとつ、ともる。（planet・dachi）{neo}の顔のフクロウが本を抱えて、暗い空へ
  ...unlessMine('pluto', 'p-owl', [{ t: 'se', sound: 'whoosh' }]),
  ...onlyPlanet('pluto', 'p-lit', [{ t: 'se', sound: 'sparkle' }, { t: 'sprite', image: 'crocopatra' }, { t: 'say', who: CROCO, text: 'まあ、灯りましたわ！' }]),
  { t: 'goto', id: 'p-kimorin' },
  { t: 'label', id: 'p-none' },
  { t: 'set', key: 'f_m_pluto_story', value: 'none' },
  { t: 'set', key: SEND_SCOPE_FLAGS.pluto.key, value: 'nobook' },
  ...projection('s/pluto-plain', 'night'), // スクリーンの中に、冥王星の氷の平原。クロコパトラ
  { t: 'sprite', image: 'crocopatra' },
  { t: 'say', who: CROCO, text: 'お書きにならない日も、あってよろしくてよ。ページは、逃げませんわ。' },
  { t: 'label', id: 'p-kimorin' },
  // となりの作業台で、KIMORINが、うんちピンポンくんとのチャットに向かって、長いこと話している
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'bgm', track: 'comedy' },
  { t: 'say', who: 'KIMORIN', text: '……では、私も、一冊。自伝です。題は『天才の一生』。' },
  { t: 'l2', what: 'kimorin-life' }, // KIMORINのチャットに、字が浮かぶ。三行で、止まる
  // サングラスが、鼻先までずり落ちる
  { t: 'say', who: 'KIMORIN', text: '……三行やん。なんやこれ。' },
  // こほん。サングラスを、指でかけ直す
  { t: 'say', who: 'KIMORIN', text: '……失礼。要点だけに、なりましたね。' },
  { t: 'bgm', track: 'night' },
  ...stamp('pluto'), // {neo}の金色の切符に、冥王星のスタンプが、ぽん、と押される
  { t: 'sprite', image: ['crocopatra', 'kimorin-sun'] },
  { t: 'say', who: CROCO, text: '次は、海王星ですわ。' },
  ...screenGone('pluto', '海王星は、明日ひらきます。冥王星で、お話や絵本を公開する、図書館を見て回ることは、このあとも自由にできます。冥王星の{neo}のマイライブラリーには、ホームの地図から、いつでも遊びに行けます'),
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'では、私も今日はここまで。' },
  { t: 'set', key: 'f_m_pluto_done', value: 'true' },
  ...moonNight(),
];

// ---------------------------------------------------------------------------------------------------------------
// 9日目 — 海王星（ゲームの星）
// ---------------------------------------------------------------------------------------------------------------
export const DAY9_BEFORE: Step[] = [
  // M-NEPTUNE-S001 深海の都／『ナガレを越えて』
  { t: 'scene', id: 'M-NEPTUNE-S001' },
  { t: 'bgm', track: 'morning' },
  { t: 'still', image: 's/moon-temple' }, // 〔背景 moon-temple（仮）〕
  { t: 'caption', text: '9日目' },
  { t: 'sprite', image: 'kimorin-sun' },
  ...kimorinBack(9), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。……今日は、海王星。海の底だそうです。' },
  // {neo}のBluenaが光る。切符の裏の星図で、深い青の星の錠が、かちり、と外れる
  { t: 'se', sound: 'blip' },
  { t: 'ticket', flip: true, unlock: 'neptune' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: '海王星が開いた' },
  // 深い青の海王星、白い嵐の渦→潜水艇が沈んでいく→海の底のネオン→沈んだ都（s/neptune-town stands in: no deep-sea picture yet）
  ...rocket('海王星に着いた', 's/neptune-town'),
  // M-R352: the arrival stamp is pressed after the send, in the workshop
  { t: 'bgm', track: 'night' },
  // 都のまん中に、巻き貝の形の建物。入口のまわりだけ、ネオンが灯っている。看板『ナガレを越えて』
  // 巻き貝の館の入口に、背の高い鬼のお坊さん。青いうろこの肌に、青く光る目。笠にまるいゴーグル。肩に、画面のついた古いラジカセ
  { t: 'sprite', image: 'onimonk' },
  { t: 'say', who: 'オニモンク', text: '海王星へ、ようこそ。わしは、オニモンク。この都の、遊びの番人じゃ。' },
  { t: 'say', who: 'オニモンク', text: '海王星は、ゲームの星。月の工房で作った遊びが、ここで館になって、灯りがともるのじゃ。' },
  ...oshi('オニモンク'),
  // 潜水艇の中の札
  { t: 'sprite', image: null },
  { t: 'notice', text: '『ようこそ。ここは、ゲームの星。深海の都の、結社のゲームセンター。建物の一つ一つが、遊びの館。何度でも、潜りに来ていい。』' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……海の底に、遊ぶためだけの都、ですか。' },
  { t: 'sprite', image: null },
  // 巻き貝の館の奥の丸い部屋。壁いっぱいの画面に、すごろくの地図。星のマスが並び、灰色の嵐がゆっくり回っている
  { t: 'still', image: 's/neptune-islands', fade: 0.8 },
  { t: 'notice', text: '『ナガレを越えて』｜結社が作った、遊べる見本です。主人公は、{neo}の小さな姿。1ステージ1〜2分。失敗しても、その場からやり直せます。結果は「クリア」だけが出ます。遊ぶのに、マナは使いません' },
  { t: 'choice', key: 'neptune_pick', options: [{ label: '遊んでみる', goto: 'n-trial' }, { label: '今は、見るだけ', goto: 'n-none' }] },
  { t: 'label', id: 'n-trial' },
  // 地図の土星のマスに、小さな{neo}が乗る → 土星のステージ（〈次〉〈まだ見てるの？〉…）→ コロリンが歌う → 〔画面：クリア〕
  { t: 'l2', what: 'm-nagare' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '……{neo}の声で、遊べた！' },
  { t: 'goto', id: 'n-join' },
  { t: 'label', id: 'n-none' },
  { t: 'set', key: 'f_m_neptune_trial', value: 'none' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……では、また今度。館は、逃げませんね。' },
  { t: 'label', id: 'n-join' },
  { t: 'sprite', image: null },

  // M-NEPTUNE-S002 {neo}のゲームを作る
  { t: 'scene', id: 'M-NEPTUNE-S002' },
  // 巻き貝の館を出る。灯りの入っていない、小さな貝の建物がいくつも並んでいる
  { t: 'still', image: 's/neptune-town', fade: 0.8 },
  { t: 'sprite', image: 'onimonk' },
  { t: 'say', who: 'オニモンク', text: 'ここに並ぶ遊びは、みんなが、月の工房で作ったものじゃ。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'ねえ、{neo}。{neo}の曲と絵で、ちっちゃいゲーム、作ってみない？' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },
  // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている〕 作業台の上に、Bluenaの中の作品が並ぶ
  ...toWorkshop(),
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、ゲームを、作れるようになる。' },
  TOLD, // ⑥: from here the game can be made (the Moon atelier too)
  ...learnMagic('game'), // M-R387: {bati}が『ゲーム魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // {neo}のBluenaの上の青い光の球に、小さな棚が一つ、ふわりと浮かぶ。棚の右下に、コントローラーの形の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（ゲーム）が増えた。作ったゲームは、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: '@bati' },
  { t: 'label', id: 'n-ask' },
  { t: 'say', who: 'バティ', text: 'どんなゲームにする？　だれが、何をして、どうなったら勝ちか、できるだけ、くわしく教えて！' },
  { t: 'sprite', image: null },
  {
    t: 'choice',
    key: 'neptune_game_pick',
    options: [
      { label: '話してみる', goto: 'n-talk' },
      { label: 'おまかせ', goto: 'n-auto' },
      { label: '今は作らない', goto: 'n-nogame' },
    ],
  },
  { t: 'label', id: 'n-talk' },
  { t: 'set', key: 'f_m_neptune_game', value: 'talk' },
  { t: 'goto', id: 'n-seed' },
  { t: 'label', id: 'n-auto' },
  { t: 'set', key: 'f_m_neptune_game', value: 'auto' },
  { t: 'label', id: 'n-seed' },
  { t: 'l2', what: 'm-game-seed' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'じゃあ、スペルは、こうなるね！' },
  { t: 'sprite', image: null },
  { t: 'l2', what: 'm-game-cards' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'このスペルで、ゲームを作るよ。マナを少し使うけど、いい？' },
  { t: 'choice', key: 'neptune_use', options: [{ label: '使う', goto: 'n-make' }, { label: 'やめる（話し直す）', goto: 'n-ask' }] },
  { t: 'label', id: 'n-make' },
  { t: 'se', sound: 'magic' },
  { t: 'say', who: 'バティ', text: '〈{neo}のゲーム〉——ここに、かたちを。' },
  { t: 'sprite', image: null },
  // アートが広がり、曲が鳴りだし、音符が降ってきて、コロリンが受け止める → 〔画面：ゲームができました｜〔▶ 遊んでみる〕〔🎙 話して直す〕〕
  { t: 'l2', what: 'm-game-play' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
  { t: 'sprite', image: null },
  // M-R352: 工房の白い壁に、Bluenaのスクリーン。海王星の深海の都。巻き貝の館の前に、オニモンク。まわりに、灯りの入っていない貝の建物
  ...projection('s/neptune-town', 'night'),
  // チャットのゲームのカードの下に、ボタンが三つ光る：〔海王星に飛ばす〕〔ダチに飛ばす〕〔マイパレスに飛ばす〕
  { t: 'notice', text: NEPTUNE_SEND_NOTE },
  ...sendSteps('neptune'),
  // ボタンを押す。レンズの光がスクリーンの中の海の底へ。貝の建物に、ネオンが灯る。看板に〈{neo}のゲームの題〉
  { t: 'l2', what: 'm-publish-game' },
  // （planet・dachi）となりの作業台で、KIMORINが、スクリーンの中の{neo}の館をタップする
  ...unlessMine('neptune', 'n-play', [
    { t: 'sprite', image: 'kimorin-sun' },
    { t: 'bgm', track: 'comedy' },
    { t: 'say', who: 'KIMORIN', text: '……では、遊ばせていただきます。' },
    // KIMORINの小さな姿が、音符を一つ、受けそこなう。また一つ。また一つ
    { t: 'se', sound: 'boing' },
    { t: 'say', who: 'KIMORIN', text: '……もう一回。' },
    { t: 'se', sound: 'boing' }, // また受けそこなう
    { t: 'say', who: 'KIMORIN', text: '……もう一回だけ、やらせてほしいケン。' },
    // こほん
    { t: 'say', who: 'KIMORIN', text: '……失礼。研究の、ためです。' },
    { t: 'bgm', track: 'night' },
  ]),
  { t: 'goto', id: 'n-end' },
  { t: 'label', id: 'n-nogame' },
  { t: 'set', key: 'f_m_neptune_game', value: 'none' },
  { t: 'set', key: SEND_SCOPE_FLAGS.neptune.key, value: 'nogame' },
  ...projection('s/neptune-town', 'night'), // スクリーンの中に、海王星の深海の都。巻き貝の館の前に、オニモンク
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……作るのは、いつでも。都は、逃げませんね。' },
  { t: 'label', id: 'n-end' },
  { t: 'set', key: 'f_m_neptune_done', value: 'true' },
  { t: 'sprite', image: null },
  ...stamp('neptune'), // {neo}の金色の切符に、海王星のスタンプが、ぽん、と押される
  { t: 'sprite', image: 'onimonk' },
  { t: 'say', who: 'オニモンク', text: NEPTUNE_BYE },
  ...screenGone('neptune', '天王星は、明日ひらきます。海王星で、ゲームを作って公開する、館を見て回ることは、このあとも自由にできます。海王星の{neo}のマイパレスには、ホームの地図から、いつでも遊びに行けます'),
  ...moonNight(),
];

// ---------------------------------------------------------------------------------------------------------------
// 10日目 — 天王星（グッズの星）
// ---------------------------------------------------------------------------------------------------------------
export const DAY10_BEFORE: Step[] = [
  // M-URANUS-S001 天王星の町／obolo商店（M-R349）
  { t: 'scene', id: 'M-URANUS-S001' },
  { t: 'bgm', track: 'morning' },
  { t: 'still', image: 's/moon-temple' }, // 〔背景 moon-temple（仮）〕
  { t: 'caption', text: '10日目' },
  { t: 'sprite', image: 'kimorin-sun' },
  ...kimorinBack(10), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。……今日は、天王星。最後の星だそうです。' },
  // {neo}のBluenaが光る。正方形のスクリーンに、切符の裏の星図。錠の印のついた三つの星のうち、青緑の星の錠が、かちり、と外れる
  { t: 'se', sound: 'blip' },
  { t: 'ticket', flip: true, unlock: 'uranus' },
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: '天王星が開いた' },
  // 青緑にかすむ天王星→雲の上の野原、点々と並ぶ小さな店→縄の橋を渡る気球→まん中の浮島に看板『obolo商店』
  ...rocket('天王星に着いた', 's/uranus-field'),
  // M-R352: the arrival stamp is pressed in the workshop, after making
  { t: 'bgm', track: 'monban' },
  // 雲の上の野原に、黒い煙が湧く。黒いフードの長いローブ。額に金色の目がひとつ。MONBANが現れる
  { t: 'se', sound: 'smoke' },
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  { t: 'say', who: 'MONBAN', text: '……天王星へ、ようこそ…。' }, // M-R360: every planet's resident greets on arrival
  { t: 'say', who: 'KIMORIN', text: '……門番さん？　門は、いいのですか？' },
  { t: 'say', who: 'MONBAN', text: '天王星は…俺の…受け持ちだ…。' },
  { t: 'say', who: 'MONBAN', text: '天王星は…グッズの星だ…。月の工房で作ったグッズが…この町で…品物になって並ぶ…。' },
  ...oshi('MONBAN'),
  // M-R349: obolo商店 before the making — 気球が、縄の橋を渡って、まん中の浮島へ。obolo商店。店番はいない。棚に、公式のグッズと住人たちのグッズの見本。どの品にも『受注生産』の札
  { t: 'se', sound: 'whoosh' },
  { t: 'still', image: 's/uranus-shop', fade: 0.8 },
  { t: 'sprite', image: 'monban' },
  { t: 'say', who: 'MONBAN', text: '品物に触ると…札が出る…。見るだけなら…ただだ…。' },
  { t: 'sprite', image: null },
  {
    t: 'notice',
    text: 'obolo商店｜品物に触ると札が出ます（作った人・素材・大きさ・『受注生産：注文が入ってから作って届けます』）。〔購入〕を押した時だけ、買う画面が開きます。支払いはお金で、月額88円とは別の料金です。売り買いに、マナは使いません',
  },
  {
    t: 'choice',
    key: 'uranus_shop_pick',
    options: [
      { label: '棚の品物に触ってみる', goto: 'u-look' },
      { label: '今はいい', goto: 'u-skip' },
    ],
  },
  { t: 'label', id: 'u-look' },
  { t: 'set', key: 'f_m_uranus_shop', value: 'look' },
  // M-R343: someone who became Obolo Order early (f_join_early) has 〔購入〕 without the lock and MONBAN's other line
  { t: 'branch', key: 'f_join_early', cases: { true: 'u-look-order' }, otherwise: 'u-look-lock' },
  { t: 'label', id: 'u-look-lock' },
  // {neo}が、たこ焼き柄のトートバッグに触る。札が開く。いちばん下に〔購入〕。いまは鍵の印がついている — pressed while locked:
  // 〔画面：本物のグッズの注文は、Obolo Orderになってからできます。見て回るのと、お店に並べるのは、いまもできます〕 (the screen's own words)
  { t: 'l2', what: 'm-shop-locked' },
  { t: 'sprite', image: 'monban' },
  { t: 'say', who: 'MONBAN', text: '注文すれば…本物が…家に届く…。だが…それには、お金がかかる…。' },
  { t: 'say', who: 'MONBAN', text: 'マナじゃない…本物の、お金だ…。だから…注文できるのは…Obolo Orderになってからだ…。' },
  { t: 'goto', id: 'u-shop-join' },
  { t: 'label', id: 'u-look-order' },
  // （先にObolo Orderになった人：上の二行のかわりに）〔購入〕の鍵の印は、ついていない
  { t: 'l2', what: 'm-shop' },
  { t: 'sprite', image: 'monban' },
  { t: 'say', who: 'MONBAN', text: 'お前は…もうOrderだ…。注文も…できる…。' },
  { t: 'goto', id: 'u-shop-join' },
  { t: 'label', id: 'u-skip' },
  { t: 'set', key: 'f_m_uranus_shop', value: 'skip' },
  { t: 'sprite', image: 'monban' },
  { t: 'say', who: 'MONBAN', text: '見るのは…いつでもいい…。' },
  { t: 'label', id: 'u-shop-join' },
  // いちばん奥に、何も並んでいない棚。札『空き棚』。KIMORINが、その前で止まる
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '公式のじゃなくて、オレが作ったのを、いつか並べるケン。……黒くて、しましまのやつがいいケン。' },
  { t: 'say', who: 'KIMORIN', text: '……失礼。ただの、計画です。' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'whoosh' }, // 気球が、縄の橋を渡って、町のはしへ戻る

  // M-URANUS-S002 {neo}のお店に並べる／明日は、地球へ
  { t: 'scene', id: 'M-URANUS-S002' },
  { t: 'bgm', track: 'city' },
  // 町のはしに、{neo}の名前の札がかかった、小さな空き店。窓の向こうの棚は、まだ空いている
  { t: 'still', image: 's/uranus-shop', fade: 0.8 },
  { t: 'sprite', image: 'monban' },
  { t: 'say', who: 'MONBAN', text: 'お前の店だ…。形を選んで…絵をのせて…ハンドルを回すだけだ…。作るのは…月の工房だ…。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },
  // M-R352: ほかの日とそろえて、Bluenaの門で月の工房へ。{bati}が、黒い鉄の大きな刷り台に、ぴょんと跳びのる。刷り台に、ハンドルが一本
  ...toWorkshop(),
  { t: 'still', image: 's/uranus-press', fade: 0.8 }, // the iron press with its handle (the workshop itself opens in the m-goods screen)
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、グッズを、作れるようになる。' },
  TOLD, // ⑥: from here the goods can be made (the Moon atelier too)
  ...learnMagic('craft'), // M-R387: {bati}が『クラフト魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // {neo}のBluenaの上の青い光の球に、小さな棚が一つ、ふわりと浮かぶ。棚の右下に、Tシャツの形の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（グッズ）が増えた。作ったグッズは、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/uranus-press', fade: 0.6 },
  {
    t: 'notice',
    text: '月の工房｜宝石（グッズ）が選ばれた状態で開きます｜①形を選ぶ〔Tシャツ〕〔マグカップ〕〔アクリルスタンド〕〔ステッカー〕〔缶バッジ〕〔トート〕〔おまかせ！〕｜②のせる絵を、Bluenaの中の自分のアートから選ぶ｜③ハンドルを回すと、見本が浮かぶ。見本だけでは、注文も支払いもしません',
  },
  {
    t: 'choice',
    key: 'uranus_pick',
    options: [
      { label: '一つ作る', goto: 'u-make' },
      { label: '今は作らない', goto: 'u-none' },
    ],
  },
  { t: 'label', id: 'u-make' },
  { t: 'set', key: 'f_m_uranus_goods', value: 'made' },
  // {neo}がハンドルを回す。刷り台の上に、〈選んだ絵〉の〈選んだ形〉の見本が浮かぶ — shape, art, handle (sets f_m_uranus_template)
  { t: 'l2', what: 'm-goods' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'whoosh' }, // 見本が、すうっと、{neo}のBluenaの中へ吸いこまれる
  // 工房の白い壁に、Bluenaのスクリーン。スクリーンの中に、天王星の町のはしの、{neo}のお店（M-R360: MONBAN is not on it）
  ...projection('s/uranus-shop', 'city'),
  // 見本のカードの下に、ボタンが三つ光る：〔天王星に飛ばす〕〔ダチに飛ばす〕〔マイショップに飛ばす〕
  { t: 'notice', text: URANUS_SEND_NOTE },
  ...sendSteps('uranus'),
  // ボタンを押す。レンズの光がスクリーンの中の{neo}のお店の窓に届く。見本が形になって棚に収まる。店の小窓に、灯りがつく
  { t: 'l2', what: 'm-publish-goods' },
  { t: 'notice', text: '{neo}のマイショップに並べました。注文はしていません' },
  // M-R360: the workshop's OBOLON says what MONBAN said from the screen
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、悪くない。' },
  { t: 'sprite', image: null },
  { t: 'goto', id: 'u-join' },
  { t: 'label', id: 'u-none' },
  { t: 'set', key: 'f_m_uranus_goods', value: 'none' },
  ...projection('s/uranus-shop', 'city'), // スクリーンの中に、天王星の町のはしの、{neo}のお店
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、作るのは、いつでもいい。' },
  { t: 'sprite', image: null },
  { t: 'label', id: 'u-join' },
  { t: 'notice', text: '〔ダチの店〕の札を押すと、ダチのお店を訪ねられます。気球で渡ります' },
  ...stamp('uranus'), // {neo}の金色の切符に、天王星のスタンプが、ぽん、と押される
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、これで、星は、ぜんぶだ。' },
  { t: 'say', who: 'OBOLON', text: '明日は、、、地球へ、帰れ。地球の神殿で、、、待っている。' },
  { t: 'say', who: 'KIMORIN', text: '……いよいよ、ですね。' },
  ...screenGone('uranus', '明日は、地球へ帰ります。天王星で、グッズを作ってお店に並べる、ダチのお店やobolo商店を見て回ることは、このあとも自由にできます。天王星の{neo}のマイショップには、ホームの地図から、いつでも遊びに行けます'),
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'では、私も今日はここまで。' },
  { t: 'set', key: 'f_m_uranus_done', value: 'true' },
  ...moonNight(),
];

// ---------------------------------------------------------------------------------------------------------------
// M-R343: days 8–10 on the planets' NEW homes — the resident's place, then {neo}'s own place (door), as days 3–7
// ---------------------------------------------------------------------------------------------------------------
/**
 * The screen notes before {neo}'s own place, as days 4–7 have them (M-R330's three: who comes around for 88 hours, the
 * two-finger pinch up to the sky with ♡, the door). The script has none for days 8–10 yet: written here after the
 * pattern of days 4–7 (story session 2026-11-27: 「同じ知らせを足す」) — to be replaced by the script's own when it has them.
 */
export const HOME_NOTES: Record<'pluto' | 'neptune' | 'uranus', [around: string, sky: string, door: string]> = {
  pluto: [
    '{neo}の図書館のまわりには、ダチと推しのお話が、飛ぶ本になって88時間やってきます',
    '2本の指でつまむと、空から氷の平原を見わたせます。書庫に降りると、知らない人のお話を読めます。♡を押すと、その人の本が、{neo}の図書館にも飛んでくるようになります',
    '{neo}の図書館の扉をタップする',
  ],
  neptune: [
    '{neo}の館のまわりには、ダチと推しのゲームが、泡になって88時間漂ってきます',
    '2本の指でつまむと、空から深海の都を見わたせます。館に降りると、知らない人のゲームで遊べます。♡を押すと、その人の泡が、{neo}の館にも漂ってくるようになります',
    '{neo}の館の扉をタップする',
  ],
  uranus: [
    '{neo}のお店のまわりには、ダチと推しのグッズが、風船になって88時間やってきます',
    '2本の指でつまむと、空から雲の上の町を見わたせます。お店に降りると、知らない人のグッズを見られます。♡を押すと、その人の風船が、{neo}のお店にも飛んでくるようになります',
    '{neo}のお店の扉をタップする',
  ],
};
const homeNotes = (planet: 'pluto' | 'neptune' | 'uranus'): Step[] => HOME_NOTES[planet].map((text): Step => ({ t: 'notice', text }));

/** 冥王星：空の灯りを一つ読む（クロコパトラの書庫）→「こちらが、{neo}の図書館。」→ {neo}の図書館（扉） */
/** days 8–10 before M-R403 (the Moon workshop, the stamps) */
export const DAY8_BEFORE_MR403: Step[] = afterSay(
  afterSay(
    DAY8_BEFORE.filter((s) => !(s.t === 'notice' && s.text === PLUTO_OLD_NOTE)),
    PLUTO_SKY_NOTE,
    [{ t: 'home', planet: 'pluto', place: 'host' }, { t: 'sprite', image: 'crocopatra' }],
  ),
  'こちらが、{neo}の図書館。公開なさった本が、ここに並びますわ。お書きになるのは、月の工房ですわ。',
  [...homeNotes('pluto'), { t: 'home', planet: 'pluto', place: 'neo', until: 'door' }, { t: 'sprite', image: 'crocopatra' }],
);
/** 海王星：オニモンクの館 → … 作って公開したあと → {neo}の館（扉。公開していれば、そこにある）→「よう遊んだのう。」 */
export const DAY9_BEFORE_MR403: Step[] = beforeSay(
  afterSay(DAY9_BEFORE, '海王星は、ゲームの星。月の工房で作った遊びが、ここで館になって、灯りがともるのじゃ。', [{ t: 'home', planet: 'neptune', place: 'host' }, { t: 'sprite', image: 'onimonk' }]),
  NEPTUNE_BYE,
  [{ t: 'sprite', image: null }, ...homeNotes('neptune'), { t: 'home', planet: 'neptune', place: 'neo', until: 'door', sent: true }, { t: 'sprite', image: 'onimonk' }],
);
/** 天王星：MONBANの店 →「お前の店だ…。」→ {neo}の店（扉） */
export const DAY10_BEFORE_MR403: Step[] = afterSay(
  afterSay(DAY10_BEFORE, '天王星は…グッズの星だ…。月の工房で作ったグッズが…この町で…品物になって並ぶ…。', [{ t: 'home', planet: 'uranus', place: 'host' }, { t: 'sprite', image: ['monban', 'kimorin-sun'] }]),
  'お前の店だ…。形を選んで…絵をのせて…ハンドルを回すだけだ…。作るのは…月の工房だ…。',
  [...homeNotes('uranus'), { t: 'home', planet: 'uranus', place: 'neo', until: 'door' }],
);

/** the days as played: the stills-version until the planet's switch is on */
/** M-R403 (client 2026-12-03): days 8–10 in M-R401's shape — lib/onboarding/days7to10.ts */
export const DAY8_NEW_HOME: Step[] = DAY8_LIGHT;
export const DAY9_NEW_HOME: Step[] = DAY9_LIGHT;
export const DAY10_NEW_HOME: Step[] = DAY10_LIGHT;
export const DAY8: Step[] = planetHomeIsNew('pluto', PLANET_HOMES_ENV) ? DAY8_NEW_HOME : DAY8_BEFORE;
export const DAY9: Step[] = planetHomeIsNew('neptune', PLANET_HOMES_ENV) ? DAY9_NEW_HOME : DAY9_BEFORE;
export const DAY10: Step[] = planetHomeIsNew('uranus', PLANET_HOMES_ENV) ? DAY10_NEW_HOME : DAY10_BEFORE;

// ---------------------------------------------------------------------------------------------------------------
// M-END-S001 どこへでも — the end of day 11, after the Eclipse (lib/onboarding/day11.ts plays it; no 'end' of its own)
// ---------------------------------------------------------------------------------------------------------------
export const M_END: Step[] = [
  { t: 'scene', id: 'M-END-S001' },
  // （11日目、エクリプスのあと）ロケットが、太陽の神殿を離れて、星の海へ出る。窓の外に、八つの星が並ぶ（M-R403：本部の手紙・火星シアターはなし）
  { t: 'bgm', track: 'space' },
  { t: 'se', sound: 'rocket' },
  { t: 'still', image: 's/mend-rocket-planets' }, // 窓の外に、八つの星（client 2026-12-03）
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……さて。次は、どの星から、行きましょうか。' },
  // サングラスを、指で押し上げる
  { t: 'say', who: 'KIMORIN', text: '……私は、まず、天王星の空き棚から。' },
  // {name}のBluenaが光る。正方形のスクリーンに、黒い球。OBOLON
  { t: 'bgm', track: 'obolon' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。星が、灯ってきたな。' },
  { t: 'say', who: 'OBOLON', text: '、、、灯りが、増えるほど、、、obolo は、近くなる。' },
  { t: 'say', who: 'OBOLON', text: '、、、oboloとは、、、' },
  // 黒い球の後ろに、日食のような金の光の輪が、ちらりと広がる
  { t: 'spark', image: 's/mend-bluena-obolon', sound: 'gong' }, // スクリーンの黒い球と、金の光の輪（client 2026-12-03）
  { t: 'wait', s: 1.2 },
  // スクリーンが、ぷつり、と閉じる
  { t: 'sprite', image: null },
  { t: 'se', sound: 'blip' },
  { t: 'bgm', track: 'ending' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……また、そこまで、でしたね。' },
  { t: 'say', who: 'KIMORIN', text: '……いつか、この手で、聞き出してみせます。' },
  { t: 'sprite', image: null },
  // 窓の外。土星のコロリン、木星の蝶、水星の船、火星のUFO、金星の電波、天王星の店の窓、冥王星の空の灯り、海王星のネオン
  { t: 'still', image: 's/mend-window-works', fade: 1.2 }, // 窓の外の、星ごとの作品の灯り（client 2026-12-03）
  { t: 'motes', count: 60 },
  // 〔テロップ：最初の旅、おわり〕 only for those who did not see it at D08-S005
  { t: 'branch', key: 'f_first_trip_end_seen', cases: { true: 'mend-free' }, otherwise: 'mend-telop' },
  { t: 'label', id: 'mend-telop' },
  { t: 'caption', text: '最初の旅、おわり' },
  { t: 'set', key: 'f_first_trip_end_seen', value: 'true' },
  { t: 'label', id: 'mend-free' },
  { t: 'motes', count: 0 },
  { t: 'notice', text: 'ここから先は、自由に。どの星でも、{bati}と、また何度でも作れます（星にいられるのは1日88分。月の神殿・{bati}とのチャット・Bluena・ダチとの通信は、いつでも）' },
  { t: 'set', key: 'f_m_end_seen', value: 'true' },
];
