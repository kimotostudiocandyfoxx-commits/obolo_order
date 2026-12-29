'use client';

// LEGACY FALLBACK ONLY (W1-a, CONSISTENCY-PLAN §3.1 item 5): this painted-art 2D renderer is a second renderer that cannot draw robe patterns / kazari and can drift from the 3D avatar.
// The one picture of an avatar is `avatarThumb(spec, px)` (lib/avatar/thumb.ts), baked from the 3D model. Use this only while 3D / WebGL is not available. Retired once every screen uses avatarThumb.

import { useEffect, useRef, useState } from 'react';
import type { ProfileAnimalId } from './defaultProfile';
import { LOOK_SPRITES, composeDefault, dpBaseUrl, dpRegionUrl, dpSpriteUrl, parseDpToken, type DefaultBase, type DefaultSpec } from './defaultFigure';
import type { Sprite } from './looksOverlay';
import { regionIdsFromRgba } from './recolourAnimal';

/**
 * The browser side of the default profile: decode the base art + region map + the five look sprites once, compose (recolour + look) in a worker (page fallback), shrink to the display
 * size and cache the finished picture, so a profile is composed ONCE per device (memory + the Cache API, keyed by animal-colour-look-version). Lists, chat and profile pages then only
 * draw a small image. A `preview` job (the picker) replaces the preview job still waiting in the queue, so tapping quickly through colours never piles work up.
 */
export const DP_VERSION = '1';
/** the finished picture's size (3/4 of the 1024 x 1536 art): crisp at 390 css px wide x 3 on a phone, ~60-100 KB */
export const DP_OUT = { w: 768, h: 1152 };
const CACHE_NAME = `profile-default-v${DP_VERSION}`;

const loadImage = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error(`image ${url}`)); i.src = url; });
function pixelsOf(img: CanvasImageSource, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, w, h).data;
}
/** the decoded base art + region ids of the last two animals used (about 8 MB each: never all 8 at once on a phone) */
const baseCache = new Map<ProfileAnimalId, Promise<DefaultBase>>();
const BASE_KEEP = 2;
export function loadBase(a: ProfileAnimalId): Promise<DefaultBase> {
  let p = baseCache.get(a);
  if (p) { baseCache.delete(a); baseCache.set(a, p); return p; } // most recent last
  p = (async () => {
    const [img, reg] = await Promise.all([loadImage(dpBaseUrl(a)), loadImage(dpRegionUrl(a))]);
    const w = img.naturalWidth, h = img.naturalHeight;
    if (reg.naturalWidth !== w || reg.naturalHeight !== h) throw new Error(`${a}: region map size`);
    return { rgba: pixelsOf(img, w, h), w, h, labels: regionIdsFromRgba(pixelsOf(reg, w, h), w, h) };
  })();
  p.catch(() => baseCache.delete(a));
  baseCache.set(a, p);
  while (baseCache.size > BASE_KEEP) baseCache.delete(baseCache.keys().next().value as ProfileAnimalId);
  return p;
}
let spritesP: Promise<Record<string, Sprite>> | null = null;
export function loadSprites(): Promise<Record<string, Sprite>> {
  spritesP ??= (async () => {
    const out: Record<string, Sprite> = {};
    await Promise.all(LOOK_SPRITES.map(async (n) => { const i = await loadImage(dpSpriteUrl(n)); out[n] = { w: i.naturalWidth, h: i.naturalHeight, data: pixelsOf(i, i.naturalWidth, i.naturalHeight) }; }));
    return out;
  })();
  spritesP.catch(() => { spritesP = null; });
  return spritesP;
}

// ---- the worker (one job at a time; no worker / a failing worker = the page composes) --------------------------------------------
let worker: Worker | null | undefined;
let jobN = 0;
const waiting = new Map<number, { ok: (r: Uint8ClampedArray) => void; no: (e: unknown) => void }>();
function composeWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === 'undefined') return (worker = null);
    const w = new Worker(new URL('./defaultFigure.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; rgba?: Uint8ClampedArray; error?: string }>) => {
      const h = waiting.get(e.data.id); if (!h) return; waiting.delete(e.data.id);
      if (e.data.ok && e.data.rgba) h.ok(e.data.rgba); else h.no(new Error(e.data.error ?? 'compose'));
    };
    w.onerror = () => { for (const h of waiting.values()) h.no(new Error('worker')); waiting.clear(); worker = null; };
    return (worker = w);
  } catch { return (worker = null); }
}
async function compose(spec: DefaultSpec, base: DefaultBase, sprites: Record<string, Sprite>): Promise<Uint8ClampedArray> {
  const w = composeWorker();
  if (!w) return composeDefault(spec, base, sprites);
  const id = ++jobN;
  try {
    return await new Promise<Uint8ClampedArray>((ok, no) => {
      const timer = setTimeout(() => { if (waiting.delete(id)) no(new Error('worker timeout')); }, 20000);
      waiting.set(id, { ok: (r) => { clearTimeout(timer); ok(r); }, no: (e) => { clearTimeout(timer); no(e); } });
      w.postMessage({ id, spec, base: { rgba: base.rgba.slice(), w: base.w, h: base.h, labels: base.labels.slice() }, sprites }); // copies (the cached base stays)
    });
  } catch { return composeDefault(spec, base, sprites); }
}

// ---- queue: sequential; a newer preview replaces a waiting one -------------------------------------------------------------------
type Job = { key: string; spec: DefaultSpec; preview: boolean; promise: Promise<string | null>; ok: (u: string | null) => void; no: (e: unknown) => void };
const queue: Job[] = [];
const pending = new Map<string, Job>();
const done = new Map<string, string>();
let running = false;
const keyOf = (s: DefaultSpec) => `${s.animal}-${s.colour}-${s.look}-v${DP_VERSION}`;
const cacheReq = (key: string) => new Request(`${location.origin}/__dp/${key}.img`);
async function fromCache(key: string): Promise<string | null> {
  try { if (typeof caches === 'undefined') return null; const c = await caches.open(CACHE_NAME); const r = await c.match(cacheReq(key)); return r ? URL.createObjectURL(await r.blob()) : null; } catch { return null; }
}
async function toCache(key: string, blob: Blob) {
  try { if (typeof caches === 'undefined') return; const c = await caches.open(CACHE_NAME); await c.put(cacheReq(key), new Response(blob, { headers: { 'content-type': blob.type } })); } catch { /* quota / private mode: memory only */ }
}
async function render(spec: DefaultSpec): Promise<string> {
  const [base, sprites] = await Promise.all([loadBase(spec.animal), loadSprites()]);
  const rgba = await compose(spec, base, sprites);
  const full = document.createElement('canvas'); full.width = base.w; full.height = base.h;
  full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.length), base.w, base.h), 0, 0);
  const out = document.createElement('canvas'); out.width = DP_OUT.w; out.height = DP_OUT.h;
  const g = out.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(full, 0, 0, DP_OUT.w, DP_OUT.h);
  const blob = await new Promise<Blob>((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error('toBlob'))), 'image/webp', 0.92));
  void toCache(keyOf(spec), blob);
  return URL.createObjectURL(blob);
}
async function drain() {
  if (running) return; running = true;
  try {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try { const u = (await fromCache(j.key)) ?? (await render(j.spec)); done.set(j.key, u); j.ok(u); } catch (e) { j.no(e); } finally { pending.delete(j.key); }
    }
  } finally { running = false; }
}
/**
 * The finished picture (a blob: URL, 768 x 1152) of a default profile; composed once per device (memory, then the Cache API). `preview`: a waiting preview job is dropped (resolves null) when a newer
 * preview arrives, so tapping through colours quickly never piles work up. Rejects only when the art cannot be loaded.
 */
export function renderDefault(spec: DefaultSpec, o: { preview?: boolean } = {}): Promise<string | null> {
  const key = keyOf(spec);
  const hit = done.get(key); if (hit) return Promise.resolve(hit);
  const have = pending.get(key);
  if (have) { if (!o.preview) have.preview = false; return have.promise; }
  if (o.preview) for (let i = queue.length - 1; i >= 0; i--) if (queue[i].preview) { const [old] = queue.splice(i, 1); pending.delete(old.key); old.ok(null); }
  const job = { key, spec, preview: !!o.preview } as Job;
  job.promise = new Promise<string | null>((ok, no) => { job.ok = ok; job.no = no; });
  pending.set(key, job); queue.push(job); void drain();
  return job.promise;
}

/** warm the picture of a profile in the background (the friends of a list, the next look in the picker) */
export function prefetchDefault(spec: DefaultSpec): void { void renderDefault(spec).catch(() => undefined); }
/** the art of one animal, ahead of its first composite (the picker asks when an animal is highlighted) */
export function prefetchBase(a: ProfileAnimalId): void { void loadBase(a).catch(() => undefined); void loadSprites().catch(() => undefined); }

/** a `dp:` token (or any other url) -> the url to draw: the composed picture when it is ready, null until then (no flash of another figure); any non-token url passes through */
export function useDefaultFigureUrl(url: string | null | undefined, o: { preview?: boolean } = {}): string | null {
  const spec = parseDpToken(url);
  const key = spec ? keyOf(spec) : null;
  const [state, set] = useState<{ key: string; url: string } | null>(null);
  const specRef = useRef(spec); specRef.current = spec;
  useEffect(() => {
    if (!key || !specRef.current) return;
    let live = true;
    renderDefault(specRef.current, o).then((u) => { if (live && u) set({ key, url: u }); }, () => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `o` is a literal per call; the key says what is drawn
  }, [key]);
  if (!spec) return url ?? null;
  return state && state.key === key ? state.url : null;
}
