import { describe, expect, it } from 'vitest';
import { CAM_FOR_PAD, PAD, PAD_YAW, padBusy, padCamOffset, padColliderR, padFocus, padFront, reduceSummon, type SummonPhase } from './summon';
import { RUN, idleRun, startRun, stepRun, stopPointFor } from './autoRun';
import { sparkLayout, sparkleCount, sparkleStep, sparkleWanted } from '@/components/moon3d/padSparkle';

describe('summon -> standing -> chat is always reached', () => {
  it('the shell sequence ends in `chat`, where the world (not the pad) owns the hero', () => {
    let p: SummonPhase = 'closed';
    const seq: [Parameters<typeof reduceSummon>[1]['type'], SummonPhase][] = [['open', 'open'], ['confirm', 'closing'], ['lidShut', 'hold'], ['held', 'rising'], ['risen', 'chat']];
    for (const [e, want] of seq) { p = reduceSummon(p, { type: e } as never, true); expect(p).toBe(want); }
    // the R138 bug: the pad counted `chat` as open, so the auto-run (aborted while the pad is open) died on its first frame and the chat never started
    expect(padBusy('chat')).toBe(false); expect(padBusy('sinking')).toBe(false); expect(padBusy('closed')).toBe(false);
    for (const b of ['open', 'solidify', 'closing', 'hold', 'rising'] as SummonPhase[]) expect(padBusy(b)).toBe(true);
  });
  it('the run is not aborted once the friend stands (abort = no chat id or pad busy)', () => {
    const run = startRun({ x: 0, z: 4.4 }, { x: 3.5, z: 5.1 }, []);
    const r = stepRun(run, { dt: 0.05, pos: { x: 0, z: 4.4 }, abort: padBusy('chat') });
    expect(r.s.phase).toBe('running'); expect(r.dir).not.toBeNull();
  });
  it('the conversation stop point is never inside the pad collider, from every side of the pad', () => {
    const hr = 0.35, pad = { x: PAD.x, z: PAD.z, r: padColliderR(hr) };
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832, hero = { x: PAD.x + Math.cos(a) * 6, z: PAD.z + Math.sin(a) * 6 };
      const r = stopPointFor({ friend: { x: PAD.x, z: PAD.z }, hero, dist: RUN.heights * 1, circles: [pad], bound: { centre: { x: 0, z: 0 }, r: 40 } });
      expect(Math.hypot(r.p.x - pad.x, r.p.z - pad.z)).toBeGreaterThanOrEqual(pad.r - 1e-6);
    }
  });
  it('a run that cannot finish ends as `timeout` after RUN.maxS (the world then starts the chat from where the hero stands)', () => {
    let s = startRun({ x: 0, z: 0 }, { x: 5, z: 0 }, []);
    for (let t = 0; t < RUN.maxS + 1 && s.phase === 'running'; t += 0.5) s = stepRun(s, { dt: 0.5, pos: { x: 0, z: 0 } }).s; // the hero never moves
    expect(s.phase).toBe('timeout'); expect(RUN.maxS).toBeLessThanOrEqual(8); expect(idleRun().phase).toBe('idle');
  });
});

describe('camera for the pad', () => {
  it('looks along the shell\'s front normal, ~27 deg down, and is the follow camera at k = 0', () => {
    const f = padFront(), o = padCamOffset(1, (40 * Math.PI) / 180, 10), h = Math.hypot(o.x, o.z);
    expect(f.x).toBeCloseTo(Math.sin(PAD_YAW)); expect(f.z).toBeCloseTo(Math.cos(PAD_YAW));
    expect(o.x / h).toBeCloseTo(f.x, 5); expect(o.z / h).toBeCloseTo(f.z, 5); // forward = -offset = -front (horizontal)
    expect(Math.atan2(o.y, h)).toBeCloseTo(CAM_FOR_PAD.pitch, 5);
    const o0 = padCamOffset(0, (40 * Math.PI) / 180, 10);
    expect(o0.x).toBeCloseTo(0); expect(Math.atan2(o0.y, Math.hypot(o0.x, o0.z))).toBeCloseTo((40 * Math.PI) / 180, 5);
  });
  it('the blend is monotone (a smooth path) and the focus lies on the shell\'s axis near the pad', () => {
    let last = -1;
    for (let k = 0; k <= 1.001; k += 0.1) { const o = padCamOffset(k, 0.7, 10); expect(o.x).toBeGreaterThanOrEqual(last - 1e-9); last = o.x; }
    const pf = padFocus(); expect(Math.hypot(pf.x - PAD.x, pf.z - PAD.z)).toBeLessThan(1);
  });
});

describe('pad sparkle', () => {
  it('has 14-24 specks (6 in light mode), seeded, 2-5 px, white / silver / a few gold', () => {
    expect(sparkleCount(false)).toBeGreaterThanOrEqual(14); expect(sparkleCount(false)).toBeLessThanOrEqual(24); expect(sparkleCount(true)).toBe(6);
    const a = sparkLayout(20, 0.85); expect(a).toEqual(sparkLayout(20, 0.85)); expect(a).not.toEqual(sparkLayout(20, 0.85, 6));
    for (const s of a) { expect(s.px).toBeGreaterThanOrEqual(2); expect(s.px).toBeLessThanOrEqual(5); }
    expect(a.some((s) => s.col === 0)).toBe(true); expect(a.some((s) => s.col === 2)).toBe(true);
  });
  it('shows only while the pad rests; shrinks away quickly and returns slowly', () => {
    expect(sparkleWanted('closed')).toBe(true);
    for (const p of ['open', 'closing', 'hold', 'rising', 'chat', 'sinking']) expect(sparkleWanted(p)).toBe(false);
    expect(sparkleStep(1, false, 0.3)).toBe(0); expect(sparkleStep(0, true, 0.3)).toBeLessThan(0.5);
  });
});

import { holoFrom } from './summon';
describe('hologram style', () => {
  it("defaults to the monochrome 'tint' look; ?holo=color opts into the colour cut-outs", () => {
    expect(holoFrom(null)).toBe('tint'); expect(holoFrom(undefined)).toBe('tint'); expect(holoFrom('x')).toBe('tint'); expect(holoFrom('color')).toBe('color');
  });
});
