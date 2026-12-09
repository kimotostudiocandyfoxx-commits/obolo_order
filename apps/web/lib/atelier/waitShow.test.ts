import { describe, expect, it } from 'vitest';
import { actAt, clockSize, kindAct, kindTouch, kindWord, previewStrength, seedOf, waitActs, waitPush, WAIT_ACT_MS } from './waitShow';

const strong = { gag: 'strong', show: 'strong' } as const;

describe('client 2026-12-09: the long-magic wait v2', () => {
  it("{bati}'s acts: the kind's own one, dumbbells only at ギャグ つよめ, only the casting pose when calm", () => {
    expect(waitActs('song', strong)).toEqual(['cast', 'conduct', 'dumbbell', 'dance']);
    expect(waitActs('video', strong)).toContain('crank');
    expect(waitActs('art', strong)).toContain('brush');
    expect(waitActs('art', { gag: 'normal', show: 'strong' })).not.toContain('dumbbell');
    expect(waitActs('art', { gag: 'calm', show: 'strong' })).toEqual(['cast']);
    expect(waitActs('art', { gag: 'strong', show: 'calm' })).toEqual(['cast']);
    expect(waitActs('art', strong, true)).toEqual(['cast']);
    expect(kindAct('radio')).toBe('conduct');
  });
  it('the acts: cast first, then never the same twice in a row, over many rounds and seeds', () => {
    for (const kind of ['art', 'song', 'video']) {
      const acts = waitActs(kind, strong);
      for (const id of ['w1', 'w2', 'abc', 'long-id-9']) {
        const seed = seedOf(id);
        expect(actAt(acts, 0, seed)).toBe('cast');
        const seen = new Set<string>();
        let prev = '';
        for (let i = 0; i < 40; i++) {
          const a = actAt(acts, i * WAIT_ACT_MS + 10, seed);
          expect(a).not.toBe(prev);
          prev = a;
          seen.add(a);
        }
        expect(seen.size).toBe(acts.length);
      }
    }
    expect(actAt(['cast'], 99999, 1)).toBe('cast');
  });
  it('the shape on the water: none before 40%, clear by two thirds, smooth between', () => {
    expect(previewStrength(0.2)).toBe(0);
    expect(previewStrength(0.4)).toBe(0);
    expect(previewStrength(0.53)).toBeGreaterThan(0.3);
    expect(previewStrength(0.53)).toBeLessThan(0.7);
    expect(previewStrength(0.7)).toBe(1);
    expect(previewStrength(1)).toBe(1);
  });
  it('the camera leans in more on a tall phone, little on a wide screen, not at all with reduced motion', () => {
    expect(waitPush(390, 844)).toBeGreaterThan(waitPush(820, 1180));
    expect(waitPush(1180, 820)).toBeLessThan(1.1);
    expect(waitPush(390, 844, true)).toBe(1);
  });
  it('the clock: about as wide as the bowl again, within the sky, never tiny', () => {
    expect(clockSize(200, 400, 390)).toBe(220);
    expect(clockSize(400, 400, 390)).toBe(330);
    expect(clockSize(400, 600, 1180)).toBe(380);
    expect(clockSize(200, 120, 390)).toBe(130);
  });
  it('the kind words and touches', () => {
    expect(kindWord('song')).toBe('曲');
    expect(kindWord('unknown')).toBe('作品');
    expect(kindTouch('video')).toBe('film');
    expect(kindTouch('art')).toBe('ink');
    expect(kindTouch('song')).toBe('notes');
  });
});
