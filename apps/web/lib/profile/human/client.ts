'use client';

import { useEffect, useRef, useState } from 'react';
import type { Crop } from './compose';
import { renderBlob } from './runtime';
import { hpToken, parseHpToken, type HumanRender } from './spec';

/**
 * The browser side of the human maker: render a HumanRender to a picture (a blob: URL), once per device (memory + the Cache API, keyed by the `hp:` token + size + version). The compose runs in a worker when
 * the browser has OffscreenCanvas, else on the page. A `preview` job (the picker) replaces the preview job still waiting, and previews go before everything else, so tapping quickly never piles work up.
 * Full picture 768 x 1152 (like the animals); `thumbUrl`-style crops for the option grids (face window, small).
 */
export const HP_VERSION = '2';
export const HP_OUT = { w: 768, h: 1152 };
/** the head window (on the 1024 x 1536 canvas) of a face thumb: ears, hair, a little of the robe's collar */
export const HP_FACE: Crop = { x: 152, y: 70, w: 720, h: 630 };   // round 5: the one mochi head is smaller than the round 4 one: tighter window
const CACHE_NAME = `profile-human-v${HP_VERSION}`;

// ---- worker -----------------------------------------------------------------------------------------------------------------------
let worker: Worker | null | undefined; let jobN = 0;
const waiting = new Map<number, { ok: (b: Blob) => void; no: (e: unknown) => void }>();
const canWorker = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (!canWorker()) return (worker = null);
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; blob?: Blob; error?: string }>) => { const h = waiting.get(e.data.id); if (!h) return; waiting.delete(e.data.id); if (e.data.ok && e.data.blob) h.ok(e.data.blob); else h.no(new Error(e.data.error ?? 'compose')); };
    w.onerror = () => { for (const h of waiting.values()) h.no(new Error('worker')); waiting.clear(); worker = null; };
    return (worker = w);
  } catch { return (worker = null); }
}
async function compute(r: HumanRender, crop: Crop | undefined, out: { w: number; h: number }): Promise<Blob> {
  const w = getWorker();
  if (!w) return renderBlob(r, { crop, out });
  const id = ++jobN;
  try {
    return await new Promise<Blob>((ok, no) => {
      const timer = setTimeout(() => { if (waiting.delete(id)) no(new Error('worker timeout')); }, 30000);
      waiting.set(id, { ok: (b) => { clearTimeout(timer); ok(b); }, no: (e) => { clearTimeout(timer); no(e); } });
      w.postMessage({ id, r, crop, out });
    });
  } catch { return renderBlob(r, { crop, out }); }
}

// ---- cache + queue ----------------------------------------------------------------------------------------------------------------
type Job = { key: string; r: HumanRender; crop?: Crop; out: { w: number; h: number }; preview: boolean; promise: Promise<string | null>; ok: (u: string | null) => void; no: (e: unknown) => void };
const queue: Job[] = []; const pending = new Map<string, Job>(); const done = new Map<string, string>(); let running = false;
const keyOf = (r: HumanRender, crop?: Crop, out = HP_OUT) => `${hpToken(r)}${crop ? `|${crop.x},${crop.y},${crop.w},${crop.h}` : ''}@${out.w}x${out.h}-v${HP_VERSION}`;
const cacheReq = (key: string) => new Request(`${location.origin}/__hp/${encodeURIComponent(key)}.img`);
async function fromCache(key: string): Promise<string | null> { try { if (typeof caches === 'undefined') return null; const c = await caches.open(CACHE_NAME); const r = await c.match(cacheReq(key)); return r ? URL.createObjectURL(await r.blob()) : null; } catch { return null; } }
async function toCache(key: string, blob: Blob) { try { if (typeof caches === 'undefined') return; const c = await caches.open(CACHE_NAME); await c.put(cacheReq(key), new Response(blob, { headers: { 'content-type': blob.type } })); } catch { /* quota / private mode: memory only */ } }
async function drain() {
  if (running) return; running = true;
  try {
    for (;;) {
      const i = queue.findIndex((j) => j.preview); const j = i >= 0 ? queue.splice(i, 1)[0] : queue.shift(); if (!j) break;
      try {
        let u = await fromCache(j.key);
        if (!u) { const blob = await compute(j.r, j.crop, j.out); void toCache(j.key, blob); u = URL.createObjectURL(blob); }
        done.set(j.key, u); j.ok(u);
      } catch (e) { j.no(e); } finally { pending.delete(j.key); }
    }
  } finally { running = false; }
}
function enqueue(r: HumanRender, crop: Crop | undefined, out: { w: number; h: number }, o: { preview?: boolean }): Promise<string | null> {
  const key = keyOf(r, crop, out);
  const hit = done.get(key); if (hit) return Promise.resolve(hit);
  const have = pending.get(key); if (have) { if (!o.preview) have.preview = false; return have.promise; }
  if (o.preview) for (let i = queue.length - 1; i >= 0; i--) if (queue[i].preview) { const [old] = queue.splice(i, 1); pending.delete(old.key); old.ok(null); }
  const job = { key, r, crop, out, preview: !!o.preview } as Job;
  job.promise = new Promise<string | null>((ok, no) => { job.ok = ok; job.no = no; });
  pending.set(key, job); queue.push(job); void drain();
  return job.promise;
}
/** the finished picture (blob: URL, 768 x 1152) of a human render; resolves null when a newer preview replaced this waiting preview */
export const renderHuman = (r: HumanRender, o: { preview?: boolean } = {}): Promise<string | null> => enqueue(r, undefined, HP_OUT, o);
/** a small picture of a window of the render (an option grid cell) */
export const renderHumanCrop = (r: HumanRender, crop: Crop, out: { w: number; h: number }): Promise<string | null> => enqueue(r, crop, out, {});
export const prefetchHuman = (r: HumanRender): void => { void renderHuman(r).catch(() => undefined); };

/** an `hp:` token (or any other url) -> the url to draw: the composed picture when ready, null until then (no flash of another figure); any other url passes through */
export function useHumanFigureUrl(url: string | null | undefined, o: { preview?: boolean } = {}): string | null {
  const r = parseHpToken(url); const key = r ? keyOf(r) : null;
  const [state, set] = useState<{ key: string; url: string } | null>(null);
  const ref = useRef(r); ref.current = r;
  useEffect(() => {
    if (!key || !ref.current) return; let live = true;
    renderHuman(ref.current, o).then((u) => { if (live && u) set({ key, url: u }); }, () => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `o` is a literal per call; the key says what is drawn
  }, [key]);
  if (!r) return url ?? null;
  return state && state.key === key ? state.url : null;
}
/** a thumb of a render's face window for an option cell (null until composed) */
export function useHumanCrop(r: HumanRender | null, crop: Crop, out: { w: number; h: number }): string | null {
  const key = r ? keyOf(r, crop, out) : null; const [state, set] = useState<{ key: string; url: string } | null>(null); const ref = useRef(r); ref.current = r;
  useEffect(() => { if (!key || !ref.current) return; let live = true; renderHumanCrop(ref.current, crop, out).then((u) => { if (live && u) set({ key, url: u }); }, () => undefined); return () => { live = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state && state.key === key ? state.url : null;
}
