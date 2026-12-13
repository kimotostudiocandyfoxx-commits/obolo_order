'use client';

/**
 * client 2026-12-13 — the painterly grade over a scene or a video: the painted-canvas texture (soft light, very faint) and a
 * gentle split tone — warm gold from the light side, deep violet in the shade — the MISAKO stills' colour. Static CSS only
 * (blend modes on two layers, nothing animates), so it is free on iPhone. strength 0–1 (default 0.6).
 */
import { BRUSH_BASE } from '@/lib/brush/atlas';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';

export function PaintGrade({ planet = 'mars', strength = 0.6, light = 'top right', zIndex = 4 }: { planet?: BrushPlanet; strength?: number; light?: 'top right' | 'top left' | 'top'; zIndex?: number }) {
  const p = brushPalette(planet);
  const s = Math.max(0, Math.min(1, strength));
  const from = light === 'top left' ? 'to bottom right' : light === 'top' ? 'to bottom' : 'to bottom left';
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex }}>
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(${from}, ${p.light} 0%, transparent 45%, transparent 55%, ${p.shade} 100%)`, mixBlendMode: 'soft-light', opacity: 0.55 * s }} />
      <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${BRUSH_BASE}/canvas.webp)`, backgroundSize: '512px 512px', mixBlendMode: 'soft-light', opacity: 0.35 * s }} />
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 45%, transparent 55%, ${p.shade} 140%)`, opacity: 0.6 * s }} />
    </div>
  );
}
