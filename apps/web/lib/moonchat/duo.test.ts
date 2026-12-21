import { describe, expect, it } from 'vitest';
import { HUG_P, textMaxHeight, textMaxWidth } from './bubble';
import { fitPlan, FIT_MIN, backdropCam, duoPoses, screenBox, overlapFor, HYBRID, DOLLY, camTransform, dollyCam, dollyListenerX, parseDuoCam, FOCUS, IDLE, bubbleBottomY, parseChatLayout, bubbleCx, duoLayout, figurePose, focusStart, focusTick, handoverTransform, holdMs, poseTransform } from './duo';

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
  it('the bubble fits above the enlarged head on every screen (nothing runs off the top)', () => {
    for (const [w, h, b] of [[390, 844, 130], [360, 640, 120], [820, 1180, 140], [1180, 820, 280], [1180, 820, 130]] as const) { const g = duoLayout({ w, h, bottomUi: b }); expect(g.bubbleBottom - g.bubbleMaxH).toBeGreaterThanOrEqual(8); }
  });
  it('the history list sits above the bubble', () => { expect(PHONE.listTop + PHONE.listH).toBeLessThanOrEqual(PHONE.bubbleBottom - PHONE.bubbleMaxH); });
  it('wider screens: the pair is bigger than before and bubble room is kept', () => { expect(PAD.figH).toBeGreaterThan(0.34 * 820 + 1); expect(PAD.bubbleBottom - PAD.bubbleMaxH).toBeGreaterThan(0); });
});
describe('transforms', () => {
  it('the friend turns right, mine turns left', () => { expect(poseTransform(PHONE, 'friend', 'none')).toContain('rotateY(10deg)'); expect(poseTransform(PHONE, 'me', 'none')).toContain('rotateY(-10deg)'); });
  it('the hand-over starts at the 3D friend rect and glides to the slot', () => {
    const t = handoverTransform(PHONE, { cx: PHONE.slot.friend + 20, bottom: PHONE.floorY - 10, h: PHONE.figH * 1.2 });
    expect(t).toContain('translate(20.0px, -10.0px)'); expect(t).toContain('scale(1.200)');
  });
});

describe('default and bubble anchor', () => {
  it('duo is the default, solo only when asked', () => { expect(parseChatLayout(null)).toBe('duo'); expect(parseChatLayout('')).toBe('duo'); expect(parseChatLayout('solo')).toBe('solo'); expect(parseChatLayout('duo')).toBe('duo'); });
  it('the bubble stays at ONE fixed y for every focus and camera, above the tallest head', () => {
    for (const g of [PHONE, PAD]) {
      const y = bubbleBottomY(g, 'none');
      for (const f of ['friend', 'me', 'none'] as const) expect(bubbleBottomY(g, f)).toBe(y);
      for (const cam of ['scale', 'dolly', 'hybrid'] as const) for (const f of ['friend', 'me'] as const) {
        const p = duoPoses(g, f, cam);
        const head = g.floorY - g.figH * Math.max(p.friend.s, p.me.s) * p.cam.c;
        expect(y).toBeLessThanOrEqual(head - 4);
      }
    }
  });
});

describe('dolly camera variant', () => {
  it('hybrid is the default; scale and dolly only when asked', () => { expect(parseDuoCam(null)).toBe('hybrid'); expect(parseDuoCam('dolly')).toBe('dolly'); expect(parseDuoCam('scale')).toBe('scale'); });
  it('neutral = no camera move', () => { expect(dollyCam(PHONE, 'none')).toEqual({ c: 1, dx: 0 }); expect(camTransform(PHONE, 'none')).toBe('translateX(0.0px) scale(1)'); });
  it('the speaker comes to the middle (a little toward the listener side), pushed in x1.35', () => {
    for (const f of ['friend', 'me'] as const) {
      const { c, dx } = dollyCam(PHONE, f);
      expect(c).toBe(DOLLY.push);
      const x = PHONE.w / 2 + c * (PHONE.slot[f] - PHONE.w / 2) + dx;
      expect(x).toBeCloseTo(f === 'friend' ? 0.38 * PHONE.w : 0.62 * PHONE.w, 3);
    }
  });
  it('the listener stays partly in frame (its centre is on the screen), on the far side', () => {
    expect(dollyListenerX(PHONE, 'friend')).toBeGreaterThan(PHONE.w * 0.8); expect(dollyListenerX(PHONE, 'friend')).toBeLessThanOrEqual(PHONE.w * 1.02);
    expect(dollyListenerX(PHONE, 'me')).toBeLessThan(PHONE.w * 0.2); expect(dollyListenerX(PHONE, 'me')).toBeGreaterThanOrEqual(-PHONE.w * 0.02);
  });
  it('swinging from friend to me moves the pan smoothly through a single transform (no size jump)', () => { expect(dollyCam(PHONE, 'friend').c).toBe(dollyCam(PHONE, 'me').c); });
});

describe('hybrid camera and overlap', () => {
  it('parses hybrid', () => { expect(parseDuoCam('hybrid')).toBe('hybrid'); });
  it('push-in x1.2, speaker x1.2, listener x0.9', () => {
    const p = duoPoses(PHONE, 'friend', 'hybrid');
    expect(p.cam.c).toBe(1.2); expect(p.friend.s).toBe(1.2); expect(p.me.s).toBe(0.9);
  });
  it('BOTH figures stay fully inside the screen in every focus, on every screen', () => {
    for (const g of [PHONE, PAD, duoLayout({ w: 360, h: 640, bottomUi: 120 }), duoLayout({ w: 430, h: 932, bottomUi: 130 })]) for (const f of ['none', 'friend', 'me'] as const) {
      const p = duoPoses(g, f, 'hybrid');
      for (const who of ['friend', 'me'] as const) { const b = screenBox(g, who, p); expect(b.cx - b.half).toBeGreaterThanOrEqual(HYBRID.margin - 1e-6); expect(b.cx + b.half).toBeLessThanOrEqual(g.w - HYBRID.margin + 1e-6); }
    }
  });
  it('the speaker is nearer the middle than the listener', () => {
    const p = duoPoses(PHONE, 'friend', 'hybrid');
    expect(Math.abs(screenBox(PHONE, 'friend', p).cx - 195)).toBeLessThan(Math.abs(screenBox(PHONE, 'me', p).cx - 195));
  });
  it('scale and dolly keep their old behaviour through duoPoses', () => {
    expect(duoPoses(PHONE, 'friend', 'scale').friend.s).toBe(1.35); expect(duoPoses(PHONE, 'friend', 'dolly').cam.c).toBe(1.35);
  });
  it('overlap lowers the floor line by about 0.7 of the tray height and never moves it up', () => {
    const a = duoLayout({ w: 390, h: 844, bottomUi: 230 }), b = duoLayout({ w: 390, h: 844, bottomUi: 230, overlap: overlapFor(106) });
    expect(b.floorY - a.floorY).toBe(74); expect(overlapFor(0)).toBe(0);
  });
});

describe('long lines and the safe area', () => {
  const sizes = [[360, 640, 184, 52], [390, 844, 184, 52], [430, 932, 184, 52], [820, 1180, 130, 0], [1180, 820, 130, 0]] as const;
  it('the fixed bubble stays on screen: its top edge is inside the safe area and its base above the floor', () => {
    for (const [w, h, b, o] of sizes) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      expect(g.bubbleBottom - g.bubbleMaxH).toBeGreaterThanOrEqual(8);
      expect(g.bubbleBottom).toBeLessThan(g.floorY);
    }
  });
  it('the longest realistic line (80 to 120 characters) fits with a readable font on every phone and iPad, the smallest phone included', () => {
    for (const [w, h, b, o] of sizes) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      const phone = w < 760, base = phone ? 20 : 23, pad = phone ? 22 : 30;
      for (const n of [24, 80, 100, 120]) {
        const f = fitPlan(n, g, base, pad);
        expect(f.fits).toBe(true);
        expect(f.k).toBeGreaterThanOrEqual(FIT_MIN);
        expect(base * f.k).toBeGreaterThanOrEqual(12);
      }
    }
  });
  it('a short line keeps the full size', () => { const g = duoLayout({ w: 390, h: 844, bottomUi: 184, overlap: 52 }); expect(fitPlan(20, g, 20, 22)).toMatchObject({ k: 1, pad: 22, lh: 1.35 }); });
});

describe('the backdrop follows the camera', () => {
  it('push and pan with parallax, never below 1, never showing an edge', () => {
    for (const [w, h, b, o] of [[360, 640, 184, 52], [390, 844, 184, 52], [1180, 820, 130, 0]] as const) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      for (const cam of ['dolly', 'hybrid'] as const) for (const f of ['friend', 'me'] as const) {
        const c = duoPoses(g, f, cam).cam, bd = backdropCam(g, c);
        expect(bd.c).toBeGreaterThan(1); expect(bd.c).toBeLessThan(c.c); // moves, but less than the figures (parallax)
        expect(Math.abs(bd.dx)).toBeLessThanOrEqual((g.w * (bd.c - 1)) / 2 + 1e-6);
        expect(g.w / 2 - bd.c * (g.w / 2) + bd.dx).toBeLessThanOrEqual(1e-6); // left edge covered
        expect(g.w / 2 + bd.c * (g.w / 2) + bd.dx).toBeGreaterThanOrEqual(g.w - 1e-6); // right edge covered
      }
      expect(backdropCam(g, { c: 1, dx: 0 })).toEqual({ c: 1, dx: 0 });
    }
  });
});

describe('wide screens: the pair stays close together and large', () => {
  const WIDE: [number, number][] = [[768, 1024], [820, 1180], [1024, 768], [1180, 820], [1366, 1024], [1440, 900], [1920, 1080]];
  const geo = (w: number, h: number) => { const arcH = w < 760 ? 74 : 148; const bottom = 14 + (w < 760 ? 88 : 96) + 8 + arcH; return duoLayout({ w, h, bottomUi: bottom, overlap: overlapFor(arcH) }); };
  it('the gap between the figures is 1.25 figure widths (a phone has about 1.0), never the screen edges', () => {
    for (const [w, h] of WIDE) { const g = geo(w, h); expect((g.slot.me - g.slot.friend) / g.figW).toBeCloseTo(1.25, 5); expect(g.slot.friend + g.slot.me).toBeCloseTo(w, 5); }
    const p = duoLayout({ w: 390, h: 844, bottomUi: 184, overlap: 52 });
    expect((p.slot.me - p.slot.friend) / p.figW).toBeCloseTo(1.0, 5);
  });
  it('the stage is at most 1.6 x the figure height (or the pair itself) and the pair is inside it, centred', () => {
    for (const [w, h] of WIDE) {
      const g = geo(w, h);
      expect(g.stageW).toBeLessThanOrEqual(Math.max(1.6 * g.figH, g.slot.me - g.slot.friend + g.figW) + 1e-6);
      expect(g.stageW).toBeLessThanOrEqual(w);
      expect(g.slot.friend - g.figW / 2).toBeGreaterThanOrEqual(w / 2 - g.stageW / 2 - 1e-6);
      expect(g.slot.me + g.figW / 2).toBeLessThanOrEqual(w / 2 + g.stageW / 2 + 1e-6);
    }
  });
  it('the figures are as tall as the room allows (bubble above, composer below) and bigger than the old 0.34 h cap', () => {
    for (const [w, h] of [[1180, 820], [1440, 900], [1920, 1080]] as [number, number][]) { const g = geo(w, h); expect(g.figH).toBeGreaterThan(0.34 * h); expect(g.bubbleBottom - g.bubbleMaxH).toBeGreaterThanOrEqual(8); expect(g.bubbleBottom).toBeLessThan(g.floorY); }
  });
  it('the pair uses at most 80 % of the width and the bubble keeps a reading width', () => {
    for (const [w, h] of WIDE) { const g = geo(w, h); expect(g.slot.me - g.slot.friend + g.figW).toBeLessThanOrEqual(0.8 * w + 1e-6); expect(g.bubbleMaxW).toBeLessThanOrEqual(680); }
  });
  it('the phone is unchanged: slots at 27 % / 73 %, stage = the screen', () => {
    const p = duoLayout({ w: 390, h: 844, bottomUi: 184, overlap: 52 });
    expect(p.slot.friend).toBeCloseTo(0.27 * 390, 8); expect(p.slot.me).toBeCloseTo(0.73 * 390, 8); expect(p.stageW).toBe(390); expect(p.figW).toBeCloseTo(0.46 * 390, 8);
  });
  it('speaker focus on a wide screen moves figures by the stage, not by the screen, and the pair stays on screen', () => {
    for (const [w, h] of WIDE) {
      const g = geo(w, h);
      for (const cam of ['scale', 'hybrid'] as const) for (const f of ['friend', 'me'] as const) { // (dolly lets the listener leave the frame partly, by design)
        const pz = duoPoses(g, f, cam);
        for (const who of ['friend', 'me'] as const) { const b = screenBox(g, who, pz); expect(b.cx - b.half).toBeGreaterThanOrEqual(-1); expect(b.cx + b.half).toBeLessThanOrEqual(w + 1); }
      }
      expect(bubbleCx(g, 'me') - g.w / 2).toBeLessThanOrEqual(0.1 * g.stageW + 1e-6);
    }
  });
});
