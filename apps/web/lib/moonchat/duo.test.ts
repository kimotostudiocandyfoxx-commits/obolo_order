import { describe, expect, it } from 'vitest';
import { FOCUS, IDLE, bubbleCx, duoLayout, figurePose, focusStart, focusTick, handoverTransform, holdMs, poseTransform } from './duo';

const PHONE = duoLayout({ w: 390, h: 844, bottomUi: 130 });
const PAD = duoLayout({ w: 1180, h: 820, bottomUi: 130 });
describe('focus state', () => {
  it('the speaker takes the camera and releases after the line + 0.4 s', () => {
    let s = focusStart('friend', 1000, 2);
    expect(s.focus).toBe('friend'); expect(s.releaseAt).toBe(1000 + 2000 + 400);
    expect(focusTick(s, 3300).focus).toBe('friend');
    expect(focusTick(s, 3400)).toEqual(IDLE);
    s = focusStart('me', 1500, 0.2); expect(s.releaseAt).toBe(1500 + holdMs(0.2)); expect(holdMs(0.2)).toBe(1400);
  });
  it('a new line swings the camera to the other side', () => { const a = focusStart('me', 0, 1); const b = focusStart('friend', 500, 1); expect(a.focus).not.toBe(b.focus); });
});
describe('geometry', () => {
  it('phone: each figure about 46 % of the width, the friend left and me right on one floor', () => {
    expect(PHONE.figW / 390).toBeCloseTo(0.46, 2); expect(PHONE.slot.friend).toBeLessThan(195); expect(PHONE.slot.me).toBeGreaterThan(195);
  });
  it('speaker x1.35 (about 62 % of the phone width), listener x0.85, neutral x1', () => {
    expect(figurePose(PHONE, 'friend', 'friend').s).toBe(1.35); expect(figurePose(PHONE, 'me', 'friend').s).toBe(0.85); expect(figurePose(PHONE, 'friend', 'none').s).toBe(1);
    expect(PHONE.figW * 1.35 / 390).toBeCloseTo(0.62, 1);
  });
  it('the speaker slides toward the centre, the listener stays at its edge', () => {
    expect(figurePose(PHONE, 'friend', 'friend').cx).toBeGreaterThan(PHONE.slot.friend);
    expect(figurePose(PHONE, 'me', 'me').cx).toBeLessThan(PHONE.slot.me);
    expect(figurePose(PHONE, 'me', 'friend').cx).toBeGreaterThanOrEqual(PHONE.slot.me);
  });
  it('figures stay on the screen in every focus', () => {
    for (const g of [PHONE, PAD]) for (const who of ['friend', 'me'] as const) for (const f of ['none', 'friend', 'me'] as const) {
      const p = figurePose(g, who, f), half = (g.figW * p.s) / 2;
      expect(p.cx - half).toBeGreaterThanOrEqual(0); expect(p.cx + half).toBeLessThanOrEqual(g.w);
    }
  });
  it('the bubble leans toward the speaker and sits above the tallest head (never over a face)', () => {
    expect(bubbleCx(PHONE, 'friend')).toBeLessThan(195); expect(bubbleCx(PHONE, 'me')).toBeGreaterThan(195); expect(bubbleCx(PHONE, 'none')).toBe(195);
    expect(PHONE.bubbleBottom).toBeLessThanOrEqual(PHONE.floorY - PHONE.figH * FOCUS.speaker);
  });
  it('the history list sits above the bubble', () => { expect(PHONE.listTop + PHONE.listH).toBeLessThanOrEqual(PHONE.bubbleBottom - PHONE.bubbleMaxH); });
  it('wider screens: more spacing, the height limits the size', () => { expect(PAD.slot.me - PAD.slot.friend).toBeGreaterThan(PHONE.slot.me - PHONE.slot.friend); expect(PAD.figH).toBeLessThanOrEqual(0.44 * 820 + 1); });
});
describe('transforms', () => {
  it('the friend turns right, mine turns left', () => { expect(poseTransform(PHONE, 'friend', 'none')).toContain('rotateY(10deg)'); expect(poseTransform(PHONE, 'me', 'none')).toContain('rotateY(-10deg)'); });
  it('the hand-over starts at the 3D friend rect and glides to the slot', () => {
    const t = handoverTransform(PHONE, { cx: PHONE.slot.friend + 20, bottom: PHONE.floorY - 10, h: PHONE.figH * 1.2 });
    expect(t).toContain('translate(20.0px, -10.0px)'); expect(t).toContain('scale(1.200)');
  });
});
