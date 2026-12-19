/**
 * Works and member profiles of the Jupiter trip (mock data for the lab; the server supplies the same shapes later).
 * The 88-hour rule (client 2026-12-17): a work younger than 88 hours flies OUTSIDE round its member's tree as that member's winged-mini
 * butterfly; an older one goes INSIDE the tree, as an exhibit (the artwork itself with wings) in the hollow-tree gallery.
 */
export const OLD_AFTER_HOURS = 88;
export const HOUR = 3600_000;

export type Work = { id: string; title: string; createdAt: number; src: string; /** FOR SALE: 8 (flat 8 yen per work, lib/work/sale.ts); null / undefined = a normal work */ price?: number | null };
export type Member = {
  id: string;
  name: string;
  /** the sample mini number (1..8) the butterflies of this member wear */
  mini: number;
  works: Work[];
  /** the member's pushed trees (category ids, slot order) and whether visitors may see the ring (privacy flag, default true) */
  pushed: string[];
  ringPublic: boolean;
};

export const isOld = (w: Work, now = Date.now()) => now - w.createdAt >= OLD_AFTER_HOURS * HOUR;
export const freshWorks = (m: Member, now = Date.now()) => m.works.filter((w) => !isOld(w, now));
export const oldWorks = (m: Member, now = Date.now()) => m.works.filter((w) => isOld(w, now)).sort((a, b) => b.createdAt - a.createdAt);
/** "3日前" / "5時間前" / "2か月前" for the gallery's caption */
export function ago(createdAt: number, now = Date.now()): string {
  const h = Math.max(0, Math.round((now - createdAt) / HOUR));
  if (h < 24) return `${h}時間前`;
  const d = Math.round(h / 24);
  if (d < 60) return `${d}日前`;
  return `${Math.round(d / 30)}か月前`;
}

const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const SRC = CASTS.map((c) => `/planets/cast/${c}/art.webp`);
export const TITLES = ['ゆうやけの街', '星のうみ', 'ひるねの森', 'ランタンの夜', 'はこのなかの海', 'ねむる竜', 'まどべの猫', '雨あがり', 'ひかりの階段', 'かぜの音', 'おやつの時間', '白いお城', '朝のカフェ', 'ふしぎな橋', 'うたう花', 'とおい島'];
const make = (seed: number, hoursAgo: number[], now: number): Work[] => hoursAgo.map((h, i) => ({ id: `w${seed}-${i}`, title: TITLES[(seed * 5 + i) % TITLES.length], createdAt: now - h * HOUR, src: SRC[(seed + i * 5) % SRC.length] }));

/** the lab's mock members: the player (4 fresh works, 18 older ones to page through), and two friends */
export function mockMembers(now = Date.now()): Record<string, Member> {
  return {
    me: { id: 'me', name: 'わたし', mini: 2, works: make(0, [2, 9, 31, 70, 95, 120, 150, 200, 260, 330, 400, 480, 560, 700, 840, 1000, 1200, 1500, 1800, 2400, 3000, 4000], now), pushed: [], ringPublic: true },
    friend1: { id: 'friend1', name: 'ミオ', mini: 3, works: make(2, [1, 12, 48, 80, 100, 160, 300, 500, 900, 1300, 2000], now), pushed: ['cat', 'illust', 'music', 'cooking', 'travel'], ringPublic: true },
    friend2: { id: 'friend2', name: 'ソラ', mini: 5, works: make(4, [6, 30, 110, 240, 700], now), pushed: ['game', 'anime'], ringPublic: false },
  };
}
