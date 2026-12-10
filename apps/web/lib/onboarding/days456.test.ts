import { describe, expect, it } from 'vitest';
import { DAY4_LIGHT, DAY5_LIGHT, DAY6_LIGHT } from './days456';
import { DAY4_NEW_HOME } from './day4';
import { DAY5_NEW_HOME } from './day5';
import { DAY6_NEW_HOME } from './day6';
import type { Step } from './script';

const scenes = (d: Step[]) => d.flatMap((s) => (s.t === 'scene' ? [s.id] : []));
const labels = (d: Step[]) => d.flatMap((s) => (s.t === 'label' ? [s.id] : []));
const targets = (d: Step[]) => d.flatMap((s) => (s.t === 'goto' ? [s.id] : s.t === 'branch' ? [...Object.values(s.cases), ...(s.otherwise ? [s.otherwise] : [])] : []));
const caps = (d: Step[]) => d.flatMap((s) => (s.t === 'caption' ? [s.text] : []));
const sets = (d: Step[]) => d.flatMap((s) => (s.t === 'set' ? [s.key] : []));

describe('M-R401 (client 2026-12-03): days 4–6 — Jupiter, Mercury, Mars as one block in day 3’s shape', () => {
  const days: [number, Step[], Step[], string, string, string[]][] = [
    [4, DAY4_LIGHT, DAY4_NEW_HOME, 'jupiter', '大根カイザーが、推しになった', ['D05-S001', 'D05-S002', 'D05-S005', 'D05-S007', 'D05-S009']],
    [5, DAY5_LIGHT, DAY5_NEW_HOME, 'mercury', 'フリージーが、推しになった', ['D06-S001', 'D06-S002', 'D06-S005', 'D06-S006', 'D06-S008']],
    [6, DAY6_LIGHT, DAY6_NEW_HOME, 'mars', 'ヒポキンが、推しになった', ['D07-S002', 'D07-S003', 'D07-S004', 'D07-S007']],
  ];
  for (const [day, light, now, planet, bond, ids] of days) {
    it(`day ${day}: plays as the new-home day, its scenes in order, every jump lands, it ends`, () => {
      expect(now).toBe(light);
      expect(scenes(light).filter((id) => ids.includes(id))).toEqual(ids);
      const ls = labels(light);
      expect(new Set(ls).size).toBe(ls.length);
      for (const t of targets(light)) expect(ls).toContain(t);
      expect(light[light.length - 1]).toEqual({ t: 'end' });
    });
    it(`day ${day}: the ${planet} home behind the lines, the oshi told by its bond telop, one atelier in {bati}'s chat`, () => {
      expect(light.some((s) => s.t === 'homestage' && s.planet === planet && s.stage === 'oshi')).toBe(true);
      expect(caps(light)).toContain(bond);
      expect(light.filter((s) => s.t === 'chatroom')).toHaveLength(1);
      expect(light.filter((s) => s.t === 'atelier')).toHaveLength(1);
      // 2026-12-09: no 'clock' steps any more (the 88-minute limit is gone, M-R419)
      expect(light.some((s) => (s as { t: string }).t === 'clock')).toBe(false);
      expect(sets(light)).toContain(`f_d0${day + 1}_done`);
    });
  }
  it('day 4 gives the spellbook, day 5 Bluena, day 6 the compass, KIMORIN’s movie and the golden page (no star: M-R471)', () => {
    expect(sets(DAY4_LIGHT)).toContain('f_spellbook');
    expect(sets(DAY5_LIGHT)).toContain('f_bluena');
    expect(sets(DAY6_LIGHT)).toEqual(expect.arrayContaining(['f_compass', 'f_d07_kimorin_mv', 'f_d07_golden']));
    expect(sets(DAY6_LIGHT)).not.toContain('f_d07_kimorin_star');
  });
});
