/** a tiny key-value store: localStorage where it works, memory where it does not (private window, tests, server) */
export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
export const memoryKv = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const mem = memoryKv();
export const browserKv: KV = {
  getItem: (k) => { try { return window.localStorage.getItem(k); } catch { return mem.getItem(k); } },
  setItem: (k, v) => { try { window.localStorage.setItem(k, v); } catch { mem.setItem(k, v); } },
};
export function readJson<T>(kv: KV, k: string, ok: (x: unknown) => x is T): T | null { try { const v: unknown = JSON.parse(kv.getItem(k) ?? 'null'); return ok(v) ? v : null; } catch { return null; } }
