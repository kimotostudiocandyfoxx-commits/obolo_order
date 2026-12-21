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

import { HERO_SLOT, PICK_CAM, holoSlot, holoSpread, padFriendSpot, padHeroSlot, padPickDist } from './summon';
describe('the picker close-up and the hero\'s slot (owner 12/21: a frontal close-up, the hero in front of the shell)', () => {
  const ASPECTS = [360 / 640, 390 / 844, 430 / 932, 768 / 1024, 1024 / 768, 1180 / 820, 1366 / 1024];
  it('the hologram row fills the width and the row with the shell fits the height, at every aspect', () => {
    for (const a of ASPECTS) {
      const fov = 38, t = Math.tan((fov * Math.PI) / 360), d = padPickDist(a, fov);
      const halfW = Math.abs(holoSlot(1).x) * holoSpread(a) + PICK_CAM.holoHalfW;
      expect(d).toBeGreaterThanOrEqual(PICK_CAM.minDist);
      if (d < PICK_CAM.maxDist) {
        expect(d * t * a).toBeGreaterThanOrEqual(halfW - 1e-9); // the row is inside the width
        expect((PICK_CAM.up + PICK_CAM.down) / (2 * d * t)).toBeLessThanOrEqual(PICK_CAM.fillH + 1e-9); // and inside the height share
      }
    }
  });
  it('closer on a wide screen than on a narrow phone would not crop: the row is never wider than the screen', () => {
    expect(padPickDist(0.46, 38)).toBeGreaterThan(padPickDist(1.4, 38) * 0.6);
  });
  it('the hero slot is in front of the shell, outside its collider, left of the view line', () => {
    const s = padHeroSlot(), f = padFront();
    const rel = { x: s.x - PAD.x, z: s.z - PAD.z };
    expect(rel.x * f.x + rel.z * f.z).toBeCloseTo(HERO_SLOT.front, 6); // along the shell's front
    expect(Math.hypot(rel.x, rel.z)).toBeGreaterThan(padColliderR(0.25) + 0.2);
    // the camera sits in front on the axis looking back: its left is (-f.z, f.x)
    expect(rel.x * -f.z + rel.z * f.x).toBeCloseTo(HERO_SLOT.left, 6);
  });
  it('the summoned friend steps to a spot just outside the collider, in front', () => {
    const r = padColliderR(0.25), s = padFriendSpot(r), f = padFront();
    expect(Math.hypot(s.x - PAD.x, s.z - PAD.z)).toBeGreaterThan(r + 0.5);
    expect((s.x - PAD.x) * f.x + (s.z - PAD.z) * f.z).toBeGreaterThan(0);
  });
});

import { REARM_GAP, RIM_DWELL, RIM_NEAR, dwellIdle, dwellStep, nearPadRim, padExitSpot, padGap, padHeroSlot as heroSlot2 } from './summon';
describe('the rim-dwell trigger re-arms only after the hero leaves the zone (the picker must not reopen by itself)', () => {
  const stand = (s: ReturnType<typeof dwellIdle>, gap: number, secs: number, open = false) => {
    let cur = s, fired = false;
    for (let t = 0; t < secs; t += 0.05) { const r = dwellStep(cur, { dt: 0.05, gap, stopped: true, plaza: true, open }); cur = r.s; fired = fired || r.fire; }
    return { s: cur, fired };
  };
  it('the front slot is inside the rim zone (the cause of the bug)', () => {
    const h = heroSlot2(); expect(nearPadRim(h.x, h.z, 0.2)).toBe(true);
  });
  it('armed: standing still in the zone fires after the dwell; walking in on purpose still works', () => {
    expect(stand(dwellIdle(), 0.3, RIM_DWELL + 0.2).fired).toBe(true);
    expect(stand(dwellIdle(), 0.3, RIM_DWELL - 0.2).fired).toBe(false);
  });
  it('after it opened (by dwell or a tap) it is disarmed: standing in the zone for many seconds never fires', () => {
    const s = stand(dwellIdle(), 0.3, 1, true).s;
    expect(s.armed).toBe(false);
    expect(stand(s, 0.3, 20).fired).toBe(false);
    expect(stand(s, RIM_NEAR + 0.1, 20).fired).toBe(false); // just outside the zone but inside the re-arm gap: still disarmed
  });
  it('re-arms only once the hero has been beyond the re-arm gap, then fires again on a new dwell', () => {
    let s = stand(dwellIdle(), 0.3, 1, true).s;
    s = stand(s, REARM_GAP + 0.1, 0.2).s;
    expect(s.armed).toBe(true);
    expect(stand(s, 0.3, RIM_DWELL + 0.2).fired).toBe(true);
  });
  it('the exit spot is beyond the re-arm gap and the picker\'s hero slot is not', () => {
    const e = padExitSpot(padColliderR(0.2));
    expect(padGap(e.x, e.z, 0.2)).toBeGreaterThan(REARM_GAP);
    const h = heroSlot2(); expect(padGap(h.x, h.z, 0.2)).toBeLessThan(REARM_GAP);
  });
});
