import { colsFor, uniformSteps, type StickerScript } from './script';

/** three worked examples (the same JSON appears in design/spec/moon-core/STICKER-SHOP.md section 2) */

/** angry-A: LIGHT tier, 6 key pictures; most of the motion is code (xf squash/stretch, shake, zoom) */
export const ANGRY_A: StickerScript = {
  v: 1, id: 'angry-a', title: { ja: 'ぷんぷん詰め寄り', en: 'Stomp-up fury' }, emotion: 'angry', pack: 'daily', tier: 'light',
  sheet: { keys: 6, cols: colsFor(6), cellW: 256, cellH: 384 }, fps: 12, loop: false, durationMs: 2400, reducedKey: 5,
  steps: [
    { key: 0, ms: 300 },
    { key: 1, ms: 250, blend: 'tween', ease: 'easeIn', xf: { dy: 0.04, sy: 0.92, sx: 1.06 } },
    { key: 2, ms: 250, blend: 'tween', ease: 'backOut', xf: { dy: -0.06, sy: 1.1, sx: 0.95 } },
    { key: 3, ms: 400, blend: 'cross' },
    { key: 4, ms: 500, blend: 'cut' },
    { key: 5, ms: 700, blend: 'cross' },
  ],
  text: [
    { t: 300, dur: 2100, from: 'message', mode: 'slam', split: 'none', scale: 1.4, weight: 900, pos: { x: 0.5, y: 0.78 }, align: 'center' },
    { t: 700, dur: 900, from: 'literal', literal: 'ゴゴゴ', mode: 'shakeIn', split: 'char', staggerMs: 60, scale: 1.8, weight: 900, pos: { x: 0.18, y: 0.22 }, tilt: -8 },
  ],
  camera: [
    { kind: 'zoom', t: 0, dur: 900, ease: 'easeIn', scale: 1.7, focus: { x: 0.5, y: 0.3 } },
    { kind: 'tint', t: 300, dur: 1200, color: 'red', alpha: 0.22, ease: 'easeInOut' },
    { kind: 'hold', t: 1000, dur: 160 },
    { kind: 'shake', t: 1000, dur: 400, amp: 0.02, hz: 12 },
    { kind: 'zoom', t: 1600, dur: 700, ease: 'easeOut', scale: 1, focus: { x: 0.5, y: 0.5 } },
  ],
};

/** laugh-B: STANDARD tier, 12 key pictures at 10 fps with two held beats (per-step ms) */
export const LAUGH_B: StickerScript = {
  v: 1, id: 'laugh-b', title: { ja: 'おなかを抱えて爆笑', en: 'Belly laugh' }, emotion: 'laugh', pack: 'daily', tier: 'standard',
  sheet: { keys: 12, cols: colsFor(12), cellW: 256, cellH: 384 }, fps: 10, loop: false, durationMs: 2500, reducedKey: 4,
  steps: [...uniformSteps(12).map((s) => (s.key === 5 || s.key === 6 ? { ...s, ms: 200 } : s)), { key: 11, ms: 700, blend: 'cross' as const }],
  text: [
    { t: 150, dur: 2300, from: 'message', mode: 'pop', split: 'char', staggerMs: 40, scale: 1.2, weight: 700, pos: { x: 0.5, y: 0.8 }, align: 'center' },
    { t: 400, dur: 1200, from: 'literal', literal: 'ぎゃはは', mode: 'rise', split: 'word', scale: 1.6, weight: 900, pos: { x: 0.8, y: 0.25 }, tilt: 6 },
  ],
  camera: [
    { kind: 'zoom', t: 0, dur: 500, ease: 'backOut', scale: 1.25, focus: { x: 0.5, y: 0.4 } },
    { kind: 'shake', t: 500, dur: 600, amp: 0.012, hz: 9 },
    { kind: 'tint', t: 400, dur: 900, color: 'gold', alpha: 0.18 },
    { kind: 'zoom', t: 1500, dur: 800, ease: 'easeInOut', scale: 1, focus: { x: 0.5, y: 0.5 } },
  ],
};

/** a DEFAULT (free) sticker, unchanged format of the shipped pack: 24 key pictures, 6x4, 12 fps, loops, no camera */
export const DEFAULT_TALK: StickerScript = {
  v: 1, id: 'default-talk', title: { ja: 'ふつうに話す' }, emotion: 'neutral', pack: 'default', tier: 'standard',
  sheet: { keys: 24, cols: 6, cellW: 256, cellH: 384 }, fps: 12, loop: true, durationMs: 2000, reducedKey: 0,
  steps: uniformSteps(24),
  text: [{ t: 0, dur: 2000, from: 'message', mode: 'fade', split: 'none', scale: 1, weight: 500, pos: { x: 0.5, y: 0.85 }, align: 'center' }],
  camera: [],
};

export const SCRIPT_EXAMPLES = [ANGRY_A, LAUGH_B, DEFAULT_TALK];
