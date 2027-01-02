import { MAX_PUSHED } from '@/lib/trip3d/categoryTrees';
import { browserKv, readJson, type KV } from './kv';

/**
 * 推す on the planets whose eight 推しの〜 are fixed genres: which of them I 推す, at most 8, stored per planet. Jupiter and Mercury keep their own list (lib/trip3d/categoryTrees.ts), which also decides what stands in the ring.
 * A planet with a server route (Saturn: getOshi / putOshi) gives it as `remote`; the local list answers at once and the server's answer wins when it comes.
 */
export type Pushed = { has(id: string): boolean; list(): string[]; /** false = already 8 */ toggle(id: string): boolean; subscribe(f: () => void): () => void };
const isList = (x: unknown): x is string[] => Array.isArray(x) && x.every((i) => typeof i === 'string');
export function createPushed(planet: string, o: { kv?: KV; remote?: { get(): Promise<string[]>; put(ids: string[]): Promise<string[]> } } = {}): Pushed {
  const kv = o.kv ?? browserKv, K = `obolo.plaza.pushed.v1.${planet}`; let ids = readJson(kv, K, isList) ?? [], turn = 0; const subs = new Set<() => void>();
  const set = (next: string[]) => { ids = [...new Set(next)].slice(0, MAX_PUSHED); kv.setItem(K, JSON.stringify(ids)); subs.forEach((f) => f()); };
  const ask = (p: Promise<string[]>) => { const t = ++turn; void p.then((r) => { if (t === turn && isList(r)) set(r); }).catch(() => undefined); };
  if (o.remote) ask(o.remote.get());
  return {
    has: (id) => ids.includes(id), list: () => ids,
    toggle(id) { const on = ids.includes(id); if (!on && ids.length >= MAX_PUSHED) return false; set(on ? ids.filter((x) => x !== id) : [...ids, id]); if (o.remote) ask(o.remote.put(ids)); return true; },
    subscribe: (f) => { subs.add(f); return () => void subs.delete(f); },
  };
}
