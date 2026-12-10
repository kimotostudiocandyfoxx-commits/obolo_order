import { D3_COUNTDOWN } from './day3';
import type { ScriptLine, Step } from './script';
import { TOLD } from './workshop';
/**
 * M-R407: KIMORIN⭐︎'s version of the day-5 song handed over — 「……できました。」, Bluena glows: the same jacket, one more
 * song, 「feat. KIMORIN⭐︎」 by its title (D06-S008 when ready by then, else D07-S001)
 */
export const featArrives: Step[] = [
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
export const secondOn = (planet: string, mine: string, kind: string): Step[] => {
  const past = `second-on-${++skipN}`;
  return [
    { t: 'goto', id: past },
    say('バティ', `${mine}に、しまったよ。{name}だけの、ひみつの${kind}だね。`),
    say('OBOLON', '、、、無事に、ダチのもとへ、飛んだな。'),
    say('OBOLON', `、、、無事に、${mine}へ、飛んだな。`),
    { t: 'label', id: past },
  ];
};
