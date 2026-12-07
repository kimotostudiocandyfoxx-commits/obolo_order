import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGEAGE_BEATS, CHILL_BEATS, EMO_BEATS, HIPHOP_BEATS, JUPITER_FLY_BEATS, JUPITER_PARTY_BEATS, RACE_BEATS } from './beatPool';
import { CYPHER_MODES, withBeat, barSeconds } from './cypher/modes';

const POOLS = { AGEAGE_BEATS, CHILL_BEATS, EMO_BEATS, HIPHOP_BEATS, JUPITER_FLY_BEATS, JUPITER_PARTY_BEATS, RACE_BEATS };

describe('client 2026-12-07: the placeholder beat pools', () => {
  it('every pool has at least 3 beats, each file exists, with a sane tempo, downbeat and bar-aligned loop', () => {
    for (const [name, pool] of Object.entries(POOLS)) {
      expect(pool.length, name).toBeGreaterThanOrEqual(3);
      for (const b of pool) {
        expect(existsSync(join(__dirname, '../../public', b.src!)), b.src!).toBe(true);
        expect(b.bpm).toBeGreaterThan(100);
        expect(b.bpm).toBeLessThan(190);
        const bar = barSeconds(b);
        expect(b.downbeat!).toBeGreaterThan(0);
        expect(b.loop!.to - b.loop!.from).toBeGreaterThan(bar * 8);
        const bars = (b.loop!.to - b.loop!.from) / bar;
        expect(Math.abs(bars - Math.round(bars))).toBeLessThan(0.02);
      }
    }
  });

  it('every cypher mode rotates through a pool; the rapper pool keeps the client’s beat', () => {
    for (const m of CYPHER_MODES) expect(m.beats?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(CYPHER_MODES.find((m) => m.id === 'hiphop')!.beats!.some((b) => b.src === '/planets/saturn/beats/rapper.mp3')).toBe(true);
  });

  it('withBeat never plays the same beat twice in a row and keeps the mode otherwise', () => {
    const m = CYPHER_MODES[0];
    let prev = '';
    for (let i = 0; i < 40; i++) {
      const r = withBeat(m, 'test-scope', undefined, () => 0);
      expect(r.beat.src).not.toBe(prev);
      expect(r.id).toBe(m.id);
      expect(r.voice).toBe(m.voice);
      prev = r.beat.src!;
    }
    const noPool = { ...m, beats: undefined };
    expect(withBeat(noPool, 'x')).toBe(noPool);
  });
});
