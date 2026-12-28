import { describe, expect, it } from 'vitest';
import { SLOT_NAMES } from '@/lib/moonchat/stickers';
import { DEFAULT_IDS, SAMPLE_IDS } from '@/lib/moonchat/labPack';
import { EMOTION_LOOKS, PACK_LOOKS, lookOf, lookOfText, lookTable, marksAt, mouthAt, reactionAt } from './sticker3d';
import { REST3 } from '@/lib/chat3d/motion3d';

describe('sticker3d', () => {
  it('every old sticker id and every emotion slot has a look', () => {
    for (const id of [...DEFAULT_IDS, ...SAMPLE_IDS, 'bounce-burst', 'spin-pop']) expect(PACK_LOOKS[id], id).toBeTruthy();
    for (const e of SLOT_NAMES) expect(EMOTION_LOOKS[e], e).toBeTruthy();
    expect(lookTable().length).toBe(Object.keys(PACK_LOOKS).length + 8);
  });
  it('unknown ids fall back to the hint, then neutral', () => {
    expect(lookOf('nope').id).toBe('neutral'); expect(lookOf('nope', 'sad').id).toBe('sad'); expect(lookOf(undefined).id).toBe('neutral'); expect(lookOf('happy').id).toBe('happy'); expect(lookOf('banzai').move).toBe('bigHop');
  });
  it('rests outside the reaction and settles at its end', () => {
    for (const l of [...Object.values(PACK_LOOKS), ...Object.values(EMOTION_LOOKS)]) {
      expect(reactionAt(l, -0.1)).toEqual(REST3); expect(reactionAt(l, l.dur + 0.1)).toEqual(REST3);
      const e = reactionAt(l, l.dur - 0.001); expect(Math.abs(e.y) + Math.abs(e.pitch) + Math.abs(e.rot)).toBeLessThan(0.02);
    }
  });
  it('moves while it plays, and less when reduced', () => {
    const l = PACK_LOOKS.banzai; let a = 0, b = 0; for (let t = 0; t < l.dur; t += 0.05) { a = Math.max(a, Math.abs(reactionAt(l, t).y)); b = Math.max(b, Math.abs(reactionAt(l, t, true).y)); }
    expect(a).toBeGreaterThan(0.05); expect(b).toBeLessThan(a * 0.4);
    expect(Math.abs(reactionAt(PACK_LOOKS['spin-pop'], 0.9, true).yaw)).toBe(0);
  });
  it('holds mouth states in their window only', () => {
    expect(mouthAt(EMOTION_LOOKS.surprised, 0.3).state).toBe('wide'); expect(mouthAt(EMOTION_LOOKS.surprised, 1.2).state).toBeNull(); expect(mouthAt(EMOTION_LOOKS.sad, 0.3).amp).toBeLessThan(1);
  });
  it('marks pop in staggered and leave before the end', () => {
    const m = PACK_LOOKS.banzai.marks; expect(marksAt(m, 2, 0.05)).toHaveLength(0); expect(marksAt(m, 2, 0.15).map((x) => x.kind)).toEqual(['sparkle']); expect(marksAt(m, 2, 1).map((x) => x.kind)).toEqual(['sparkle', 'heart']); expect(marksAt(m, 2, 2.1)).toHaveLength(0);
  });
  it('a line without a sticker takes its feeling and marks from the 2D mood rules', () => {
    const r = lookOfText('ありがとう！ すごく うれしい！'); expect(['happy', 'laugh', 'neutral', 'shy']).toContain(r.look.expr); expect(lookOfText('ありがとう').look.id).toBe(lookOfText('ありがとう').look.expr); expect(r.marks.length).toBeLessThanOrEqual(2);
    expect(lookOfText('なんでもない', 'angry').look.id).toBe('angry');
  });
});
