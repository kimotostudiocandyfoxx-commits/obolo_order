import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BRUSH_PALETTES } from '@/lib/brush/palette';
import { classify, liveAxis, moveTrack, startTrack, touchActionFor, GESTURE_RULES } from './gesture';
import { HAPTIC_PATTERN } from './haptics';
import { BRUSHUI_SE, mayStart, seGain, SE_GAP_MS, SE_LEVEL, SE_MAX_VOICES } from './sound';
import { CAP, capWidth, family, hash01, pick, SPRITES, spriteAspect } from './sprites';
import { contrast, mix, uiTokens, uiVars } from './tokens';

const pub = (p: string) => fileURLToPath(new URL(`../../public${p}`, import.meta.url));

/** a finger: down at (x0, y0), moved in `steps` to (x1, y1) over `ms` */
function finger(x0: number, y0: number, x1: number, y1: number, ms: number, steps = 6) {
  let k = startTrack(x0, y0, 0);
  for (let i = 1; i <= steps; i++) k = moveTrack(k, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, (ms * i) / steps);
  return k;
}

describe('brush UI kit — gestures (client 2026-12-14: スワイプに対応、タップの反応)', () => {
  it('a short still touch is a tap; a long still one a hold; in between nothing', () => {
    expect(classify(finger(100, 100, 103, 102, 120)).kind).toBe('tap');
    expect(classify(finger(100, 100, 101, 100, GESTURE_RULES.holdMs + 50)).kind).toBe('hold');
    expect(classify(finger(100, 100, 101, 100, (GESTURE_RULES.tapMs + GESTURE_RULES.holdMs) / 2)).kind).toBe('none');
  });
  it('a quick thumb flick of 30 px counts as a swipe (iPhone SE thumb), its direction read from the main axis', () => {
    const g = classify(finger(200, 400, 170, 404, 60));
    expect(g).toMatchObject({ kind: 'swipe', dir: 'left' });
    expect(classify(finger(200, 400, 260, 395, 300))).toMatchObject({ kind: 'swipe', dir: 'right' });
    expect(classify(finger(200, 400, 204, 330, 200))).toMatchObject({ kind: 'swipe', dir: 'up' });
    expect(classify(finger(200, 400, 198, 470, 200))).toMatchObject({ kind: 'swipe', dir: 'down' });
  });
  it('a flick still counts when the events come slowly (a busy phone: 6 moves over 120 ms)', () => {
    expect(classify(finger(200, 400, 165, 402, 120))).toMatchObject({ kind: 'swipe', dir: 'left' });
  });
  it('a long slow drag that ends in a quick flick is a swipe; one that ends still is not', () => {
    let k = finger(100, 300, 130, 300, 900, 9);
    k = moveTrack(k, 175, 300, 960);
    expect(classify(k)).toMatchObject({ kind: 'swipe', dir: 'right' });
  });
  it('a slow short drag and a diagonal scribble are not swipes', () => {
    expect(classify(finger(200, 400, 230, 400, 900)).kind).toBe('none');
    expect(classify(finger(200, 400, 250, 450, 120)).kind).toBe('none');
  });
  it('the live axis appears once past the slop and clearly along one axis', () => {
    expect(liveAxis(finger(0, 0, 5, 1, 30))).toBeNull();
    expect(liveAxis(finger(0, 0, 30, 4, 30))).toBe('x');
    expect(liveAxis(finger(0, 0, 3, -40, 30))).toBe('y');
    expect(liveAxis(finger(0, 0, 30, 28, 30))).toBeNull();
  });
  it('touch-action keeps the browser away from the gestures the area uses (no scroll steal, no 300 ms wait)', () => {
    expect(touchActionFor({ swipeX: true })).toBe('pan-y pinch-zoom');
    expect(touchActionFor({ swipeY: true })).toBe('pan-x pinch-zoom');
    expect(touchActionFor({ swipeX: true, swipeY: true })).toBe('none');
    expect(touchActionFor({})).toBe('manipulation');
  });
});

describe('brush UI kit — sounds follow the viewer (効果音 小/中/オフ, 声を消す, the mixer)', () => {
  it('オフ and 声を消す are silence; 小 is quieter than 中', () => {
    expect(seGain('tap', null, null, 0)).toBe(0);
    expect(seGain('confirm', '1', null, 0.6)).toBe(0);
    expect(seGain('confirm', null, null, 0.35)).toBeLessThan(seGain('confirm', null, null, 0.6));
  });
  it('a tap is a whisper next to a reward or a cut-in', () => {
    expect(SE_LEVEL.tap).toBeLessThan(SE_LEVEL.reward);
    expect(SE_LEVEL.tap).toBeLessThan(SE_LEVEL.cutin);
  });
  it('no double fire within the gap, at most four at once', () => {
    expect(mayStart('tap', 1000, { tap: 1000 - SE_GAP_MS + 1 }, 0)).toBe(false);
    expect(mayStart('tap', 1000, { tap: 1000 - SE_GAP_MS }, 0)).toBe(true);
    expect(mayStart('swipe', 1000, { tap: 999 }, 0)).toBe(true);
    expect(mayStart('reward', 1000, {}, SE_MAX_VOICES)).toBe(false);
  });
  it('every sound has a level and a buzz pattern exists for the roles', () => {
    for (const s of BRUSHUI_SE) expect(SE_LEVEL[s]).toBeGreaterThan(0);
    expect(Object.keys(HAPTIC_PATTERN).sort()).toEqual(['confirm', 'error', 'reward', 'swipe', 'tap']);
  });
});

describe('brush UI kit — ink shapes', () => {
  it('every shape named in the table is a file in public/brushui', () => {
    for (const n of Object.keys(SPRITES)) expect(existsSync(pub(`/brushui/${n}.webp`)), n).toBe(true);
  });
  it('families hold their strokes (never the turned copies), a key always picks the same one', () => {
    expect(family('slab')).toHaveLength(6);
    expect(family('slab').some((n) => n.endsWith('-v'))).toBe(false);
    expect(pick('slab', '中に入る')).toBe(pick('slab', '中に入る'));
    const h = hash01('あとで見る');
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(1);
  });
  it('a stroke laid along a box keeps its ends at their own shape: the cap is CAP of the stroke at that height', () => {
    const n = 'slab-0' as const;
    expect(capWidth(n, 50)).toBeCloseTo(CAP * 50 * spriteAspect(n), 1);
  });
});

describe('brush UI kit — colours per planet', () => {
  const planets = Object.keys(BRUSH_PALETTES) as (keyof typeof BRUSH_PALETTES)[];
  it('the words are readable on every planet: light words on ink, ink words on the light stroke (WCAG AA)', () => {
    for (const p of [...planets, 'earth' as const]) {
      const t = uiTokens(p);
      expect(contrast(t.text, t.ink), `${p} text/ink`).toBeGreaterThanOrEqual(7);
      expect(contrast(t.textOnLight, t.light), `${p} textOnLight/light`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.text, t.inkLift), `${p} text/inkLift`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('each planet has its own ink (no two planets the same)', () => {
    const inks = new Set(planets.map((p) => uiTokens(p).ink));
    expect(inks.size).toBe(planets.length);
  });
  it('the CSS variables carry the tokens and the scale', () => {
    const v = uiVars(uiTokens('mars'), 1.45);
    expect(v['--bu']).toBe('1.45');
    expect(v['--bu-light']).toBe(BRUSH_PALETTES.mars.light);
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
