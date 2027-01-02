import { BubbleJump } from './action';
import { PearlMatch, findMatches, count, type Grid } from './puzzle';
import { COURSE, TurtleRace } from './race';
import { ShellBeat } from './rhythm';
import { emptyCtl, type Ctl, type MiniGame } from './types';

/**
 * Small autopilots. They exist for two reasons: the tests use them to show every game can actually be played and won (a round is neither impossible nor trivially endless), and the lab's QA pictures / video play the games with them (`?auto=1` in the console).
 * A bot only uses what a player has: the keys / touch of `Ctl`, or (puzzle, rhythm) the same tap calls the touch and keys end up in.
 */
export function botCtl(game: MiniGame): Ctl {
  const c = emptyCtl();
  if (game instanceof BubbleJump) {
    // rising: aim for the bubble (within the height this hop can still reach) that needs the least sideways travel; falling: aim for the highest bubble just below
    const wrapDx = (b: { x: number }): number => { let d = b.x - game.x; if (d > 120) d -= 240; if (d < -120) d += 240; return d; };
    const feet = game.y - 6, apex = (game.vy * game.vy) / (2 * 300); const live = game.bubbles.filter((b) => !b.gone);
    const pool = game.vy > 0 ? live.filter((b) => b.y > feet && b.y < feet + apex + 3) : live.filter((b) => b.y <= feet + 2 && b.y > feet - 70); const good = pool.filter((b) => b.kind !== 'pink'); const use = good.length ? good : pool;
    const near = use.filter((b) => Math.abs(wrapDx(b)) < 60); const t = game.vy > 0 ? (near.length ? near : use).sort((a, b) => (near.length ? b.y - a.y : Math.abs(wrapDx(a)) - Math.abs(wrapDx(b))))[0] : use.sort((a, b) => b.y - a.y)[0];
    if (t) { const d = wrapDx(t); if (d > 3) c.right = true; else if (d < -3) c.left = true; }
  } else if (game instanceof PearlMatch) {
    if (game.mode === 'idle') { const g = game.grid; const R = g.length, C = g[0].length; let best: [[number, number], [number, number]] | null = null, bestN = 0; const sw = (a: [number, number], b: [number, number]): number => { const h: Grid = g.map((r) => r.slice()); const t = h[a[0]][a[1]]; h[a[0]][a[1]] = h[b[0]][b[1]]; h[b[0]][b[1]] = t; return count(findMatches(h)); };
      for (let r = 0; r < R; r++) for (let cc = 0; cc < C; cc++) { if (cc + 1 < C) { const n = sw([r, cc], [r, cc + 1]); if (n > bestN) { bestN = n; best = [[r, cc], [r, cc + 1]]; } } if (r + 1 < R) { const n = sw([r, cc], [r + 1, cc]); if (n > bestN) { bestN = n; best = [[r, cc], [r + 1, cc]]; } } }
      if (best) game.trySwap(best[0], best[1]); }
  } else if (game instanceof TurtleRace) {
    const ahead = (l: number): number => Math.min(999, ...game.rocks.filter((k) => !k.got && k.lane === l && k.x > game.x - 4 && k.x < game.x + 60).map((k) => k.x - game.x)); const safe = (l: number): boolean => ahead(l) > 30;
    if (!safe(game.lane)) { const order = [game.lane - 1, game.lane + 1].filter((l) => l >= 0 && l < COURSE.lanes && safe(l)); if (order.length) { if (order[0] < game.lane) c.hit.up = true; else c.hit.down = true; } }
    else { const want = game.gems.filter((k) => !k.got && k.x > game.x && k.x < game.x + 45).sort((a, b) => a.x - b.x)[0]; if (want && want.lane !== game.lane && safe(want.lane) && Math.abs(want.lane - game.lane) === 1) { if (want.lane < game.lane) c.hit.up = true; else c.hit.down = true; } }
    if (game.energy > 0 && game.dashT <= 0 && game.x > 200 && game.rocks.every((k) => k.got || k.lane !== game.lane || k.x - game.x > 70 || k.x < game.x)) c.hit.a = true;
  } else if (game instanceof ShellBeat) {
    const n = game.notes.find((q) => q.state === 0 && q.t - game.song < 0.01 + (game.song * 7 % 1) * 0.02 && q.t - game.song > -0.05); if (n) game.hitLane(n.lane);
  }
  return c;
}
