import { describe, expect, it } from 'vitest';
import { clipMs, colsFor, COST_BUDGET_YEN, estimateCostYen, keyAt, MAX_KEYS, SCRIPT_LIMITS, sheetPx, validateStickerScript, zoomAt, type StickerScript } from './script';
import { ANGRY_A, DEFAULT_TALK, LAUGH_B, SCRIPT_EXAMPLES } from './script.examples';

const clone = (s: StickerScript = ANGRY_A) => JSON.parse(JSON.stringify(s)) as any;
const codes = (x: unknown) => validateStickerScript(x).problems.map((p) => p.code);

describe('validateStickerScript', () => {
  it('accepts the three examples', () => {
    for (const s of SCRIPT_EXAMPLES) expect(validateStickerScript(s)).toEqual({ ok: true, problems: [] });
  });
  it('survives a JSON round trip', () => expect(validateStickerScript(JSON.parse(JSON.stringify(LAUGH_B))).ok).toBe(true));
  it('rejects non-objects and other versions', () => {
    expect(codes(null)).toEqual(['type']);
    const s = clone(); s.v = 2;
    expect(codes(s)).toContain('version');
  });
  it('is frame-count agnostic; the key cap comes from the ONE cost budget (7.14 yen, 27 keys)', () => {
    expect(COST_BUDGET_YEN).toBeCloseTo(7.1407, 3);
    expect(MAX_KEYS).toBe(27);
    expect(estimateCostYen(27)).toBeCloseTo(7.08, 2);
    expect(estimateCostYen(28)).toBeGreaterThan(COST_BUDGET_YEN);
    for (const n of [2, 4, 8, 12, 24, 27]) {
      const s = clone(); s.sheet.keys = n; s.sheet.cols = colsFor(n); s.steps = s.steps.map((x: any) => ({ ...x, key: x.key % n })); s.reducedKey = n - 1;
      expect(validateStickerScript(s)).toEqual({ ok: true, problems: [] });
    }
    const over = clone(); over.sheet.keys = 28; over.sheet.cols = 6;
    expect(codes(over)).toContain('cost');
    const one = clone(); one.sheet.keys = 1; one.sheet.cols = 1; one.steps = [{ key: 0 }]; one.reducedKey = 0;
    expect(codes(one)).toContain('sheet');
    expect(sheetPx({ keys: 27, cols: 6, cellW: 256, cellH: 384 })).toEqual({ w: 1536, h: 1920 });
  });
  it('checks the picture timeline', () => {
    const s = clone(); s.steps[0].key = 6;
    expect(codes(s)).toContain('steps');
    const t = clone(); t.steps[1].xf.sy = 3;
    expect(codes(t)).toContain('range');
    const u = clone(); u.steps[0].ms = 3000;
    expect(codes(u)).toContain('range');
    const v = clone(); v.steps[5].ms = 2000;
    expect(codes(v)).toContain('duration'); // timeline longer than the script
    const w = clone(); w.fps = 60;
    expect(codes(w)).toContain('fps');
  });
  it('rejects scripts longer than 2.5 s and cues past the end', () => {
    const s = clone(); s.durationMs = 3000;
    expect(codes(s)).toContain('duration');
    const t = clone(); t.camera[0].dur = 5000;
    expect(codes(t)).toContain('time');
  });
  it('needs a text cue that shows the message', () => {
    const s = clone(); s.text = [s.text[1]];
    expect(codes(s)).toContain('count');
  });
  it('limits cue counts and literal length', () => {
    const s = clone(); s.text = Array.from({ length: SCRIPT_LIMITS.maxTextCues + 1 }, () => ({ ...ANGRY_A.text[0] }));
    expect(codes(s)).toContain('count');
    const t = clone(); t.text[1].literal = 'あいうえおかきくけ';
    expect(codes(t)).toContain('literal');
  });
  it('keeps camera values in range and shake/tint safe', () => {
    const s = clone(); s.camera[0].scale = 4;
    expect(codes(s)).toContain('range');
    const k = clone(); k.camera.push({ kind: 'shake', t: 1400, dur: 900, amp: 0.02, hz: 12 });
    expect(codes(k)).toContain('shake-total');
    const f = clone(); f.camera[1].dur = 100;
    expect(codes(f)).toContain('tint');
    const a = clone(); a.camera[1].alpha = 0.9;
    expect(codes(a)).toContain('tint');
    const h = clone(); h.camera[2].dur = 800;
    expect(codes(h)).toContain('range');
  });
  it('checks the reduced (static) key picture', () => {
    const t = clone(); t.reducedKey = 6;
    expect(codes(t)).toContain('reduced-key');
  });
  it('is strict about unknown keys and kinds', () => {
    const s = clone(); s.extra = 1; s.text[0].glow = true;
    expect(validateStickerScript(s).problems.filter((p) => p.code === 'unknown-key').map((p) => p.path)).toEqual(['$.extra', '$.text[0].glow']);
    const k = clone(); k.camera[0].kind = 'spin';
    expect(codes(k)).toContain('enum');
  });
  it('validates optional sound cues', () => {
    const s = clone(); s.sound = [{ t: 900, sound: 'don', gain: 0.6 }];
    expect(validateStickerScript(s).ok).toBe(true);
    s.sound = [{ t: 9000, sound: 'Don!', gain: 2 }];
    expect(codes(s)).toEqual(expect.arrayContaining(['time', 'sound', 'range']));
  });
  it('the default sticker is the shipped 24-key 6x4 loop with no camera', () => {
    expect(DEFAULT_TALK.camera).toEqual([]);
    expect(clipMs(DEFAULT_TALK)).toBeCloseTo(2000, 6);
  });
});

describe('keyAt / zoomAt', () => {
  it('walks the steps, holds the last key, loops when asked', () => {
    expect(keyAt(ANGRY_A, 0)).toBe(0);
    expect(keyAt(ANGRY_A, 320)).toBe(1);
    expect(keyAt(ANGRY_A, 9000)).toBe(5);
    expect(keyAt(DEFAULT_TALK, 1010)).toBe(12);
    expect(keyAt(DEFAULT_TALK, 2000 + 1)).toBe(0);
  });
  it('zoom is 1 with no cue and moves toward the target', () => {
    expect(zoomAt({ camera: [] }, 500)).toBe(1);
    expect(zoomAt(ANGRY_A, 0)).toBe(1);
    expect(zoomAt(ANGRY_A, 450)).toBeCloseTo(1.35, 5);
    expect(zoomAt(ANGRY_A, 900)).toBeCloseTo(1.7, 5);
  });
});
