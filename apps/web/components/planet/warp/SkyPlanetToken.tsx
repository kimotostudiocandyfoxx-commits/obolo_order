'use client';

import { useMemo } from 'react';
import { currentPlanet } from '@/lib/planet/current';
import { discIcon } from './discPaint';

/**
 * The sky planet as a HUD token (owner 2026-12-19, option b): shown under the map button only while the planet in the sky is hidden
 * (Jupiter's grown My Tree fills the sky at the start spot); a tap / Enter opens the same planet carousel. Icon only (the painted disc of
 * the planet hanging in this sky), the HUD's round paper style, at least 56 px, a soft fade-in (none with reduced motion), no glow.
 */
export function SkyPlanetToken({ size }: { size: number }) {
  const src = useMemo(() => discIcon(currentPlanet().world.skyDisc.planet, Math.round(size * 1.5)), [size]);
  return (
    <button
      aria-label="惑星"
      data-sky-planet-token
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => window.dispatchEvent(new CustomEvent('planet:skyTap'))}
      // a focused token (mouse users, screen readers): Enter / Space open it here, before the meadow's own key ring sees them
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), e.stopPropagation(), window.dispatchEvent(new CustomEvent('planet:skyTap'))); }}
      style={{ width: size, height: size, borderRadius: 999, padding: 5, background: '#fff6de', border: '2px solid #6b4a2e22', boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', alignSelf: 'flex-end', animation: 'spt-in .35s ease-out both' }}
    >
      <style>{'@keyframes spt-in{from{opacity:0;transform:scale(.8)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-sky-planet-token]{animation:none!important}}'}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block' }} />
    </button>
  );
}
