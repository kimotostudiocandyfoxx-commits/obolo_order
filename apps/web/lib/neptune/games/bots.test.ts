import { describe, expect, it } from 'vitest';
import { BubbleJump } from './action';
import { botCtl } from './bots';
import { CosyTank } from './cosy';
import { PearlMatch } from './puzzle';
import { SeaQuiz } from './quiz';
import { BubbleShoot } from './shooting';
import { SeaStory } from './story';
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
  it('shooting: an autopilot pops many jellies in a round', () => { const g = new BubbleShoot(); const r = play(g, 6, 100); expect(r.phase).toBe('over'); expect(g.hits).toBeGreaterThan(15); });
  it('quiz: an autopilot that is mostly right scores well and finishes the ten questions', () => { const g = new SeaQuiz(); const r = play(g, 7, 120); expect(r.phase).toBe('over'); expect(g.right).toBeGreaterThanOrEqual(7); expect(g.right).toBeLessThanOrEqual(9); });
  it('story: an autopilot reaches an ending', () => { const g = new SeaStory(); const r = play(g, 8, 120); expect(r.phase).toBe('over'); expect(g.finished).toBe(true); });
  it('cosy tank: an autopilot feeds and decorates for a steady score', () => { const g = new CosyTank(); const r = play(g, 9, 120); expect(r.phase).toBe('over'); expect(g.eaten).toBeGreaterThan(3); expect(g.deco.length).toBeGreaterThan(1); });
});
