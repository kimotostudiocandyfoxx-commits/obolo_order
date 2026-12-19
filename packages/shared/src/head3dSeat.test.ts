import { describe, expect, it } from 'vitest';
import { CHIN_IO, ROBE_BODY, SEAT_LIMITS, measureHead, seatOnBody, seatQa } from './head3dSeat';

// design/spec/user-head-pipeline.md §3a (owner 2026-12-19 round 2: the face must not sit in front of the body, the neck
// must be the body's size or not show). A synthetic chibi head in the head frame (height 1, front +z): a thick neck (skin),
// a face half-sphere in front (skin), a skull / hair mass (not skin); optional big hair behind, a neck block jutting forward
// under the chin (Tripo's chunky necks), a side ponytail.
function head(o: { hairBack?: number; faceZ?: number; jaw?: number; block?: boolean; sideHair?: number } = {}) {
  const pos: number[] = [];
  const skin: number[] = [];
  const add = (x: number, y: number, z: number, s: boolean) => (pos.push(x, y, z), skin.push(s ? 1 : 0));
  const faceZ = o.faceZ ?? 0.12, jaw = o.jaw ?? 0.22;
  for (let y = 0; y <= jaw; y += 0.01) for (let a = 0; a < 24; a++) add(0.13 * Math.cos((a / 24) * 2 * Math.PI), y, 0.13 * Math.sin((a / 24) * 2 * Math.PI), true);
  if (o.block) for (let y = 0.1; y <= jaw; y += 0.01) for (let x = -0.1; x <= 0.1; x += 0.02) add(x, y, 0.3, true);
  for (let y = jaw; y <= jaw + 0.35; y += 0.01) for (let a = -12; a <= 12; a++) { const t = (a / 12) * (Math.PI / 2); const r = 0.3 * Math.sqrt(Math.max(0, 1 - ((y - jaw - 0.17) / 0.2) ** 2)); add(r * Math.sin(t), y, faceZ + r * 0.6 * Math.cos(t), true); }
  for (let k = 0; k < 2000; k++) { const u = Math.acos(1 - 2 * ((k + 0.5) / 2000)), v = k * 2.39996; add(0.38 * Math.sin(u) * Math.cos(v), 0.62 + 0.36 * Math.cos(u), -0.05 + 0.38 * Math.sin(u) * Math.sin(v), false); }
  for (let k = 0; k < (o.hairBack ? 800 : 0); k++) add(((k % 40) / 40 - 0.5) * 0.7, 0.2 + ((k / 40) | 0) * 0.025, -0.3 - (o.hairBack ?? 0) * ((k % 7) / 7), false);
  for (let k = 0; k < (o.sideHair ? 600 : 0); k++) add(0.4 + (o.sideHair ?? 0) * ((k % 5) / 5), 0.3 + (k / 600) * 0.5, -0.05, false);
  return { pos: new Float32Array(pos), skin: Uint8Array.from(skin), neckY: 0.06 };
}
const K = 0.5;

describe('head3dSeat: the head seated on the robe body', () => {
  it('a plain head: face front at the canonical plane over the chest, chin just above the collar, the neck trimmed to the body', () => {
    const m = measureHead(head());
    expect(m.jawFound).toBe(true);
    expect(m.jawY).toBeCloseTo(0.22, 1);
    const s = seatOnBody(m, K);
    expect(s.world.faceFront).toBeCloseTo(ROBE_BODY.faceFront, 3);
    expect(s.world.chinGap).toBeCloseTo(ROBE_BODY.chinLift, 3);
    expect(s.neckRMax * K).toBeCloseTo(ROBE_BODY.neckR, 5); // the visible neck is the body's neck, never the head's thick one
    expect(s.cutY).toBeLessThan(m.jawY);
    expect(Math.abs(s.world.tilt)).toBeLessThan(0.01);
    expect(seatQa(s).ok).toBe(true);
  });

  it('big hair behind (afro / braids / drape) does not push the face forward (the old box-centre bug)', () => {
    const a = seatOnBody(measureHead(head()), K);
    const b = seatOnBody(measureHead(head({ hairBack: 0.5 })), K);
    expect(b.world.faceFront).toBeCloseTo(a.world.faceFront, 3);
    expect(b.z).toBeCloseTo(a.z, 3);
  });

  it('a side ponytail does not move the head sideways', () => {
    const s = seatOnBody(measureHead(head({ sideHair: 0.3 })), K);
    expect(Math.abs(s.x)).toBeLessThan(0.02);
    expect(seatQa(s).ok).toBe(true);
  });

  it('a neck block jutting forward under the chin is not taken for the chin when the eye line is known', () => {
    const raw = measureHead(head({ block: true, jaw: 0.3 }));
    expect(raw.jawY).toBeLessThan(0.15); // the profile step finds the block
    const eyeY = 0.3 + 1.2 * 0.2, eyeFrac = 0.2;
    const m = measureHead({ ...head({ block: true, jaw: 0.3 }), eyeY, eyeFrac });
    expect(m.jawClamped).toBe(true);
    expect(m.jawY).toBeGreaterThanOrEqual(eyeY - CHIN_IO[1] * eyeFrac - 1e-9);
  });

  it('round 3: a neck line inside a long chin (the scan began on the face) is rescanned from below; the chin is the real one', () => {
    const eyeFrac = 0.18, eyeY = 0.22 + 1.5 * eyeFrac;
    const m = measureHead({ ...head({ jaw: 0.22 }), neckY: 0.3, eyeY, eyeFrac });
    expect(m.jawY).toBeGreaterThan(0.2);
    expect(m.jawY).toBeLessThan(0.25);
    expect(m.jawClamped).toBe(false);
  });

  it('QA fails a head whose chin would sit inside the collar, whose face would sit far ahead, or with no jaw', () => {
    const s = seatOnBody(measureHead(head()), K);
    expect(seatQa({ ...s, world: { ...s.world, chinGap: -0.01 } }).fails.join()).toMatch(/chinGap/);
    expect(seatQa({ ...s, world: { ...s.world, faceOverChest: 0.2 } }).fails.join()).toMatch(/faceOverChest/);
    expect(seatQa({ ...s, m: { ...s.m, jawFound: false } }).fails.join()).toMatch(/jaw not found/);
    // round 3: a face set back behind the native plane, no visible neck, a jaw inside the collar
    expect(seatQa({ ...s, world: { ...s.world, faceOverChest: 0.0 } }).fails.join()).toMatch(/faceOverChest/);
    expect(seatQa({ ...s, world: { ...s.world, chinRaise: 0.05 } }).fails.join()).toMatch(/chinRaise/);
    expect(seatQa({ ...s, world: { ...s.world, chinGap: 0.2 } }).fails.join()).toMatch(/chinGap/);
    expect(seatQa({ ...s, world: { ...s.world, rimClear: -0.01 } }).fails.join()).toMatch(/rimClear/);
  });

  it('round 6: the cranium leads the depth: its centre at ROBE_BODY.cranium whatever the nose', () => {
    const eyeFrac = 0.2, jaw = 0.22, eyeY = jaw + 1.3 * eyeFrac;
    const m = measureHead({ ...head({ jaw }), eyeY, eyeFrac });
    expect(m.eye?.cranium).toBeDefined();
    const k = (0.183 * ROBE_BODY.eyeH!) / eyeFrac;
    const s = seatOnBody(m, k);
    expect(s.world.cranium).toBeCloseTo(ROBE_BODY.cranium!, 6);
    // a longer nose does not move the head back
    const nosy = seatOnBody({ ...m, face: { ...m.face, front: m.face.front + 0.1 } }, k);
    expect(nosy.z).toBeCloseTo(s.z, 9);
  });

  it('round 4: every head has its eyes at the gold eye line and its nose at the gold plane, whatever its chin', () => {
    const eyeFrac = 0.2;
    for (const jaw of [0.2, 0.26]) {
      const eyeY = jaw + 1.3 * eyeFrac;
      const m = measureHead({ ...head({ jaw }), eyeY, eyeFrac });
      expect(m.eye).toBeDefined();
      const k = (0.183 * ROBE_BODY.eyeH!) / eyeFrac;
      const s = seatOnBody(m, k);
      expect(s.world.eyeH).toBeCloseTo(ROBE_BODY.eyeH!, 4);
      expect(s.world.chinGap).toBeGreaterThanOrEqual((ROBE_BODY.chinMin ?? 0) - 1e-9);
      expect(seatQa(s).ok).toBe(true);
    }
  });

  it('round 4: a short chin is lifted to chinMin, a beard past CHIN_IO may rest on the collar', () => {
    const eyeFrac = 0.2, jaw = 0.22;
    const m = measureHead({ ...head({ jaw }), eyeY: jaw + 1.3 * eyeFrac, eyeFrac });
    const k = (0.183 * ROBE_BODY.eyeH!) / eyeFrac;
    const high = seatOnBody(m, k, { ...ROBE_BODY, chinMin: 0.2 });
    expect(high.world.chinRaise).toBeGreaterThan(0);
    expect(high.world.chinGap).toBeCloseTo(0.2, 4);
    const beard = seatOnBody({ ...m, jawY: m.eye!.y - 1.8 * eyeFrac }, k, { ...ROBE_BODY, chinMin: 0.2 });
    // the chin point is held at CHIN_IO[1] under the eyes (not the beard's bottom at 1.8): the beard below it may overlap
    // the collar
    expect(beard.world.chinRaise).toBeCloseTo(high.world.chinRaise + (m.jawY - (m.eye!.y - 1.45 * eyeFrac)) * k, 6);
    expect(beard.world.chinGap).toBeCloseTo(0.2, 4);
    expect((beard.m.jawY - beard.y) * k + ROBE_BODY.socketY).toBeLessThan(ROBE_BODY.collarTop + 0.2);
  });

  it('the limits are the documented ones', () => {
    expect(SEAT_LIMITS).toEqual({ faceOverChest: [0.03, 0.16], chinGap: [-0.001, 0.1], chinRaise: [0, 0.02], rimClear: [0.005, 9], jaw: [1, 1] });
  });
});
