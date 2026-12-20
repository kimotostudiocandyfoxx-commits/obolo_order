/**
 * Pulling friends into the hero (pure; pull.test.ts). A friend within the magnet radius starts to fly in (pull 0 -> 1 over pullSec, an ease-in
 * curve); touching the hero collects it at once. Trees are never involved: only friends (works). The caller owns the plaza's state; this only
 * moves the friends it is handed and names the ones that arrived.
 */
export type PullFriend = { id: number; x: number; y: number; z: number; taken: boolean; pop: number; owner?: boolean; /** 0..1 fly-in progress, set by the mode */ pull?: number; pullX?: number; pullZ?: number; pullY?: number };
export type PullHero = { x: number; y: number; z: number };

/** ease-in then settle: the friend accelerates into the hero */
export const pullEase = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (2.2 - 1.2 * k); };

/**
 * One frame. `room` = how many more works may be collected (the cap); starts at most `room` pulls so the run never overshoots maxWorks.
 * Returns { started: friends that began flying in, arrived: friends that reached the hero (collect them) }.
 */
export function pullStep(friends: PullFriend[], hero: PullHero, dt: number, o: { magnetR: number; touchR: number; pullSec: number; room: number }, out: { started: PullFriend[]; arrived: PullFriend[] }) {
  out.started.length = 0;
  out.arrived.length = 0;
  let room = o.room;
  for (const f of friends) if (f.pull != null && f.pull < 1 && !f.taken) room--; // already in flight
  for (const f of friends) {
    if (f.taken) continue;
    if (f.pull != null) {
      f.pull += dt / o.pullSec;
      if (f.pull >= 1) { f.pull = 1; (f.x = hero.x), (f.z = hero.z), (f.y = hero.y + 1.2); out.arrived.push(f); continue; }
      const k = pullEase(f.pull);
      f.x = (f.pullX ?? f.x) + (hero.x - (f.pullX ?? f.x)) * k;
      f.z = (f.pullZ ?? f.z) + (hero.z - (f.pullZ ?? f.z)) * k;
      f.y = (f.pullY ?? f.y) + (hero.y + 1.2 - (f.pullY ?? f.y)) * k;
      continue;
    }
    // the plaza's owner (a visited plaza) stands there and is never pulled
    if (f.owner || room <= 0) continue;
    const d = Math.hypot(f.x - hero.x, f.z - hero.z);
    if (d > o.magnetR) continue;
    room--;
    f.pull = d < o.touchR ? 0.999 : 0; // a touch collects on the next step
    f.pullX = f.x; f.pullZ = f.z; f.pullY = f.y;
    out.started.push(f);
  }
}
