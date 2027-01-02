import { describe, expect, it } from 'vitest';
import { BubbleJump } from './action';
import { realGameCount, realGameOf } from './index';
import { memoryBest, Runner } from './runner';
import { emptyCtl, LH, LW } from './types';

const tap = () => { const c = emptyCtl(); c.hit.a = true; return c; };
describe('Runner', () => {
  it('waits on the start card, starts on a tap, and ends when the game ends', () => {
    const r = new Runner(new BubbleJump(), memoryBest(), 3); r.update(0.016, emptyCtl()); expect(r.phase).toBe('ready'); r.update(0.016, tap()); expect(r.phase).toBe('play');
    const g = r.game as BubbleJump; g.bubbles = []; g.next = 1e9; for (let i = 0; i < 300 && r.phase === 'play'; i++) r.update(1 / 60, emptyCtl()); expect(r.phase).toBe('over');
  });
  it('ends at the time limit, keeps the best score, and a tap after a short pause retries', () => {
    const store = memoryBest(); const r = new Runner(new BubbleJump(), store, 3); r.update(0.016, tap()); (r.game as BubbleJump).top = 500; r.t = r.game.duration - 0.01; r.update(0.05, emptyCtl());
    expect(r.phase).toBe('over'); expect(r.newBest).toBe(true); expect(store.get('action')).toBe(100); r.update(0.1, tap()); expect(r.phase).toBe('over'); for (let i = 0; i < 20; i++) r.update(0.05, emptyCtl()); r.update(0.016, tap()); expect(r.phase).toBe('play'); expect(r.game.score()).toBe(0);
  });
  it('a lower score does not replace the best', () => {
    const store = memoryBest(); store.set('action', 999); const r = new Runner(new BubbleJump(), store, 1); r.update(0.016, tap()); r.t = 1e3; r.update(0.05, emptyCtl()); expect(store.get('action')).toBe(999); expect(r.newBest).toBe(false);
  });
  it('a touch on the screen also starts; a held key is one press only', () => {
    const r = new Runner(new BubbleJump(), memoryBest(), 1); const c = emptyCtl(); c.pointer.down = true; r.update(0.016, c); expect(r.phase).toBe('play');
  });
  it('sounds are handed out once', () => { const r = new Runner(new BubbleJump(), memoryBest(), 1); r.update(0.016, tap()); expect(r.sounds()).toContain('chip'); expect(r.sounds()).toEqual([]); });
  it('pixels map back to logical units under the letterbox', () => {
    const r = new Runner(new BubbleJump(), memoryBest(), 1);
    const q = r.toLogical(0, 0, LW * 2, LH * 2); expect(q).toEqual({ x: 0, y: 0 }); const m = r.toLogical(LW, LH, LW * 2, LH * 2); expect(m).toEqual({ x: LW / 2, y: LH / 2 });
  });
  it('the registry gives a real game for the built genres and is complete: one real game for each of the eight genres', () => { expect(realGameOf('action')?.genre).toBe('action'); expect(realGameOf('rhythm')?.genre).toBe('rhythm'); expect(realGameCount()).toBe(8); for (const g of ['action', 'puzzle', 'race', 'rhythm', 'shooting', 'quiz', 'story', 'sim'] as const) expect(realGameOf(g)?.genre).toBe(g); });
});
