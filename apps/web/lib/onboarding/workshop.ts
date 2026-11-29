import type { Step } from './script';

/**
 * M-R349 (script 「毎日の順番を本番に」, 案A): on days 3–10 the morning on the Moon is short — OBOLON sends {neo} off
 * (「、、、〇〇へ、遊びに行け。」) and the rocket leaves at once. The day's kind of work is made only after the planet
 * has been seen: {bati}「工房に行こう！」 → Bluena's gate to the Moon workshop (OBOLON 「お前は、ついに、〜を、作れる
 * ようになる。」) → make and send → the gate back to the planet.
 *
 * SYS-S001 (the day's 88 minutes in space): ① the count starts as the rocket leaves the Moon in the morning; ⑤ it stops
 * while {neo} is in the workshop and goes on from there once back on the planet; ⑥ the day's NEW kind of work can be
 * made only from OBOLON's line in the workshop on: when the 88 minutes ran out on the planet before the workshop, the
 * kind waits until the next day, when the story goes on from the planet and reaches the workshop (lib/atelier/told.ts).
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

/** 〔門が閉じて、〇〇へ戻る〕 — back on the planet, the day's 88 minutes go on from where they stopped (⑤) */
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
