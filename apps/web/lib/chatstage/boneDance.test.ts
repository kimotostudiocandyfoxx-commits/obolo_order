import { describe, expect, it } from 'vitest';
import { BONE_NAMES } from '@/lib/animal3d-rig/skeleton';
import { ARM_SCALE, DANCE_CLIP, danceBonesAt } from './boneDance';
import { DANCES, SONG } from './song';
import { rigEmoteOf } from './sticker3d';

const beat = 60 / 110;
describe('skeletal dance layer', () => {
  it('every dance has a clip; output is deterministic and bounded (arms <= 1.3 rad and NO outward raise: z <= 0.1; others <= 0.5), only known bones', () => {
    for (const d of DANCES) {
      expect(DANCE_CLIP[d]).toBeTruthy();
      for (let t = 0; t < 14; t += 0.037) {
        const a = danceBonesAt(d, t, { beat }, 0.8, false, 1, 'dog'), b = danceBonesAt(d, t, { beat }, 0.8, false, 1, 'dog'); expect(a).toEqual(b);
        for (const [k, e] of Object.entries(a)) { expect(BONE_NAMES).toContain(k); const arm = /^(upperArm|foreArm)/.test(k); const lim = arm ? 1.3 : 0.5; if (arm) expect(Math.abs(e![2]), `${d} ${k} z`).toBeLessThanOrEqual(0.1); for (const x of e!) { expect(Number.isFinite(x)).toBe(true); expect(Math.abs(x), `${d} ${k} @${t}`).toBeLessThanOrEqual(lim); } }
      }
    }
  });
  it('nothing before the lead-in, nothing when reduced, a fade-in over 0.4 s', () => {
    for (const d of DANCES) { expect(danceBonesAt(d, 0, { beat })).toEqual({}); expect(danceBonesAt(d, 5, { beat }, 1, true)).toEqual({}); }
    const mag = (t: number) => Object.values(danceBonesAt('wave', t, { beat }, 1, false, 1)).flat().reduce((s, x) => s + Math.abs(x ?? 0), 0);
    expect(mag(SONG.leadIn - 0.15)).toBeLessThan(mag(SONG.leadIn + 3.3) + 1e-9); expect(mag(SONG.leadIn - 0.19)).toBeLessThan(0.05);
  });
  it('the sheep (clasped arms) takes 15 % of the arm motion, the body parts are not scaled', () => {
    const t = SONG.leadIn + beat * 2.5; const dog = danceBonesAt('pop', t, { beat }, 1, false, 1, 'dog'), sheep = danceBonesAt('pop', t, { beat }, 1, false, 1, 'sheep');
    expect(ARM_SCALE.sheep).toBe(0.15); expect(Math.abs(sheep.upperArmL![0])).toBeCloseTo(Math.abs(dog.upperArmL![0]) * 0.15, 6); expect(sheep.earL).toEqual(dog.earL);
  });
  it('the side flips the swing', () => {
    const t = SONG.leadIn + beat * 0.5; const l = danceBonesAt('sway', t, { beat }, 0.5, false, 1), r = danceBonesAt('sway', t, { beat }, 0.5, false, -1); expect(l.upperArmL![0]).toBeCloseTo(-r.upperArmL![0], 9);
  });
  it('rigEmoteOf: hops / jolt bounce, a nod nods, a wave bounces (the side wave of the rig tears the sleeves), the rest has none', () => {
    expect(rigEmoteOf('hop')).toBe('bounce'); expect(rigEmoteOf('jolt')).toBe('bounce'); expect(rigEmoteOf('bigHop')).toBe('bounce'); expect(rigEmoteOf('nod')).toBe('nod');
    expect(rigEmoteOf('wave', 'cat')).toBe('bounce'); expect(rigEmoteOf('wave', 'sheep')).toBe('bounce'); expect(rigEmoteOf('droop')).toBeNull(); expect(rigEmoteOf('spin')).toBeNull();
  });
});
