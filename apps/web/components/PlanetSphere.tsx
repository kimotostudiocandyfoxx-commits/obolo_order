import { PLANETS, type HomeMapPlace } from '@obolo/shared';
import type { CSSProperties } from 'react';

/**
 * Pluto has no registry entry (`PlanetId`), so its sphere's colours live here: the lavender of its icon in the new
 * home and planet switcher (`/planets/icon-pluto.webp`), with that icon's pale open book (`.planet-pluto` in globals.css; owner 2026-12-22: a book, no longer a heart).
 */
const PLUTO_COLORS: [string, string] = ['#e2d9ff', '#6e5bc8'];

/** CSS-rendered planet (no image assets → nothing to load, crisp at any size). */
export function PlanetSphere({ id, size, className = '' }: { id: HomeMapPlace; size: number | string; className?: string }) {
  const p = id === 'pluto' ? { colors: PLUTO_COLORS, ring: false } : PLANETS[id];
  const style = {
    width: size,
    height: size,
    fontSize: typeof size === 'number' ? size / 6 : undefined,
    '--c1': p.colors[0],
    '--c2': p.colors[1],
  } as CSSProperties;
  return (
    <span className={`planet planet-${id} inline-block shrink-0 ${className}`} style={style} aria-hidden>
      {p.ring && <span className="planet-ring" />}
    </span>
  );
}
