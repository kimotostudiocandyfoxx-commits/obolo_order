/**
 * The home ring (the 8 oshi trees round My Tree) as the sky exploration changes it: 持ち帰る (take a tree home), the swap picker when the
 * ring is full, undo. Pure, tested (ring.test.ts). The ring is the existing pushed list (lib/trip3d/categoryTrees: PushedTree, slot order,
 * localStorage); a tree taken from an island carries its sub-concept (subId) and its uchiwa word.
 */
import { MAX_PUSHED, type PushedTree } from '../trip3d/categoryTrees';

export type RingTree = PushedTree & { subId?: string; word?: string };
/** a tree's identity in the ring: its category plus its sub-concept (a category's own tree has no sub) */
export const ringKey = (t: Pick<RingTree, 'categoryId' | 'subId'>) => `${t.categoryId}/${t.subId ?? ''}`;

export type TakeResult =
  | { kind: 'added'; ring: RingTree[]; slot: number }
  /** already in the ring: 'もう庭にあるよ' */
  | { kind: 'dup'; slot: number }
  /** the ring is full: open the swap picker */
  | { kind: 'full' };

export function takeHome(ring: RingTree[], tree: RingTree): TakeResult {
  const slot = ring.findIndex((t) => ringKey(t) === ringKey(tree));
  if (slot >= 0) return { kind: 'dup', slot };
  if (ring.length >= MAX_PUSHED) return { kind: 'full' };
  return { kind: 'added', ring: [...ring, tree], slot: ring.length };
}

/** replace slot i with the tree (the swapped-out one simply goes back to its island); an empty slot (i >= length) appends */
export function swapAt(ring: RingTree[], i: number, tree: RingTree): { ring: RingTree[]; removed: RingTree | null } | null {
  if (i < 0 || i >= MAX_PUSHED) return null;
  if (ring.some((t, j) => j !== i && ringKey(t) === ringKey(tree))) return null;
  if (i >= ring.length) return { ring: [...ring, tree], removed: null };
  const next = ring.slice();
  const removed = next[i];
  next[i] = tree;
  return { ring: next, removed };
}

/** the 8 slots of the swap picker: the ring's trees in slot order, then empty slots */
export function pickerSlots(ring: RingTree[]): (RingTree | null)[] {
  return Array.from({ length: MAX_PUSHED }, (_, i) => ring[i] ?? null);
}

/** is this tree in the ring? */
export const inRing = (ring: RingTree[], t: Pick<RingTree, 'categoryId' | 'subId'>) => ring.some((x) => ringKey(x) === ringKey(t));

/** the undo of a swap or a take, valid for UNDO_MS */
export const UNDO_MS = 5000;
export type Undo = { before: RingTree[]; at: number };
export function undoable(u: Undo | null, now: number): boolean {
  return !!u && now - u.at < UNDO_MS;
}
