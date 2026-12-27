/// <reference lib="webworker" />
import { composeDefault, type DefaultBase, type DefaultSpec } from './defaultFigure';
import type { Sprite } from './looksOverlay';

/** the recolour + look compose (about 0.3-1.5 s of pure number work) off the main thread: one job in, the finished pixels back (transferred) */
type Job = { id: number; spec: DefaultSpec; base: DefaultBase; sprites: Record<string, Sprite> };
self.onmessage = (e: MessageEvent<Job>) => {
  const { id, spec, base, sprites } = e.data;
  try {
    const out = composeDefault(spec, base, sprites);
    (self as unknown as Worker).postMessage({ id, ok: true, rgba: out }, [out.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
