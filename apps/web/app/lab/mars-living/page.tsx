'use client';

/**
 * client 2026-12-13 — the Mars trip's canyon as a "living painting": the painted key frames themselves fly forward by their
 * depth maps (every pixel stays the original brush strokes), chained by brush sweeps, with paint motes and the painterly
 * grade on top. Compare with the video models (design/style-ac/vidcmp). ?seg=ms sets one painting's travel time,
 * ?still=1 stops the motion (reduced-motion look). /lab/mars-living
 */
import { useEffect, useState } from 'react';
import { BrushLayer, PaintGrade, useBrush } from '@/components/brush';
import { LivingPainting, type LivingFrame } from '@/components/player/LivingPainting';

const FRAMES: LivingFrame[] = [
  { src: '/lab/mars-living/canyon-a.webp', depth: '/lab/mars-living/canyon-a-depth.webp', vanish: [0.5, 0.39] },
  { src: '/lab/mars-living/canyon-b.webp', depth: '/lab/mars-living/canyon-b-depth.webp', vanish: [0.5, 0.41] },
  { src: '/lab/mars-living/canyon-c.webp', depth: '/lab/mars-living/canyon-c-depth.webp', vanish: [0.52, 0.45] },
];

export default function Page() {
  const brush = useBrush();
  const [seg, setSeg] = useState(9000);
  const [frames, setFrames] = useState(FRAMES);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const s = Number(q.get('seg'));
    if (s > 1000) setSeg(s);
    const only = q.get('frames');
    if (only) setFrames(FRAMES.filter((_, i) => only.includes(String(i))));
    const m = window.__livingVanish as Record<number, [number, number]> | undefined;
    if (m) setFrames((fs) => fs.map((f, i) => (m[i] ? { ...f, vanish: m[i] } : f)));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => brush.motes({ dir: Math.PI / 2 + 0.25, rate: 7, speed: 30 }), 400);
    return () => clearTimeout(t);
  }, [brush]);
  return (
    <main style={{ position: 'fixed', inset: 0, background: '#120c1c', overflow: 'hidden' }}>
      <LivingPainting frames={frames} segMs={seg} />
      <PaintGrade planet="mars" strength={0.45} zIndex={4} />
      <BrushLayer ref={brush.ref} planet="mars" zIndex={5} />
    </main>
  );
}

declare global {
  interface Window {
    __livingVanish?: Record<number, [number, number]>;
  }
}
