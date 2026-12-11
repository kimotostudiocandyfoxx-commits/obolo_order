import type { Step } from './script';
import { say, set } from './days456Kit';

/**
 * M-R460 / M-R461 (story 2026-12-10; script wip/P05m/c01.md 「最初の旅 8日目〜10日目」): the first trip's days 8–10 are
 * ONE day — the fast-forward (M-FAST). KIMORIN names each moment of the usual day and skips it with 「〇〇、はい！」;
 * Pluto → Neptune → Uranus go by faster and faster (×2 … ×64), then it stops dead on the 10th night: the great hall,
 * MONBAN on the wall through Bluena's light, a 錬成陣 that will not cast — and straight on to the Earth temple the same
 * night (no countdown: StoryDay goes on to day 11 at once, JOURNEY_STRAIGHT_ON).
 *
 * The three planets' own scenes (M-PLUTO / M-NEPTUNE / M-URANUS S001–S003) are kept for the first visit after joining
 * (lib/onboarding/firstVisit.ts).
 */

export type FastPlanet = 'pluto' | 'neptune' | 'uranus';

/** the planet's newest home picture (the stage set's clean plate, upright — lib/planetTemplate/homeSet) */
export const homeSetPlate = (p: FastPlanet) => `/planets/home-set/${p}-p.webp`;

/** one cut of the fast-forward: a picture and KIMORIN's 「〇〇、はい！」; `clip`: a character's line cut off behind it */
export interface FastCut {
  /** the picture: a story still (public/onboarding/<image>.jpg), or a path of the app's own art (`/planets/...`) */
  image: string;
  /**
   * client 2026-12-11 (「最新の作ったやつに」): the planet's newest home — its stage set (lib/planetTemplate/homeSet: the
   * clean plate with the seat, the vehicle and your place put back), the same picture the home itself shows
   */
  set?: FastPlanet;
  /** a figure stood in front (the resident, from the homes' own figures: /planets/sample/fig-<planet>-<who>.webp) */
  fig?: string;
  /** what KIMORIN names: shown and said as 「〇〇、はい！」 */
  name: string;
  clip?: { who: string; text: string };
}

/** the 24 h of one planet's day, in the script's order (no 夕方: M-R489; no flashlight: M-R474) */
const DAY = (p: {
  day: number;
  planet: string;
  key: FastPlanet;
  arrive: string;
  sky: string;
  resident: string;
  residentFig: string;
  residentClip: string;
  ride: string;
  magic: string;
  fly: string;
  welcome: string;
}): FastCut[] => [
  { image: 's/moon-hall', name: `${p.day}日目`, clip: { who: 'OBOLON', text: `、、、来たな。今日行く惑星は、${p.planet}` } },
  { image: 's/rocket-space', name: 'ロケット' },
  { image: 's/d2-rocket-space', name: '宇宙' },
  { image: p.arrive, name: p.planet },
  { image: homeSetPlate(p.key), set: p.key, name: '推し', clip: { who: p.resident, text: p.welcome } },
  { image: 's/moon-temple', name: 'お部屋' },
  { image: homeSetPlate(p.key), fig: p.residentFig, name: p.resident, clip: { who: p.resident, text: p.residentClip } },
  { image: homeSetPlate(p.key), set: p.key, name: 'ショー' },
  { image: p.ride, name: '旅' },
  { image: p.sky, name: '上空' },
  { image: homeSetPlate(p.key), set: p.key, name: '着地' },
  { image: 's/moon-surface', name: 'ワープ' },
  { image: 's/moon-altar', name: p.magic, clip: { who: 'バティ', text: `${p.magic.replace('魔法', '')}、作ろう` } },
  { image: 's/moon-bowl', name: 'はい' },
  { image: 's/sig-f1-ring', name: 'まる' },
  { image: 's/sig-window', name: '錬成陣' },
  { image: 's/book', name: 'できた', clip: { who: 'バティ', text: 'できたー！' } },
  { image: p.fly, name: '飛ばす', clip: { who: 'OBOLON', text: '、、、無事に' } },
  { image: 's/moon-night', name: '夜' },
  { image: 's/d2-moon-bed-sleep', name: 'お布団', clip: { who: 'うんちピンポンくん', text: 'ピンポ' } },
  { image: 's/d1-wait-moon', name: '24時間スキップ' },
];

export const FAST_DAYS: Record<FastPlanet, FastCut[]> = {
  pluto: DAY({
    day: 8,
    planet: '冥王星',
    key: 'pluto',
    arrive: 's/arr-pluto',
    sky: '/planets/continents/pluto/adventure-sky.webp',
    resident: 'クロコパトラ',
    residentFig: '/planets/sample/fig-pluto-croco.webp',
    residentClip: 'わたくしの名前は、クロコ',
    ride: 's/fly-owl',
    magic: 'ブック魔法',
    fly: 's/fly-owl',
    welcome: '物語の星、冥王星へよう',
  }),
  neptune: DAY({
    day: 9,
    planet: '海王星',
    key: 'neptune',
    arrive: 's/arr-neptune',
    sky: '/planets/continents/neptune/action-sky.webp',
    resident: 'オニモンク',
    residentFig: '/planets/sample/fig-neptune-onimonk.webp',
    residentClip: '拙僧の名は、オニ',
    ride: 's/fly-sub',
    magic: 'ゲーム魔法',
    fly: 's/fly-sub',
    welcome: 'ゲームの星、海王星へ',
  }),
  uranus: DAY({
    day: 10,
    planet: '天王星',
    key: 'uranus',
    arrive: 's/arr-uranus',
    sky: '/planets/continents/uranus/acst-sky.webp',
    resident: 'MONBAN',
    residentFig: '/planets/sample/fig-uranus-monban.webp',
    residentClip: '……グッズの星…天王',
    ride: 's/fly-balloon',
    magic: 'クラフト魔法',
    fly: 's/fly-balloon',
    welcome: '……会えたのも…縁',
  }),
};

/**
 * the speed of each planet's stretch (seconds per cut, from → to; the script: Pluto 2.4 → 0.75, Neptune 0.6 → 0.3, Uranus
 * 0.28 → 0.12) and the ×N badge's steps
 */
export const FAST_SPEED: Record<FastPlanet, { from: number; to: number; badges: number[] }> = {
  pluto: { from: 2.4, to: 0.75, badges: [2, 4] },
  neptune: { from: 0.6, to: 0.3, badges: [8, 16] },
  uranus: { from: 0.28, to: 0.12, badges: [32, 64] },
};
export const FAST_ORDER: readonly FastPlanet[] = ['pluto', 'neptune', 'uranus'];

/** the whole run: every cut with its time on screen and its badge */
export function fastTimeline(): { cut: FastCut; planet: FastPlanet; s: number; badge: number }[] {
  return FAST_ORDER.flatMap((planet) => {
    const cuts = FAST_DAYS[planet];
    const { from, to, badges } = FAST_SPEED[planet];
    // the last planet's last cut (the 24 hours) is not skipped into a next day: the 10th night stops it (M-FAST-S003)
    const list = planet === 'uranus' ? cuts.slice(0, -1) : cuts;
    return list.map((cut, k) => {
      const t = list.length > 1 ? k / (list.length - 1) : 1;
      // ease into the faster speed (slow start, quick end)
      const s = from + (to - from) * t * t;
      return { cut, planet, s, badge: badges[Math.min(badges.length - 1, Math.floor(t * badges.length))] };
    });
  });
}
/** how long the fast-forward runs (seconds) */
export const fastSeconds = (): number => fastTimeline().reduce((a, c) => a + c.s, 0);

/** the flags the fast-forward sets once it is through (M-FAST-S002): the three planets visited, their residents oshi */
export const FAST_DONE_FLAGS = ['f_m_pluto_done', 'f_m_neptune_done', 'f_m_uranus_done'] as const;

// ───────────────────────────── day 8: M-FAST ─────────────────────────────
export const DAY8_FAST: Step[] = [
  // M-FAST-S001 月の朝／「冥王星、はい。」
  { t: 'scene', id: 'M-FAST-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '8日目' },
  { t: 'still', image: 's/moon-hall' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', 'おはようございます、{name}さん。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、冥王星だ。'),
  say('KIMORIN', '冥王星、はい。'),

  // M-FAST-S002 早送り（冥王星→海王星→天王星）：自動で進む（さわれない・飛ばせない）
  { t: 'scene', id: 'M-FAST-S002' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 0.4 },
  { t: 'fast' },
  ...FAST_DONE_FLAGS.map((k) => set(k)),

  // M-FAST-S003 10日目の夜／星は、ぜんぶ／地球の神殿へ（天王星の夜で、急にふつうの速さに戻る）
  { t: 'scene', id: 'M-FAST-S003' },
  { t: 'still', image: 's/moon-night' },
  { t: 'bgm', track: 'moon' },
  // 〔テロップ：10日目の夜〕 is not shown: members see no day numbers (client 2026-11-28, the player passes day titles by)
  { t: 'still', image: 's/moon-hall', fade: 0.8 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', '地球を飛び出て、もう10日ですか。'),
  say('KIMORIN', '時間が経つのは、早いですね。'),
  say('KIMORIN', '……まるで、昨日のことのようです。'),
  say('KIMORIN', '……かれこれ、クラフト魔法まで、覚えましたね。'),
  say('OBOLON', '、、、これで、星は、ぜんぶだ。'),
  say('OBOLON', '、、、八つの星を、つなぐ線の、、、先に、太陽がある。'),
  say('KIMORIN', 'え……まさか、太陽にも、行けるんですか？'),
  say('OBOLON', '、、、行ける。エクリプスの場所だ。'),
  say('KIMORIN', 'エクリプス？　なんですか、それ。'),
  say('OBOLON', '、、、くわしくは、MONBANに、聞け。'),
  say('OBOLON', '、、、Bluenaを、つけろ。'),
  say('KIMORIN', 'つけろって、どういう意味ですか？'),
  say('OBOLON', '、、、壁に、映すんだ。'),
  // 〔ボタン：Bluenaをつける〕〔{name}のBluenaから、光があらわれる〕
  { t: 'action', label: 'Bluenaをつける' },
  { t: 'se', sound: 'sparkle' },
  { t: 'still', image: 's/moon-bluena-light-1', fade: 0.6 },
  say('KIMORIN', 'あ、壁、ありました。'),
  // M-R476: KIMORINと{name}が、柱のあいだの平らな大理石の壁の前へ → 光を壁へ向ける。壁に、光のスクリーン
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-wall-light-2', fade: 0.8 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'なるほど。こういう感じですか？'),
  // M-R477: 壁に映った四角い光のスクリーンの中に、MONBAN（映画のように平らな映像。部屋に立つホログラムではない）
  { t: 'sprite', image: null },
  { t: 'se', sound: 'blip' },
  { t: 'still', image: 's/moon-monban-screen-1', fade: 0.6 },
  say('MONBAN', '……久しぶりだな…。'),
  say('MONBAN', '……地球の神殿に…帰ってこい…。'),
  // 〔映像が、ふっと消える〕
  { t: 'still', image: 's/moon-wall-light-2', fade: 0.5 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……MONBANさんに会うのも、久しぶりですね。'),
  say('KIMORIN', 'ソング魔法でも唱えて、音楽を、プレゼントしてあげますか。'),
  // 〔KIMORINが、指で錬成陣を一周描く。……何も起きない。KIMORINの手もとのマナジェムは、光らない〕
  { t: 'se', sound: 'magic' },
  { t: 'wait', s: 1.4 },
  say('KIMORIN', 'あれ、魔法が、唱えられない。'),
  say('KIMORIN', '{name}さんは、どうですか？　魔法、唱えられますか？'),
  // 〔{name}も描いてみる（指で丸を一周）。丸がつながらず、すうっと消える。{name}のマナジェムも、光らない〕
  { t: 'cast', key: 'f_fast_cast', magic: 'song', fizzle: true },
  say('KIMORIN', 'まあ、MONBANさんに会いますし、MONBANさんに、聞いてみましょう。'),
  // 〔ボタン：ロケットで地球に帰る〕〔ロケットが、月から飛び立つ。窓の外で、青い地球が、だんだん大きくなる〕
  { t: 'action', label: 'ロケットで地球に帰る' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 0.6 },
  { t: 'se', sound: 'rocket' },
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'wait', s: 1.2 },
  { t: 'still', image: 's/rocket-earth', fade: 1.2 },
  { t: 'wait', s: 1.6 },
  set('f_m_fast_done'),
  { t: 'black', fade: 1 },
  // no countdown (M-R461): the Earth temple (day 11) follows at once — StoryDay, JOURNEY_STRAIGHT_ON
  { t: 'end' },
];
