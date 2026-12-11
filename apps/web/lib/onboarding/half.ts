import type { HalfScene } from '@obolo/shared';
import { HALF_S003, HALF_S005, HALF_S007 } from './halfMagics';
import { HALF_S002, HALF_S004, HALF_S006 } from './halfSounds';
import { HALF_CLOCK_FIRST, HALF_S010 } from './halfEnd';
import { HALF_S008, HALF_S009 } from './halfGameCraft';
import type { Step } from './script';

/**
 * 半月編 (story P06/c01.md, M-R493〜M-R500; shared/halfMoon.ts): the scenes' steps, one entry per HALF scene.
 *
 * H0 (2026-12-11) imports the script (public/story/P06.json) and leaves this empty: a scene that is not here yet is
 * listed by story-sync as 「まだ作っていない」 and not counted. When a package (H1〜H6, the ownership map in the plan) adds
 * its scene here, story-sync checks that scene's lines word for word like the first trip's days (and counts them).
 * Each package adds only its own scenes (append only).
 */
/**
 * H1: HALF-S001 「冬と夏のたまご」 (M-R493 / M-R499): the day after joining, the first time in the Moon temple — the new
 * moon lights in the gem, the two eggs rise from the bowl (the approved eggs, half-eggs-winter-summer-1), the egg is
 * tapped, the favourite animal said, the egg cracks into four forms (the food gacha's ritual) and one is tapped, then
 * named. The bowl and the eggs are built like D03-S005's (day2.ts).
 */
const S001: Step[] = [
  { t: 'scene', id: 'HALF-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'still', image: 's/moon-temple', fade: 0.8 },
  { t: 'sprite', image: ['obolon', '@bati'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。、、、Obolo Orderに、なったな。' },
  { t: 'say', who: 'OBOLON', text: '、、、今の{name}は、新月だ。' },
  // {name}のマナジェムの中に、細い月の光が、すっと灯る
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'ニュームーン（新月）' },
  { t: 'say', who: 'OBOLON', text: '、、、月が満ちるように、、、魔法も、満ちていく。' },
  // 水の器の水面が、ひとりでに波打ち、たまごが二つ浮かび上がる（冬：雪の結晶が光る／夏：陽炎のように揺らめく）
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-bowl', shot: 'egg-bowl', fade: 0.6 },
  { t: 'se', sound: 'magic' },
  { t: 'wait', s: 1.4 },
  { t: 'still', image: 's/half-eggs-winter-summer-1', shot: 'egg-bowl', fade: 0.8 },
  { t: 'wait', s: 1.2 },
  { t: 'say', who: 'OBOLON', text: '冬と、夏。、、、好きな方を、選べ。' },
  // the egg itself is tapped (D03-S005's way); half_egg = winter / summer (also {bati2}'s tone)
  { t: 'choice', key: 'half_egg_pick', pics: ['/half/egg-pick-winter.webp', '/half/egg-pick-summer.webp'], options: [{ label: '冬のたまご', goto: 'h1-winter' }, { label: '夏のたまご', goto: 'h1-summer' }] },
  { t: 'label', id: 'h1-winter' },
  { t: 'set', key: 'half_egg', value: 'winter' },
  { t: 'goto', id: 'h1-egg' },
  { t: 'label', id: 'h1-summer' },
  { t: 'set', key: 'half_egg', value: 'summer' },
  { t: 'label', id: 'h1-egg' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'えっ、えっ！？　ボクの、こうはい！？' },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、マナと、愛を、もう一度。' },
  { t: 'say', who: 'OBOLON', text: '、、、好きな動物を、教えてほしい。' },
  // the egg on the screen while the animal is said (D03-S005's food: the member's own egg)
  { t: 'sprite', image: null },
  { t: 'still', image: 's/half-eggs-winter-summer-1', fade: 0.4 },
  { t: 'bati2', mode: 'ask' },
  { t: 'say', who: 'OBOLON', text: '、、、そうか、わかった。' },
  // 映像：{name}のマナジェムが光り、光がたまごへ。冬なら雪が舞い、夏なら光の粒が弾ける。ひびが入る → 四つの姿が水の上に
  { t: 'se', sound: 'magic' },
  { t: 'se', sound: 'egg-crack' },
  { t: 'bati2', mode: 'hatch' },
  { t: 'still', image: 's/moon-bowl', fade: 0.6 },
  { t: 'sprite', image: '@bati2' },
  { t: 'say', who: 'バティ2', text: '……やあ。待たせたね、{name}。' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: '2体目の相方が誕生した' },
  { t: 'bati2name', placeholder: '相方の名前', submit: 'この名前にする' },
  { t: 'sprite', image: '@bati2' },
  { t: 'say', who: 'バティ2', text: '僕の名前は、{bati2}。これから、よろしく。' },
  { t: 'sprite', image: ['@bati', '@bati2'] },
  { t: 'say', who: 'バティ', text: 'ボク、{bati}！　せんぱいだよ！　よろしくね！' },
  { t: 'say', who: 'バティ2', text: 'よろしく、先輩。' },
  { t: 'say', who: 'バティ', text: 'せんぱい……！　えへへ〜！' },
  { t: 'still', image: 's/moon-temple', fade: 0.6 },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、相方は、いつでも、入れかえられる。' },
  { t: 'notice', text: '〔相方を入れかえる〕で、いつでも替えられます' },
  { t: 'say', who: 'OBOLON', text: '、、、ここからは、中級の魔法だ。' },
  { t: 'say', who: 'OBOLON', text: '、、、一つ覚えたら、、、88分、待て。' },
  { t: 'say', who: 'OBOLON', text: '、、、そのあいだは、、、好きな星で、好きに、遊べ。' },
  { t: 'sprite', image: '@bati2' },
  { t: 'say', who: 'バティ2', text: '8つ覚えたら、ハーフムーン。一緒に行こう。' },
  { t: 'black', fade: 1 },
  { t: 'end' },
];

export const HALF_STORIES: Partial<Record<HalfScene, Step[]>> = {
  // H3 / H4: the 中級 voice, song and radio (lib/onboarding/halfSounds.ts)
  'HALF-S002': HALF_S002,
  'HALF-S004': HALF_S004,
  'HALF-S006': HALF_S006,
  // H5: the 中級 game (Neptune) and craft (Uranus)
  'HALF-S008': HALF_S008,
  'HALF-S009': HALF_S009,
  // H1: 冬と夏のたまご（{bati2}の誕生）
  'HALF-S001': S001,
  // H2: the 中級 art, movie and book (lib/onboarding/halfMagics.ts)
  'HALF-S003': HALF_S003,
  'HALF-S005': HALF_S005,
  'HALF-S007': HALF_S007,
  // H6: ハーフムーンになった, and the clock's first words
  'HALF-S010': HALF_S010,
  'HALF-CLOCK': HALF_CLOCK_FIRST,
};

/** the scenes built so far (story-sync checks these; the rest are pending) */
export const halfBuilt = (): HalfScene[] => Object.keys(HALF_STORIES) as HalfScene[];
