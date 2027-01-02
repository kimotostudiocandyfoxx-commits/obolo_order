// Chat 3D spike: cached bitmaps of the chat avatars. Same idea as the 2D chat's recolour cache (memory + Cache API): a message-list avatar is rendered ONCE per (profile spec + expression + pixel size) and then only drawn as a bitmap.
// Memory tier: LRU by bytes (width x height x 4). Persistent tier: Cache API (name below) holding PNG blobs under a synthetic URL; survives reloads, not shared with other origins.
import { animalV3On } from '@/lib/avatar/v3flag';
export type SnapStats = { hitMem: number; hitDisk: number; miss: number; puts: number; evicted: number; bytes: number; entries: number };
const CACHE_NAME = 'chat3d-snap-v1';
/** the pose a snapshot is rendered in: part of every key, so bitmaps of the old bind-pose (unskinned) renders can never answer for the idle-pose ones. Bump when the idle pose changes. */
export const SNAP_POSE = 'idleA1';
/** what a snapshot depends on. W1-a: look, robe and kazari are part of the key (before, a look / robe change would show a STALE picture); absent = '-' (the default look is passed as 'normal' by avatarThumb, never left out). */
export type SnapKeyIn = { kind: string; color: string; expr: string; preset: string; px: number; look?: string | null; robe?: string | null; kazari?: string | null };
/** `kind|color|look|robe|kazari|expr|preset|px|pose|v4` (v4: the dog robe chroma gain (ROBE_CHROMA_GAIN) changed the render, so v3 bitmaps are never answered. v3: the key of v2 had no look / robe / kazari, so v2 entries are never answered) */
export const snapKey = (k: SnapKeyIn, pose: string = SNAP_POSE) => `${k.kind}|${k.color}|${k.look ?? '-'}|${k.robe ?? '-'}|${k.kazari ?? '-'}|${k.expr}|${k.preset}|${k.px}|${pose}|v4${animalV3On() ? '-a3' : ''}`;
const url = (key: string) => `https://chat3d.invalid/snap/${encodeURIComponent(key)}`;

export class SnapshotCache {
  private mem = new Map<string, ImageBitmap>(); private bytes = 0;
  s: SnapStats = { hitMem: 0, hitDisk: 0, miss: 0, puts: 0, evicted: 0, bytes: 0, entries: 0 };
  constructor(private maxBytes = 24 * 1024 * 1024, private persist = true) {}
  private bytesOf(b: ImageBitmap) { return b.width * b.height * 4; }
  private sync() { this.s.bytes = this.bytes; this.s.entries = this.mem.size; }
  async get(key: string): Promise<ImageBitmap | null> {
    const m = this.mem.get(key); if (m) { this.mem.delete(key); this.mem.set(key, m); this.s.hitMem++; return m; }
    if (this.persist && typeof caches !== 'undefined') {
      try { const c = await caches.open(CACHE_NAME); const r = await c.match(url(key)); if (r) { const bm = await createImageBitmap(await r.blob()); this.add(key, bm); this.s.hitDisk++; return bm; } } catch { /* private mode / quota: memory only */ }
    }
    this.s.miss++; return null;
  }
  private add(key: string, bm: ImageBitmap) {
    const old = this.mem.get(key); if (old) { this.bytes -= this.bytesOf(old); old.close(); this.mem.delete(key); }
    this.mem.set(key, bm); this.bytes += this.bytesOf(bm);
    while (this.bytes > this.maxBytes && this.mem.size > 1) { const [k, v] = this.mem.entries().next().value as [string, ImageBitmap]; this.mem.delete(k); this.bytes -= this.bytesOf(v); v.close(); this.s.evicted++; }
    this.sync();
  }
  /** stores a freshly rendered snapshot (the canvas is copied; the blob goes to the Cache API in the background) */
  async put(key: string, src: HTMLCanvasElement | OffscreenCanvas): Promise<ImageBitmap> {
    const bm = await createImageBitmap(src); this.add(key, bm); this.s.puts++;
    if (this.persist && typeof caches !== 'undefined') void (async () => { try { const blob: Blob = 'convertToBlob' in src ? await (src as OffscreenCanvas).convertToBlob({ type: 'image/png' }) : await new Promise<Blob>((res, rej) => (src as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png')); const c = await caches.open(CACHE_NAME); await c.put(url(key), new Response(blob, { headers: { 'content-type': 'image/png' } })); } catch { /* ignore */ } })();
    return bm;
  }
  /** drops the memory tier only (a "reload": the Cache API tier still answers) */
  dropMemory() { for (const b of this.mem.values()) b.close(); this.mem.clear(); this.bytes = 0; this.sync(); }
  async clearAll() { this.dropMemory(); if (typeof caches !== 'undefined') await caches.delete(CACHE_NAME); }
  hitRate() { const h = this.s.hitMem + this.s.hitDisk, n = h + this.s.miss; return n ? h / n : 0; }
}
