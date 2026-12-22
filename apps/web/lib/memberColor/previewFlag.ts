import { MEMBER_COLOR_IDS, isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { DEFAULT_ROBE_STYLE, isRobeStyle, type RobeStyle } from './robeRecolour';

/**
 * The PREVIEW flag of the 2D robe recolour (off by default; no profile screen reads it): `?mc=<id>&robe=whitish|full` (the same `mc` flag as the sofa / rocket tint,
 * components/moon3d/memberTint.ts) recolours the user's OWN figure in the duo chat; `&mcfriends=1` also gives each friend a demo colour (different per friend, the two styles
 * alternating) to preview a mixed scene. Nothing here imports the recolour code (the DOM loader is imported lazily only when a spec is active).
 */
export type McSpec = { color: MemberColorId; style: RobeStyle };
type Parsed = { me: McSpec; friends: boolean } | null;
let cached: { search: string; v: Parsed } | null = null;
export function parsePreview(search: string): Parsed {
  const q = new URLSearchParams(search);
  const id = q.get('mc');
  if (!isMemberColorId(id)) return null;
  const r = q.get('robe');
  return { me: { color: id, style: isRobeStyle(r) ? r : DEFAULT_ROBE_STYLE }, friends: q.get('mcfriends') === '1' };
}
const now = (): Parsed => {
  if (typeof location === 'undefined') return null;
  if (!cached || cached.search !== location.search) cached = { search: location.search, v: parsePreview(location.search) };
  return cached.v;
};
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** the demo spec of a friend (deterministic; never the same colour as the user's own) */
export function demoSpecFor(friendId: string, own: McSpec): McSpec {
  const h = hash(`demo:${friendId}`);
  const pool = MEMBER_COLOR_IDS.filter((c) => c !== own.color);
  return { color: pool[h % pool.length], style: (h >> 8) % 2 ? 'full' : 'whitish' };
}
export const previewForMe = (): McSpec | null => now()?.me ?? null;
export const previewForFriend = (friendId: string): McSpec | null => { const p = now(); return p && p.friends ? demoSpecFor(friendId, p.me) : null; };
