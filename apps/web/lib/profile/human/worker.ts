/// <reference lib="webworker" />
import { renderBlob } from './runtime';
import type { Crop } from './compose';
import type { HumanRender } from './spec';

/** the human compose (about 50-250 ms of number work) off the main thread: one job in, a webp blob back */
type Job = { id: number; r: HumanRender; crop?: Crop; out: { w: number; h: number } };
self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, r, crop, out } = e.data;
  try { (self as unknown as Worker).postMessage({ id, ok: true, blob: await renderBlob(r, { crop, out }) }); }
  catch (err) { (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) }); }
};
