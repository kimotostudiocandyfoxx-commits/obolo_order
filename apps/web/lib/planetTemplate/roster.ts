import type { HomePlanet } from '@obolo/shared';

/**
 * Who comes to the homes (story M-R341 / M-R342, handoff planets-08 chapter 2; the prototype's ROSTER / DAYPL / RESG /
 * NAMEK). The oshi grow by the residents of each planet visited on the first journey:
 *
 *   day 3 土星   スシモン7体（月で出会う）＋たこ焼きブラザー・たこ焼きシスター   9
 *   day 4 木星   大根カイザー                                                  10
 *   day 5 水星   フリージー                                                    11
 *   day 6 火星   ヒポキン（M-R407：MISAKO⭐︎ は絵ができたら加える。前は MIKIE⭐︎DRILL も） 12
 *   day 7 金星   ボスG・ロングG・ハットG                                        16
 *   day 8 冥王星 クロコパトラ                                                   17
 *   day 9 海王星 オニモンク                                                     18
 *   day 10 天王星 MONBAN                                                       19
 *
 * ダチ are KIMORIN⭐︎ and MIKIE⭐︎DRILL (M-R407, client 2026-12-04: she is a ダチ on the Moon from day 2, D03-S008 — before,
 * an oshi of Mars and a ダチ only once an Obolo Order). MISAKO⭐︎ (her mother) is Mars's resident and oshi in the story;
 * she joins this roster once her art is made (design/misako-art-queue.json: the figures, the chibi, her works).
 * Nobody else is a character of the homes: the
 * earlier sample people (ユウキ, nana, れい, ショウ, ミオ …) are gone (M-R342). The strangers of the sky are not
 * characters — in production they are other members.
 *
 * `pic` is the key of the story team's art (public/planets/sample/fig-<planet>-<pic>.webp and chibi-<pic>.webp, cut by
 * scripts/planet-home/roster-figures.py): every oshi comes to every planet in that planet's riding figure.
 */
export interface RosterPerson {
  name: string;
  pic: string;
}

export const SUSHIMON: readonly RosterPerson[] = [
  { name: 'サーぽん', pic: 'sapon' },
  { name: 'ガリみ♡', pic: 'gari' },
  { name: 'えびすけ', pic: 'ebi' },
  { name: 'ウニまる', pic: 'uni' },
  { name: 'いかチョロ', pic: 'ika' },
  { name: 'しゃりお', pic: 'shari' },
  { name: 'かにぶぅ', pic: 'kani' },
];

/** the planets in the order they are visited, with the day and the residents met there */
export const ROSTER_DAYS: readonly { day: number; planet: HomePlanet; residents: readonly RosterPerson[] }[] = [
  { day: 3, planet: 'saturn', residents: [{ name: 'たこ焼きブラザー', pic: 'brother' }, { name: 'たこ焼きシスター', pic: 'sister' }] },
  { day: 4, planet: 'jupiter', residents: [{ name: '大根カイザー', pic: 'kaiser' }] },
  { day: 5, planet: 'mercury', residents: [{ name: 'フリージー', pic: 'freezy' }] },
  // M-R407: MISAKO⭐︎ joins here once her art (figures, chibi, works) is made — until then Mars brings ヒポキン only
  { day: 6, planet: 'mars', residents: [{ name: 'ヒポキン', pic: 'hipokin' }] },
  { day: 7, planet: 'venus', residents: [{ name: 'ボスG', pic: 'bossg' }, { name: 'ロングG', pic: 'longg' }, { name: 'ハットG', pic: 'hatg' }] },
  { day: 8, planet: 'pluto', residents: [{ name: 'クロコパトラ', pic: 'croco' }] },
  { day: 9, planet: 'neptune', residents: [{ name: 'オニモンク', pic: 'onimonk' }] },
  { day: 10, planet: 'uranus', residents: [{ name: 'MONBAN', pic: 'monban' }] },
];
export const ROSTER_FIRST_DAY = 3;
export const ROSTER_LAST_DAY = 10;

export const KIMORIN: RosterPerson = { name: 'KIMORIN⭐︎', pic: 'kimorin' };
export const MIKIE: RosterPerson = { name: 'MIKIE⭐︎DRILL', pic: 'mikie' };

/** the day a planet is visited on (the day its residents join the oshi) */
export function rosterDayOf(planet: HomePlanet): number {
  return ROSTER_DAYS.find((d) => d.planet === planet)?.day ?? ROSTER_LAST_DAY;
}

/** the residents met by `day` (inclusive), in the order they were met */
export function residentsBy(day: number): RosterPerson[] {
  return ROSTER_DAYS.filter((d) => d.day <= day).flatMap((d) => [...d.residents]);
}

/**
 * The oshi on `day` of the first journey (≥ 10, and after it: all eighteen; before day 3: none), in the order they come
 * around (the prototype's ROSTER: the newest residents first — three of them — then the Sushimon, then the residents met
 * earlier), so the people just met are among the eight on screen and the rest wait their turn.
 */
// `ordered` is kept for the callers of before (M-R351: MIKIE⭐︎DRILL left the oshi once an Obolo Order); M-R407: no oshi
// depends on it any more
export function oshiOn(day: number, _ordered = false): RosterPerson[] {
  if (day < ROSTER_FIRST_DAY) return [];
  const res = residentsBy(day).reverse();
  return [...res.slice(0, 3), ...SUSHIMON, ...res.slice(3)];
}

/** how many oshi on `day` (the handoff's table — M-R407: MIKIE⭐︎DRILL is a ダチ, MISAKO⭐︎ not yet: 9, 10, 11, 12, 15, 16, 17, 18) */
export const oshiCount = (day: number, ordered = false): number => oshiOn(day, ordered).length;

/** ダチ of the story: KIMORIN⭐︎ and MIKIE⭐︎DRILL (M-R407: hers from day 2 — `ordered` no longer matters) */
export function dachiOf(_ordered = false): RosterPerson[] {
  return [KIMORIN, MIKIE];
}

/** every name that may appear as a character on a home (M-R342) */
export const HOME_CAST: ReadonlySet<string> = new Set([KIMORIN.name, 'KIMORIN', MIKIE.name, ...SUSHIMON.map((p) => p.name), ...ROSTER_DAYS.flatMap((d) => d.residents.map((p) => p.name))]);
