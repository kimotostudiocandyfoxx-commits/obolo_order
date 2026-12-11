import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { D3M_STILL, D3M_THREE, DAY3_BEFORE, DAY3_NEW_HOME } from './day3';
import { SHOTS } from './shots';
import type { Step } from './script';
import { linesOf, stageOf } from './stage';

/** day 3's morning (D04-S002, client 2026-11-29): the Moon temple's great hall, the three-shot and KIMORIN's solo */
const PUB = join(__dirname, '../../public/onboarding');
const morning = (steps: Step[]) => {
  const a = steps.findIndex((s) => s.t === 'scene' && s.id === 'D04-S002');
  const b = steps.findIndex((s, k) => k > a && s.t === 'scene');
  return steps.slice(a, b);
};
/** each say with the shot standing over it (the last still before it) */
const framed = (steps: Step[]) => {
  let shot: string | undefined;
  return steps.flatMap((s) => {
    if (s.t === 'still') shot = s.image === D3M_STILL ? s.shot : undefined;
    return s.t === 'say' ? [{ who: s.who, text: s.text, shot }] : [];
  });
};

describe("day 3's morning in the Moon temple's hall (D04-S002)", () => {
  for (const [name, day] of [['before', DAY3_BEFORE], ['new home', DAY3_NEW_HOME]] as const) {
    const m = morning(day);
    it(`${name}: every shot it names exists, on the hall plate (the Moon home's hall)`, () => {
      const shots = m.flatMap((s) => (s.t === 'still' && s.shot ? [s.shot] : []));
      expect(shots).toContain(D3M_THREE);
      expect(shots.some((id) => id.startsWith('d3m-kimorin-'))).toBe(true);
      for (const id of shots) expect(SHOTS[id], id).toBeDefined();
      expect(existsSync(join(PUB, `${D3M_STILL}.jpg`))).toBe(true);
      // the old directions (月の神殿。窓の外に、青い地球 / KIMORINがこちらを向いて立っている) are gone
      expect(m.some((s) => s.t === 'still' && s.image === 's/moon-temple')).toBe(false);
    });
    it(`${name}: KIMORIN's lines on his solo shots, OBOLON's on the three-shot`, () => {
      const lines = framed(m);
      const kim = lines.filter((l) => l.who === 'KIMORIN');
      const obo = lines.filter((l) => l.who === 'OBOLON');
      expect(kim.length).toBeGreaterThanOrEqual(7);
      for (const l of kim) {
        expect(l.shot, l.text).toMatch(/^d3m-kimorin-/);
        expect(SHOTS[l.shot!].cast).toEqual(['KIMORIN']);
        expect(SHOTS[l.shot!].layers?.some((x) => x.src === 'obolon')).toBe(false);
      }
      for (const l of obo) expect(l.shot, l.text).toBe(D3M_THREE);
    });
  }
  it('the three-shot: OBOLON at the centre, the backs big and soft in front, pinpon and {bati} small', () => {
    const L = SHOTS[D3M_THREE].layers!;
    const by = (src: string) => L.find((l) => l.src === src)!;
    expect(by('obolon').x).toBe(50);
    expect(by('@me-back').x).toBeGreaterThan(70);
    expect(by('kimorin-sun-back').x).toBeLessThan(30);
    for (const b of ['@me-back', 'kimorin-sun-back']) expect(by(b).blur).toBeGreaterThanOrEqual(3);
    for (const s of ['unchi-pinpon', '@bati']) expect(by(s).h).toBeLessThan(by('@me-back').h / 4);
    for (const l of L) if (!l.src.startsWith('@')) expect(existsSync(join(PUB, `${l.src}.webp`)), l.src).toBe(true);
  });
  it('is staged as the film (client 2026-12-11: no cinema round frames) with the subtitles of day 3', () => {
    expect(stageOf('D04-S002')).toBe('row');
    expect(linesOf('D04-S002', 'row')).toBe('subtitles');
  });
});
