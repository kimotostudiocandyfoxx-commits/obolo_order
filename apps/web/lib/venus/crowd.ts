import { ALL_HALLS, type Hall } from './config';
import type { RadioOrb } from './types';

/**
 * The friends and oshi riding around the halls on their own cloud boards (plaza crowd). Only members with a programme flying (< 88 h) appear (owner 2026-12-30: one uniform rule), so the crowd is built from
 * the feed's authors. Each rider circles ONE hall just outside its rim (never inside a bowl: they would otherwise dismount like the user), at their own pace and direction. Pure and deterministic; the scene draws it
 * (components/venus/crowdField.ts, one draw) and the quality tier caps the count.
 */
export type Walker = { id: string; name: string; colour: string; source: RadioOrb['source']; hall: string; a0: number; speed: number; r: number; /** the programme they carry: tap them = it opens */ orb: RadioOrb };
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export function createCrowd(orbs: readonly RadioOrb[], max: number): Walker[] {
  const seen = new Set<string>(); const out: Walker[] = [];
  for (const o of orbs) {
    if (out.length >= max) break; if (seen.has(o.author.userId)) continue; seen.add(o.author.userId);
    const h = hash(o.author.userId); const hall: Hall = ALL_HALLS[out.length % ALL_HALLS.length];
    out.push({ orb: o, id: o.author.userId, name: o.author.displayName, colour: o.author.colour, source: o.source, hall: hall.id, a0: ((h % 628) / 100), speed: (0.16 + ((h >> 4) % 20) / 100) * ((h >> 9) % 2 ? 1 : -1), r: hall.R + 3.2 + ((h >> 11) % 15) / 10 });
  }
  return out;
}
/** the programme was kept: the rider carries their next fresh one, or leaves */
export const crowdTaken = (c: readonly Walker[], id: string, more: readonly RadioOrb[], gone: (id: string) => boolean): Walker[] => c.flatMap((w) => { if (w.orb.workId !== id) return [w]; const next = more.find((o) => o.author.userId === w.id && !gone(o.workId)); return next ? [{ ...w, orb: next }] : []; });
export function walkerPos(w: Walker, t: number): { x: number; z: number; heading: number } {
  const h = ALL_HALLS.find((x) => x.id === w.hall)!; const a = w.a0 + w.speed * t;
  const x = h.cx + Math.sin(a) * w.r, z = h.cz + Math.cos(a) * w.r;
  const dir = Math.sign(w.speed) || 1; return { x, z, heading: Math.atan2(Math.cos(a) * dir, -Math.sin(a) * dir) };
}
