import type { ShowItem } from '@/lib/showtime/types';
import type { ShowSourceSpec } from '@/lib/showtime/source';
import { artOf, titleOf } from '@/lib/showtime/jupiterProvider';
import { mockPriceOf } from '@/lib/work/sale';
import { othersPlazaName, type UserPlaza } from './plazas';

/**
 * The sofa by a VISITED plaza's centre tree (owner 12/20): sitting there plays the HOST's own works, like My Tree's sofa at home plays
 * what is new round you. Mock: up to 12 of the host's posts from their works count, all within 88 h (Showtime only plays posts <= 88 h),
 * for-sale ones in their wrapped form as everywhere; kept works go to the visitor's own Bluena as usual. Deterministic per user.
 * (Server later: the host's newest posts on this planet.)
 */
const HOUR = 3600e3;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** the core adapter (lib/core, flag on): the host's real flying works for the sofa; null = not a core plaza, use the mock below */
let hostOverride: ((p: UserPlaza) => ShowItem[] | null) | null = null;
export const installHostShow = (f: typeof hostOverride): void => void (hostOverride = f);
export function hostShowItems(p: UserPlaza, now = Date.now()): ShowItem[] {
  const real = hostOverride?.(p);
  if (real) return real;
  const n = Math.max(1, Math.min(12, p.worksCount));
  const h0 = hash(p.userId);
  return Array.from({ length: n }, (_, i) => {
    const w = (h0 >>> (i % 24)) % 97 + i * 7;
    return { id: `host-${p.userId}-${i}`, kind: 'art', source: 'dachi', authorId: `host-${p.userId}`, authorName: p.displayName, title: titleOf(w), image: artOf(w), createdAt: now - (0.5 + (i * 79) / n) * HOUR, price: mockPriceOf(w), gardenKey: p.userId };
  });
}
export const hostShowSource = (p: UserPlaza, now = Date.now()): ShowSourceSpec => ({ kind: 'tree', id: `host-${p.userId}`, word: othersPlazaName(p.displayName, p.planetId), items: hostShowItems(p, now) });
