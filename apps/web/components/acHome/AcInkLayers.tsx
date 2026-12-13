'use client';

import { useEffect } from 'react';
import { BrushLayer, useBrush } from '@/components/brush';
import type { BrushPlanet } from '@/lib/brush/palette';
import { inkBands, inkReach, INK_MAX_LAYERS, type InkFigureBox } from '@/lib/acHome/inkBands';

/**
 * Client 2026-12-13 (ホーム第3弾：後ろのキャラのエフェクトが前のキャラにかぶる / 回るエフェクトが奥で前に出る): each member's
 * ink is drawn in their own depth — the part behind them on a layer just under them, the part in front (the near half of
 * an orbit, a ring round the feet) on a layer just over them, and both under every member nearer the viewer. So a far
 * member's ink never covers a near member, and a dab circling a member goes behind them on the far side and in front on
 * the near side.
 * To keep it light on a phone, members that do not overlap share a depth band (lib/acHome/inkBands.ts): one canvas sits
 * between each band and the next — the front of the band below and the back of the band above — and the scene's own
 * layer (AcHomeBrush, under everything) takes the back of the farthest band. AcHomeBrush finds a member's two layers by
 * the figure's `data-fid`.
 */
type Brush = ReturnType<typeof useBrush>;
/** a layer and where its box sits in the home (px) */
export type InkLayer = { brush: Brush; x: number; y: number };
/** a member's two layers (back null: the scene's own layer under everything) */
export type InkBox = { back: InkLayer | null; front: InkLayer };
export const INK_BOXES = new Map<string, InkBox>();
/** how often the ink layers redraw (AcHomeBrush lowers it on a slow device: 30 → 15 a second; the dabs move slowly) */
export const INK_RATE = { fps: 30 };
const inkFps = () => INK_RATE.fps;

export function AcInkLayers({ figures, planet, W, H }: { figures: InkFigureBox[]; planet: BrushPlanet; W: number; H: number }) {
  const l0 = useBrush();
  const l1 = useBrush();
  const l2 = useBrush();
  const l3 = useBrush();
  const l4 = useBrush();
  const pool = [l0, l1, l2, l3, l4].slice(0, INK_MAX_LAYERS);
  const { band, layerZ, bands } = inkBands(figures);
  // each layer's canvas covers only where its members' ink can reach (the front of band i, the back of band i + 1)
  const boxes = layerZ.map((_, i) => {
    const fs = [...(bands[i] ?? []), ...(bands[i + 1] ?? [])].map(inkReach);
    const l = Math.max(0, Math.floor(Math.min(...fs.map((r) => r.l))));
    const t = Math.max(0, Math.floor(Math.min(...fs.map((r) => r.t))));
    const r = Math.min(W, Math.ceil(Math.max(...fs.map((q) => q.r))));
    const b = Math.min(H, Math.ceil(Math.max(...fs.map((q) => q.b))));
    return { left: l, top: t, width: Math.max(1, r - l), height: Math.max(1, b - t) };
  });
  const key = figures.map((f) => `${f.fid}:${f.z}:${Math.round(f.left)}:${Math.round(f.top)}:${Math.round(f.w)}:${Math.round(f.h)}`).join('|');
  useEffect(() => {
    const mine: string[] = [];
    for (const [fid, b] of band) {
      const at = (i: number): InkLayer => ({ brush: pool[i]!, x: boxes[i]!.left, y: boxes[i]!.top });
      INK_BOXES.set(fid, { back: b > 0 ? at(b - 1) : null, front: at(b) });
      mine.push(fid);
    }
    return () => {
      for (const f of mine) INK_BOXES.delete(f);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, W, H]);
  return (
    <>
      {layerZ.map((z, i) => (
        <div key={i} aria-hidden className="pointer-events-none absolute" style={{ ...boxes[i], zIndex: z }} data-inkband={i}>
          <BrushLayer ref={pool[i]!.ref} planet={planet} max={60} zIndex={0} dprCap={1} fps={inkFps} />
        </div>
      ))}
    </>
  );
}
