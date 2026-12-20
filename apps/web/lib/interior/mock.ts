import { titleForImage } from '@/lib/trip3d/artTitles';
import { HOUR, type InteriorWork, type RoomState } from './model';
import { currentPlanet } from '@/lib/planet/current';
import { castCover, coversAreJackets } from '@/lib/planet/covers';

/**
 * Lab mock data for the interior (production: the server). Pictures: each cast member's art, record jacket and book cover (36).
 * 'me': 4 private works (Moon), 5 young ones (outside, < 88 h), 69 inside on 4 folder floors of 2 / 7 / 20 / 40 (お気に入り has 2 pins)
 * plus 3 that crossed 88 h in the last 12 h: they arrive on the auto floor 'ついたばかり' (the 5th) and fly in on the first visit.
 * friend1: 2 floors (5 + 9); friend2: one floor of 4; 'empty': nothing inside yet (?works=0).
 */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const KINDS = ['art', 'jacket-2', 'book-1'];
export const castArt = (n: number) => {
  const k = ((n % 36) + 36) % 36;
  // a song planet (Mercury): every picture is a record jacket (lib/planet/covers.ts)
  if (coversAreJackets()) return castCover(CASTS[k % CASTS.length], Math.floor(k / CASTS.length));
  return `/planets/cast/${CASTS[k % CASTS.length]}/${KINDS[Math.floor(k / CASTS.length)]}.webp`;
};

/** mark works as for sale (flat 8 yen) at these positions of a list */
const forSale = <T extends InteriorWork>(list: T[], at: number[]): T[] => list.map((w, i) => (at.includes(i) ? { ...w, price: 8 } : w));

function work(seed: number, i: number, hoursAgo: number | null, now: number, pinned = false): InteriorWork {
  const pub = hoursAgo == null ? null : now - hoursAgo * HOUR;
  return {
    id: `${seed === 0 ? 'm' : `f${seed}`}-${i}`,
    title: titleForImage(castArt(seed * 5 + i * 13)),
    image: castArt(seed * 5 + i * 13),
    createdAt: (pub ?? now) - (6 + (i % 5) * 9) * HOUR,
    planetId: pub == null ? null : currentPlanet().id,
    publishedAt: pub,
    pinned,
  };
}
/** n inside works from index i0, older and older */
const insideRun = (seed: number, i0: number, n: number, now: number, h0: number, pins = 0) => Array.from({ length: n }, (_, k) => work(seed, i0 + k, h0 + k * 37, now, k < pins));

/** a plaza user's room (lib/planet/plazas.ts): `plaza:<userId>:<worksCount>`, generated so it holds exactly worksCount works inside */
export type PlazaOwner = `plaza:${string}`;
export type MockOwner = 'me' | 'friend1' | 'friend2' | 'empty' | PlazaOwner;
export const plazaOwnerKey = (userId: string, worksCount: number): PlazaOwner => `plaza:${encodeURIComponent(userId)}:${Math.max(0, Math.min(88, Math.floor(worksCount) || 0))}`;
const parsePlazaOwner = (o: PlazaOwner) => { const k = o.lastIndexOf(':'); return { userId: decodeURIComponent(o.slice(6, k)), count: Number(o.slice(k + 1)) }; };
const hashStr = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};
/** ring names a generated room uses (the owner's folder names, R-DATA-08) */
const RING_NAMES = ['お気に入り', 'さいしん', 'らくがき', 'キャラ', 'ふうけい', 'たからもの', 'れんしゅう', 'きせつ'];
/**
 * A plaza user's room, generated deterministically from their id with EXACTLY `count` works inside (published, older than 88 h), so the
 * tree's growth stage outside (stageOf(count)) and the works inside always agree (owner 12/19). Up to 12 works: one ring; more: up to 4
 * rings. Every 9th work is for sale (8 yen).
 */
export function plazaRoom(userId: string, count: number, now: number): RoomState {
  const n = Math.max(0, Math.min(88, Math.floor(count) || 0));
  const h = hashStr(userId);
  const works: InteriorWork[] = Array.from({ length: n }, (_, i) => {
    const pub = now - (100 + i * 37 + (h % 30)) * HOUR;
    const img = castArt((h % 36) + i * 7);
    return { id: `p-${userId}-${i}`, title: titleForImage(img), image: img, createdAt: pub - 6 * HOUR, planetId: currentPlanet().id, publishedAt: pub, pinned: false, ...(i % 9 === 4 ? { price: 8 } : {}) };
  });
  const rings = n <= 12 ? 1 : Math.min(4, Math.ceil(n / 22));
  const floors = Array.from({ length: rings }, (_, r) => {
    const from = Math.floor((r * n) / rings), to = Math.floor(((r + 1) * n) / rings);
    return { id: `r${r}`, name: RING_NAMES[(h + r * 3) % RING_NAMES.length], workIds: works.slice(from, to).map((w) => w.id) };
  }).filter((f) => f.workIds.length);
  return { works, floors };
}
/** the core adapter (lib/core, flag on): a visited plaza's real room; null = not a core plaza, the generated mock room below */
let roomSource: ((userId: string, now: number) => RoomState | null) | null = null;
export const installRoomSource = (f: typeof roomSource): void => void (roomSource = f);
export function mockRoom(owner: MockOwner, now: number): RoomState {
  if (owner.startsWith('plaza:')) {
    const { userId, count } = parsePlazaOwner(owner as PlazaOwner);
    return roomSource?.(userId, now) ?? plazaRoom(userId, count, now);
  }
  if (owner === 'empty') return { works: [work(0, 0, null, now), work(0, 1, 6, now), work(0, 2, 50, now)], floors: [] };
  if (owner === 'friend1') {
    const a = forSale(insideRun(2, 0, 5, now, 400, 1), [2]), b = forSale(insideRun(2, 5, 9, now, 100), [1, 6]);
    return { works: [work(2, 90, 5, now), work(2, 91, 30, now), ...a, ...b], floors: [{ id: 'fa', name: 'お気に入り', workIds: a.map((w) => w.id) }, { id: 'fb', name: 'さいしん', workIds: b.map((w) => w.id) }] };
  }
  if (owner === 'friend2') {
    const a = insideRun(4, 0, 4, now, 120);
    return { works: [work(4, 90, 20, now), ...a], floors: [{ id: 'fa', name: 'ぜんぶ', workIds: a.map((w) => w.id) }] };
  }
  const priv = [0, 1, 2, 3].map((i) => work(0, i, null, now));
  const young = [3, 14, 40, 66, 85].map((h, k) => work(0, 4 + k, h, now));
  const arrivals = [90, 94, 99].map((h, k) => work(0, 9 + k, h, now));
  const fav = insideRun(0, 12, 2, now, 1600, 2);
  const doodles = forSale(insideRun(0, 14, 7, now, 110), [2]); // my own works on sale (3 in all): they carry the small 8 marker
  const chara = forSale(insideRun(0, 21, 20, now, 300), [5, 11]);
  const scenery = insideRun(0, 41, 40, now, 900);
  return {
    works: [...priv, ...young, ...arrivals, ...fav, ...doodles, ...chara, ...scenery],
    floors: [
      { id: 'fav', name: 'お気に入り', workIds: fav.map((w) => w.id) },
      { id: 'doodle', name: 'らくがき', workIds: doodles.map((w) => w.id) },
      { id: 'chara', name: 'キャラ', workIds: chara.map((w) => w.id) },
      { id: 'scenery', name: 'ふうけい', workIds: scenery.map((w) => w.id) },
    ],
  };
}
export const OWNER_NAMES: Record<'me' | 'friend1' | 'friend2' | 'empty', string> = { me: 'わたし', friend1: 'ミオ', friend2: 'ソラ', empty: 'わたし' };
export const ownerNameOf = (o: MockOwner): string => (o.startsWith('plaza:') ? parsePlazaOwner(o as PlazaOwner).userId : OWNER_NAMES[o as keyof typeof OWNER_NAMES]);
