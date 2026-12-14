'use client';

import { useEffect, useMemo, useState } from 'react';
import { GlBrushLayer } from '@/components/brush/GlBrushLayer';
import { loadBrushAtlas, type BrushAtlas } from '@/lib/brush/atlas';
import { livingLayers, livingLooks, type Living, type TraceFile } from '@/lib/brush/gl/living';
import type { AcCover } from '@/lib/acHome/layout';

const traceCache = new Map<string, Promise<TraceFile | undefined>>();
const loadTrace = (src: string) => {
  let p = traceCache.get(src);
  if (!p) {
    p = fetch(src).then((r) => (r.ok ? (r.json() as Promise<TraceFile>) : undefined), () => undefined);
    traceCache.set(src, p);
  }
  return p;
};

/**
 * Client 2026-12-14 (生きている絵): a home's living painting — the elements traced from the painting and taken out of it
 * (the clean plate), painted again with the WebGL brush and moving, plus the life that only adds (lib/brush/gl/living.ts).
 * `front`: the few dabs that pass in front of the figures (falling leaves, snow), drawn with canvas2D (no second GL context).
 * The back layer is the one WebGL canvas of the home; with no WebGL2 it falls back to canvas2D with fewer dabs.
 */
export function AcLiving({ living, cover, front = false, z }: { living: Living; cover: AcCover; front?: boolean; z?: number }) {
  const [atlas, setAtlas] = useState<BrushAtlas | null>(null);
  const [traces, setTraces] = useState<Record<string, TraceFile | undefined> | null>(null);
  useEffect(() => {
    let dead = false;
    const srcs = front ? [] : living.layers.flatMap((l) => (l.kind === 'traced' ? [l.src] : []));
    Promise.all([loadBrushAtlas(), Promise.all(srcs.map(loadTrace))]).then(
      ([a, ts]) => {
        if (dead) return;
        setAtlas(a);
        setTraces(Object.fromEntries(srcs.map((s, i) => [s, ts[i]])));
      },
      () => {},
    );
    return () => {
      dead = true;
    };
  }, [living, front]);
  // a small phone screen draws a little less (the adaptive density does the rest)
  const density = typeof window !== 'undefined' && window.innerWidth * window.innerHeight < 300_000 ? 0.85 : 1;
  const layers = useMemo(() => (atlas && traces ? livingLayers(living, { byKind: atlas.byKind, frames: atlas.manifest.frames, traces, density }, front) : null), [atlas, traces, living, front, density]);
  const looks = useMemo(() => (layers ? livingLooks(living, layers) : undefined), [layers, living]);
  if (!layers || !layers.length) return null;
  return (
    <GlBrushLayer
      layers={layers}
      looks={looks}
      cover={{ s: cover.s, x: cover.x, y: cover.y }}
      mode={front ? 'canvas' : 'auto'}
      fallbackMax={front ? 400 : 900}
      dprCap={front ? 1.25 : 1.5}
      pauseCovered
      onStats={(st) => {
        if (typeof window !== 'undefined') (window as unknown as { __living?: unknown }).__living = st;
      }}
      style={{ zIndex: z ?? 0 }}
    />
  );
}
