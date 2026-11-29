import { OWN_PLACE_NAME, PLANET_NAME_JA, SEND_SCOPE_FLAGS, sendScopeLabels, type HomePlanet } from '@obolo/shared';
import type { Step } from './script';

/**
 * M-R349 (script 「毎日の順番を本番に」, 案A): on days 3–10 the morning on the Moon is short — OBOLON sends {neo} off
 * (「、、、〇〇へ、遊びに行け。」) and the rocket leaves at once. The day's kind of work is made only after the planet
 * has been seen: {bati}「工房に行こう！」 → Bluena's gate to the Moon workshop (OBOLON 「お前は、ついに、〜を、作れる
 * ようになる。」) → make and send.
 *
 * M-R352 (client 2026-11-29): the day then ENDS ON THE MOON — no gate back to the planet, no rocket home. What used to
 * be seen back on the planet (KIMORIN⭐︎ being oshi'd, {neo}'s own place マイ〇〇, the stamp, the resident's closing
 * line) is shown as Bluena's projection on the workshop's white wall (`projection`: the resident's lines are 「スクリーンの
 * 中」), the screen goes (`screenGone`: 〔画面：…マイ〇〇には、ホームの地図から、いつでも遊びに行けます〕), and the night is
 * on the Moon (`moonNight`: 〔テロップ：その夜〕 → the temple's bed → the countdown, its wait / skip rules unchanged).
 * Every work is sent somewhere (`sendSteps`): 〔〇〇に飛ばす〕 (everyone) 〔ダチに飛ばす〕 〔マイ〇〇に飛ばす〕 (only me) —
 * the day's flag (@obolo/shared SEND_SCOPE_FLAGS) = planet | dachi | mine; for mine {bati}'s line and none of the
 * residents' 「今、月から飛ばした〜」 lines (M-R353).
 *
 * SYS-S001 (the day's 88 minutes in space, lib/onboarding/spaceClock.ts): ① the count starts as the rocket lands on the
 * planet (M-R359: not during the flight or its film); ⑤ it stops in the workshop (M-R353), and time on a planet visited later from the home map still
 * counts toward the same 88 minutes — used up, the gate is closed until the next day; ⑥ the day's NEW kind of work can
 * be made only from OBOLON's line in the workshop on: when the 88 minutes ran out on the planet before the workshop,
 * the kind waits until the next day, when the story goes on from the planet and reaches the workshop
 * (lib/atelier/told.ts).
 */

/** set by the story at OBOLON's 「お前は、ついに、〜を、作れるようになる。」 (the day's answers; lib/atelier/told.ts reads it) */
export const MAKE_TOLD = 'f_make_told';

/** OBOLON has told the day's kind of work (⑥: from here it can be made, in the story and in the Moon atelier) */
export const TOLD: Step = { t: 'set', key: MAKE_TOLD, value: 'true' };

/** 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている〕 — the day's 88 minutes stop here (⑤) */
export function toWorkshop(): Step[] {
  return [
    { t: 'clock', on: false },
    { t: 'sprite', image: null },
    { t: 'se', sound: 'portal' },
    { t: 'bgm', track: 'moon' },
    { t: 'still', image: 's/moon-temple', fade: 0.8 },
    { t: 'cam', move: 'in', focus: '50% 40%' },
  ];
}

/**
 * 〔{neo}のBluenaの側面の小さなレンズが光り、光がまっすぐ伸びて、工房の白い壁に、正方形のスクリーンが映る。スクリーンの中に、
 * 〇〇〕 — `image` is the planet's picture shown inside the square screen (the planet's still)
 */
export function projection(image: string, bgm?: string): Step[] {
  return [{ t: 'se', sound: 'blip' }, ...(bgm ? [{ t: 'bgm', track: bgm } as Step] : []), { t: 'screen', open: true, image }];
}

/** the own-place words of the screen after the projection (M-R352) */
export const ownPlaceNote = (planet: HomePlanet): string => `${PLANET_NAME_JA[planet]}の{neo}の${OWN_PLACE_NAME[planet]}には、ホームの地図から、いつでも遊びに行けます`;

/** 〔スクリーンが消える〕〔画面：…〕 — `notice`: the script's own words when they differ (days 8–10 say more) */
export function screenGone(planet: HomePlanet, notice: string = ownPlaceNote(planet)): Step[] {
  return [{ t: 'sprite', image: null }, { t: 'se', sound: 'blip' }, { t: 'screen', open: false }, { t: 'notice', text: notice }];
}

/** 〔テロップ：その夜〕〔月の神殿のベッドで、KIMORINとうんちピンポンくんが、寝息を立てている。{bati}は、{neo}の枕もとで丸くなる〕〔おわり：また明日〕 */
export function moonNight(): Step[] {
  return [
    { t: 'cam', move: 'out' },
    { t: 'bgm', track: 'night' },
    { t: 'caption', text: 'その夜' },
    { t: 'still', image: 's/moon-night', fade: 0.8 },
    { t: 'sprite', image: ['kimorin-sun', '@bati'] },
    { t: 'wait', s: 1.6 },
    { t: 'sprite', image: null },
    { t: 'caption', text: 'また明日' },
    { t: 'end' },
  ];
}

/** what each planet's work is called in {bati}'s 'mine' line */
const WORK_WORD: Record<HomePlanet, string> = {
  saturn: 'コロリン',
  jupiter: 'アート',
  mercury: '曲',
  mars: '映像',
  venus: '番組',
  pluto: 'お話',
  neptune: 'ゲーム',
  uranus: 'グッズ',
};
/** M-R353: {bati}「マイ〇〇に、しまったよ。{neo}だけの、ひみつの〇〇だね。」 (a 'mine' send) */
export const mineLine = (planet: HomePlanet): string => `${OWN_PLACE_NAME[planet]}に、しまったよ。{neo}だけの、ひみつの${WORK_WORD[planet]}だね。`;

/** the step ids of a day's send (labels inside the day's steps) */
export const sentLabel = (planet: HomePlanet) => `${planet}-sent`;

/**
 * The three sends (M-R352): the choice saved under the day's flag (the labels set planet / dachi / mine), what follows
 * each way (`planet`, `dachi`, `mine`: the script's telops and directions), and for 'mine' {bati}'s line. All three then
 * go on at `${planet}-sent`. In the workshop the choice is made on the made work's card (its three buttons fly it with
 * the scope: components/atelier/WorkCard); on days 8–10 it is the plain choice and the work is flown by the day's
 * publishing screen with the same scope (components/after/AfterScreens).
 */
export function sendSteps(planet: HomePlanet, ways: { planet?: Step[]; dachi?: Step[]; mine?: Step[] } = {}): Step[] {
  const key = SEND_SCOPE_FLAGS[planet].key;
  const l = sendScopeLabels(planet);
  const p = (s: string) => `${planet}-send-${s}`;
  const done = sentLabel(planet);
  return [
    { t: 'choice', key, options: [{ label: l.planet, goto: p('planet') }, { label: l.dachi, goto: p('dachi') }, { label: l.mine, goto: p('mine') }] },
    { t: 'label', id: p('planet') },
    { t: 'set', key, value: 'planet' },
    ...(ways.planet ?? []),
    { t: 'goto', id: done },
    { t: 'label', id: p('dachi') },
    { t: 'set', key, value: 'dachi' },
    ...(ways.dachi ?? []),
    { t: 'goto', id: done },
    { t: 'label', id: p('mine') },
    { t: 'set', key, value: 'mine' },
    ...(ways.mine ?? []),
    { t: 'sprite', image: '@bati' },
    { t: 'say', who: 'バティ', text: mineLine(planet) },
    { t: 'label', id: done },
  ];
}

/** steps that play only when the day's send was planet or dachi (M-R353: the residents' 「今、月から飛ばした〜」) */
export function unlessMine(planet: HomePlanet, id: string, steps: Step[]): Step[] {
  return [{ t: 'branch', key: SEND_SCOPE_FLAGS[planet].key, cases: { mine: `${id}-end` }, otherwise: id }, { t: 'label', id }, ...steps, { t: 'label', id: `${id}-end` }];
}
/** steps that play only when the day's send was planet (Pluto's sky light) */
export function onlyPlanet(planet: HomePlanet, id: string, steps: Step[]): Step[] {
  return [{ t: 'branch', key: SEND_SCOPE_FLAGS[planet].key, cases: { planet: id }, otherwise: `${id}-end` }, { t: 'label', id }, ...steps, { t: 'label', id: `${id}-end` }];
}

/** 〔門が閉じて、〇〇へ戻る〕 — retired by M-R352 (the day ends on the Moon); kept for the eight-day journey's days of before */
export function fromWorkshop(still: string, bgm: string): Step[] {
  return [
    { t: 'cam', move: 'out' },
    { t: 'sprite', image: null },
    { t: 'se', sound: 'portal' },
    { t: 'bgm', track: bgm },
    { t: 'still', image: still, fade: 0.8 },
    { t: 'clock', on: true },
  ];
}
