'use client';

import { useEffect, useState, type CSSProperties } from 'react';

/**
 * Client 2026-12-11 (喋るキャラが替わるたびに、そのキャラがいて自然なアングルの背景に): a story place's plate that
 * changes angle with the speaker — the new angle fades in over the one before (a soft cut), never a hard swap.
 */
export function AcPlate({ src, className, style }: { src: string; className?: string; style?: CSSProperties }) {
  const [layers, setLayers] = useState<{ src: string; k: number }[]>([{ src, k: 0 }]);
  useEffect(() => {
    setLayers((cur) => (cur[cur.length - 1]?.src === src ? cur : [...cur.slice(-1), { src, k: (cur[cur.length - 1]?.k ?? 0) + 1 }]));
  }, [src]);
  useEffect(() => {
    if (layers.length < 2) return;
    const t = setTimeout(() => setLayers((cur) => cur.slice(-1)), 520);
    return () => clearTimeout(t);
  }, [layers]);
  return (
    <div className={className} style={{ ...style, overflow: 'hidden' }} aria-hidden>
      {layers.map((l, n) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={l.k}
          src={l.src}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={n === layers.length - 1 && layers.length > 1 ? { animation: 'acPlateIn 0.5s ease-out both' } : undefined}
        />
      ))}
      <style>{'@keyframes acPlateIn{from{opacity:0}to{opacity:1}}'}</style>
    </div>
  );
}
