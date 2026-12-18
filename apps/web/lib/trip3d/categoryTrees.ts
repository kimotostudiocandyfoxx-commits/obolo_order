/**
 * Category trees of the simple Jupiter (client 2026-12-17): leaving My Tree, 2-3 category trees grow from below at a medium distance;
 * each is a category (ramen, K-Pop, …) and its posters' butterflies fly round THAT tree. Tapping a tree opens a small panel with
 * one button 「推す」: a pushed tree appears from then on in a ring of up to 8 slots round My Tree (its butterflies stay with it).
 * Pure data + the pushed-list store (local mock now; the server stores the same shape later). No three.js.
 */

/** the trunk shape families (radially symmetric lathe profiles) */
export type TrunkFamily = 0 | 1 | 2;
export type Category = {
  id: string;
  /** shown in the tree's tag and the panel (placeholder list, to be seeded from the app's categories) */
  name: string;
  /** crown colour family: three palette stops (sRGB hex), dark → light */
  crown: [string, string, string];
  /** hanging ornaments: colour, shape (x, y, z scale of a small round form: a flat bowl, a tall drop…), how many */
  ornament: { colour: string; shape: [number, number, number]; n: number };
  trunk: TrunkFamily;
  /** crown size and trunk height multipliers (variation) */
  size: number;
};

export const CATEGORIES: Category[] = [
  { id: 'ramen', name: 'ラーメン', crown: ['#9a4a2a', '#d8803a', '#f0c060'], ornament: { colour: '#e9553a', shape: [1.1, 0.55, 1.1], n: 12 }, trunk: 0, size: 1 },
  { id: 'kpop', name: 'K-Pop', crown: ['#7a3a9a', '#d060c0', '#f5a8e0'], ornament: { colour: '#fff0a0', shape: [0.5, 1.0, 0.5], n: 12 }, trunk: 1, size: 1.05 },
  { id: 'game', name: 'ゲーム', crown: ['#2a6a7a', '#3aa89a', '#9be0c0'], ornament: { colour: '#6ac0f0', shape: [0.9, 0.9, 0.9], n: 12 }, trunk: 2, size: 1 },
  { id: 'cat', name: 'ねこ', crown: ['#6a5a3a', '#c09a5a', '#f0d8a0'], ornament: { colour: '#fff4e0', shape: [0.8, 0.8, 0.8], n: 10 }, trunk: 0, size: 0.95 },
  { id: 'illust', name: 'イラスト', crown: ['#2a4a9a', '#5a8ad8', '#b0d0f8'], ornament: { colour: '#f08a8a', shape: [0.45, 1.1, 0.45], n: 14 }, trunk: 1, size: 1 },
  { id: 'music', name: 'おんがく', crown: ['#3a3a8a', '#6a60c8', '#b8b0f0'], ornament: { colour: '#f8e070', shape: [0.7, 0.7, 0.7], n: 14 }, trunk: 2, size: 1.05 },
  { id: 'fashion', name: 'ファッション', crown: ['#9a2a5a', '#e0608a', '#f8b8c8'], ornament: { colour: '#f8f0f0', shape: [0.6, 1.0, 0.6], n: 10 }, trunk: 1, size: 0.95 },
  { id: 'photo', name: 'しゃしん', crown: ['#2a6a4a', '#5aa86a', '#b8e0a0'], ornament: { colour: '#e8f0f8', shape: [1.0, 0.7, 0.7], n: 10 }, trunk: 0, size: 1 },
  { id: 'cooking', name: 'りょうり', crown: ['#8a5a1a', '#d09a2a', '#f8d870'], ornament: { colour: '#e86a3a', shape: [0.9, 0.9, 0.9], n: 12 }, trunk: 2, size: 1 },
  { id: 'sports', name: 'スポーツ', crown: ['#1a6a9a', '#3ab0e0', '#a8e8f8'], ornament: { colour: '#f8f8f8', shape: [0.9, 0.9, 0.9], n: 10 }, trunk: 0, size: 1.05 },
  { id: 'anime', name: 'アニメ', crown: ['#6a2a8a', '#a860e0', '#e0b0f8'], ornament: { colour: '#80e0f0', shape: [0.55, 0.55, 0.55], n: 16 }, trunk: 1, size: 1 },
  { id: 'travel', name: 'たび', crown: ['#2a7a5a', '#4ac090', '#a8f0d0'], ornament: { colour: '#f0a060', shape: [0.8, 1.0, 0.8], n: 10 }, trunk: 2, size: 1 },
];
export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c, i) => [c.id, i] as const));

export const MAX_PUSHED = 8;
/** a pushed tree (the per-member data shape the server will hold): the order of the list is the slot order */
export type PushedTree = { categoryId: string; pushedAt: number; /** sky exploration: a sub-concept tree taken home from an island, and its uchiwa word */ subId?: string; word?: string };

const KEY = 'trip-jupiter-pushed-v1';
export function loadPushed(): PushedTree[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const a = JSON.parse(raw) as PushedTree[];
    return a.filter((p) => p && CATEGORY_BY_ID.has(p.categoryId)).slice(0, MAX_PUSHED);
  } catch {
    return [];
  }
}
export function savePushed(list: PushedTree[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_PUSHED)));
  } catch {
    /* private window */
  }
}

/** push a category: false if it is already pushed or the 8 slots are full */
export function pushCategory(list: PushedTree[], categoryId: string, now = Date.now()): { ok: boolean; reason?: 'full' | 'already' } {
  if (list.some((p) => p.categoryId === categoryId)) return { ok: false, reason: 'already' };
  if (list.length >= MAX_PUSHED) return { ok: false, reason: 'full' };
  list.push({ categoryId, pushedAt: now });
  return { ok: true };
}
/** 推すをやめる */
export function unpushCategory(list: PushedTree[], categoryId: string): boolean {
  const i = list.findIndex((p) => p.categoryId === categoryId);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}

/** slot i of the ring round My Tree: azimuth from the start side, spreading both ways; arc radius `ring` */
export const slotAzimuth = (i: number) => {
  const order = [0, 1, -1, 2, -2, 3, -3, 4];
  // the first slots stand behind My Tree (seen from where you start, az 0.3), later ones fan round toward your side
  return Math.PI + 0.3 + (order[i % 8] * Math.PI) / 4.2;
};
