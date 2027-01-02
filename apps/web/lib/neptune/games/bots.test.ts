import { describe, expect, it } from 'vitest';
import { BubbleJump } from './action';
import { botCtl } from './bots';
import { PearlMatch } from './puzzle';
import { TurtleRace } from './race';
import { ShellBeat } from './rhythm';
import { Runner, memoryBest } from './runner';
import type { MiniGame } from './types';

const play = (g: MiniGame, seed: number, maxSec: number, hz = 60): Runner => { const r = new Runner(g, memoryBest(), seed); const a = botCtl(g); a.hit.a = true; r.update(1 / hz, a); for (let i = 0; i < maxSec * hz && r.phase === 'play'; i++) r.update(1 / hz, botCtl(g)); return r; };
describe('the games can be played', () => {
  it('bubble jump: an autopilot climbs high for a good while but the round can still end', () => { const r = play(new BubbleJump(), 2, 120); expect(r.game.score()).toBeGreaterThan(200); });
  it('pearl match: an autopilot scores steadily over a round', () => { const r = play(new PearlMatch(), 3, 100); expect(r.phase).toBe('over'); expect(r.game.score()).toBeGreaterThan(800); });
  it('turtle race: an autopilot finishes in about a minute and usually places in the top two', () => {
    const places: number[] = []; for (const s of [1, 2, 3, 4, 5]) { const g = new TurtleRace(); const r = play(g, s, 120); expect(r.phase).toBe('over'); expect(g.finished).toBe(true); expect(g.finishTime).toBeGreaterThan(45); expect(g.finishTime).toBeLessThan(90); places.push(g.place); }
    expect(places.filter((p) => p <= 2).length).toBeGreaterThanOrEqual(4);
  });
  it('shell beat: an autopilot gets nearly everything', () => { const g = new ShellBeat(); const r = play(g, 4, 120, 120); expect(r.phase).toBe('over'); expect(g.miss).toBeLessThan(6); expect(g.perfect + g.good).toBeGreaterThan(70); });
});
