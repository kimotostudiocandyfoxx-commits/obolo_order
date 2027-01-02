// The voices of the last 88 h that DRIFT round each favourite record's cottage (owner 2027-01-02: fresh works float outside as the planet's own things, seen from outside, a few at a time, never in front of the door): about 3 pearl orbs with their maker's
// animal face, bobbing beside and above the roof. The same genre feed fills the race: its first row drifts here, the next ones roll in on the lanes. A tap opens one (SaturnPlay). Plates are asked only when the camera comes near.
import * as THREE from 'three';
import { BRIDGES, OSHI_PLATES, type GenreId, type Plate } from '@/lib/saturnplay/config';
import { FAKE_NOW } from '@/lib/saturnplay/fakeFeed';
import { MEMBER_COLORS } from '@/lib/planet/memberColor';
import { isFresh } from '@/lib/planet/plaza/rules';
import type { Orb, OrbRow, SaturnSource } from '@/lib/saturnplay/types';
import { createOrbField, type OrbItem } from './orbField';

export const DRIFT_N = 3;
/** where voice k hovers: angle from the door (rad, 0 = the door side), distance from the cottage's axis, height above the plinth; none stands within ~55 degrees of the door */
export const DRIFT_SPOTS = [{ a: -1.55, d: 3.9, y: 1.9 }, { a: 1.6, d: 3.0, y: 3.7 }, { a: -2.3, d: 2.7, y: 4.6 }] as const;
export const driftAt = (p: Plate, k: number, t: number) => { const s = DRIFT_SPOTS[k % DRIFT_SPOTS.length], a = s.a + Math.sin(t * 0.22 + k * 2.1 + p.cx) * 0.22; return { x: p.cx + Math.sin(a) * s.d, y: BRIDGES[p.id].plinthTop + s.y + Math.sin(t * 0.9 + k * 1.9) * 0.16, z: p.cz + Math.cos(a) * s.d }; };

type Feed = { cursor: string | null; done: boolean; busy: boolean; asked: boolean };
export type DriftVoices = {
  group: THREE.Group;
  /** draws the voices of the places near the focus; `racing` = the record being raced on (its voices are on the lanes then); `hide` = the open voice */
  update(time: number, focus: { x: number; z: number }, racing: string | null, hide: string | null): void;
  pick(cam: THREE.Camera, sx: number, sy: number, w: number, h: number): { orb: Orb; plate: Plate } | null;
  /** it was opened (kept or thrown away afterwards): it no longer drifts */ take(id: string): void;
  /** the next rows of a genre for the race; [] = nothing more */ nextRows(g: GenreId, rows: number): Promise<OrbRow[]>;
  done(g: GenreId): boolean; /** the drifting voices as dots for the map */ places(): { x: number; z: number; colour: string }[]; iconOf(o: Orb): HTMLCanvasElement; count(): number; first(g: GenreId): Orb | null; dispose(): void;
};
export function createDriftVoices(source: SaturnSource): DriftVoices {
  const field = createOrbField({ stands: false }); field.group.name = 'drift-voices'; const feeds = new Map<GenreId, Feed>(), here = new Map<GenreId, Orb[]>(); let shown: { orb: Orb; plate: Plate }[] = [];
  const feed = (g: GenreId) => { let f = feeds.get(g); if (!f) feeds.set(g, (f = { cursor: null, done: false, busy: false, asked: false })); return f; };
  const now = () => (source.mode === 'fake' ? FAKE_NOW : Date.now());
  const ask = async (g: GenreId, rows: number): Promise<OrbRow[]> => { const f = feed(g); if (f.done || f.busy) return []; f.busy = true; try { const p = await source.exploreRows({ genre: g, course: 'place-' + g, cursor: f.cursor, rows }); f.cursor = p.cursor; if (!p.cursor) f.done = true; return p.rows; } catch { f.done = true; return []; /* a genre the server does not serve alone: the race uses the home feed filtered by genre */ } finally { f.busy = false; } };
  return {
    group: field.group,
    update(time, focus, racing, hide) {
      const near = OSHI_PLATES.map((p) => ({ p, d: Math.hypot(p.cx - focus.x, p.cz - focus.z) })).filter((q) => q.d < 42).sort((a, b) => a.d - b.d).slice(0, 4); const items: OrbItem[] = []; shown = [];
      for (const { p } of near) { const g = p.genre!, f = feed(g); if (!f.asked) { f.asked = true; void ask(g, 1).then((r) => { here.set(g, r.flatMap((x) => x.orbs).filter((o) => isFresh(o.postedAt, now())).slice(0, DRIFT_N)); }); } if (racing === p.id) continue;
        (here.get(g) ?? []).forEach((orb, k) => { if (orb.workId === hide) return; const q = driftAt(p, k, time); shown.push({ orb, plate: p }); items.push({ orb, lane: 0, state: 'idle', w: { ...q, scale: 1.35, alpha: 1 } }); }); }
      field.updateItems(items);
    },
    pick(cam, sx, sy, w, h) { const hit = field.pick(cam, sx, sy, w, h, 34); return hit ? shown.find((s) => s.orb.workId === hit.workId) ?? null : null; },
    take(id) { for (const [g, l] of here) here.set(g, l.filter((o) => o.workId !== id)); },
    places: () => shown.map(({ orb, plate }, k) => ({ x: plate.cx + [3, -3, 0][k % 3] * 1.6, z: plate.cz - 4, colour: orb.author.avatarSpec ? MEMBER_COLORS[orb.author.avatarSpec.colour].hex : '#d7c8ee' })), nextRows: ask, done: (g) => feed(g).done, iconOf: (o) => field.iconOf(o), count: () => shown.length, first: (g) => here.get(g)?.[0] ?? null, dispose: () => field.dispose(),
  };
}
