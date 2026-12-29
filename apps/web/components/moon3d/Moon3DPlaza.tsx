'use client';

import { useEffect, useState } from 'react';
import { Moon3DLab, type Moon3DLabProps } from './Moon3DLab';
import { preloadSofaAssets } from './SofaModel';
import { loadShellGlb } from './shellGlb';
import { sofaVariantFrom } from '@/lib/moon3d/sofaGlb';
import { summonOn } from '@/lib/moon3d/summon';

/**
 * The plaza's entry (perf audit 2026-12-22, design/spec/moon-core/PERF-NOTES.md).
 *  - The plaza's code is imported STATICALLY here (it used to be next/dynamic with ssr:false, which only asked for the chunk after the page had hydrated:
 *    on a slow phone the chunk's download began ~2.5 s late). The route's HTML now lists it with the other scripts, so it downloads in parallel.
 *  - The sofa / ring / shell models the plaza waits for before it is built start downloading as soon as this module runs, not when the plaza mounts.
 *  - Until the plaza has drawn its first frames a calm night-sky wash (no text) shows, so the screen is never an empty page.
 * The plaza itself still mounts on the client only (it reads window, the canvas and the query).
 */
if (typeof window !== 'undefined') {
  const q = new URLSearchParams(window.location.search);
  if (q.get('sofa') !== 'placeholder') void preloadSofaAssets(sofaVariantFrom(q.get('sofa')));
  if (summonOn(q.get('summon'))) void loadShellGlb();
}

type Booted = { __moon3d?: { world?: { arrival?: () => { on: boolean }; rocket?: unknown; heroInfo?: () => { kind: string; tris: number } } } };

export function Moon3DPlaza(props: Moon3DLabProps = {}) {
  const [mounted, setMounted] = useState(false);
  const [veil, setVeil] = useState<'on' | 'fading' | 'off'>('on');
  useEffect(() => { setMounted(true); }, []);
  // the veil goes once the world exists and has drawn a few frames (the world sets window.__moon3d right after it is built)
  useEffect(() => {
    let raf = 0, n = 0, t: number | undefined;
    const t0 = performance.now();
    // the Moon ARRIVAL (lib/moon3d/arrival.ts) starts when the rocket model is in: the veil waits for it (6 s at most), so the first thing seen is the rocket in the sky, not the empty plaza
    const arrivalWaits = () => { const w = (window as unknown as Booted).__moon3d?.world; return !!w?.arrival?.().on && !w.rocket && performance.now() - t0 < 6000; };
    // the unified 3D animal hero (CONSISTENCY-PLAN §9, Moon hero lane) is still loading (its kind stays 'animal' with 0 triangles until the model is in; a failed load turns it into the kit body): the veil waits for it too (6 s at most), so it never pops in
    const heroWaits = () => { const h = (window as unknown as Booted).__moon3d?.world?.heroInfo?.(); return !!h && h.kind === 'animal' && h.tris === 0 && performance.now() - t0 < 6000; };
    const tick = () => {
      if ((window as unknown as Booted).__moon3d && !arrivalWaits() && !heroWaits() && ++n >= 3) { setVeil('fading'); t = window.setTimeout(() => setVeil('off'), 700); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); if (t) window.clearTimeout(t); };
  }, []);
  return (
    <>
      {mounted && <Moon3DLab {...props} />}
      {veil !== 'off' && <div data-moon3d-veil aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 3, pointerEvents: 'none', opacity: veil === 'fading' ? 0 : 1, transition: 'opacity 600ms ease' }} className="moon3d-veil" />}
      <style>{`
        .moon3d-veil { background: radial-gradient(120% 70% at 50% 108%, #3a3f78 0%, rgba(58,63,120,0) 62%), radial-gradient(60% 40% at 30% 18%, rgba(120,130,200,.28) 0%, rgba(120,130,200,0) 70%), linear-gradient(#0d1334 0%, #1b2150 70%, #2b2f66 100%); overflow: hidden; }
        /* two soft brush bands that breathe (opacity only: nothing is re-painted, so it costs the page's main thread and a slow CPU nothing) */
        .moon3d-veil::before, .moon3d-veil::after { content: ''; position: absolute; left: -10%; width: 120%; height: 18%; border-radius: 50%; background: linear-gradient(90deg, rgba(168,176,230,0), rgba(168,176,230,.14), rgba(168,176,230,0)); animation: moon3dBrush 3.2s ease-in-out infinite alternate; }
        .moon3d-veil::before { top: 32%; transform: rotate(-3deg); }
        .moon3d-veil::after { top: 60%; transform: rotate(2deg); animation-delay: -1.6s; }
        @keyframes moon3dBrush { from { opacity: .35; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .moon3d-veil::before, .moon3d-veil::after { animation: none; } }
      `}</style>
    </>
  );
}
