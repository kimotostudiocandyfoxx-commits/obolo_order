'use client';

import type { HomePlanet } from '@obolo/shared';
import { useRef, useState } from 'react';
import { SWITCH_ORDER } from '@/lib/planetTemplate/layout';
import s from './PlanetTemplate.module.css';
import { playSe } from '@/lib/brushui/sound';

/** a slide from a side edge this far (px), mostly sideways, moves to the next planet */
export const EDGE_SWIPE_PX = 64;

/** the planet a side swipe leads to: from the right edge leftwards → the next one, from the left edge rightwards → the one before */
export function planetAfterSwipe(from: HomePlanet, side: 'left' | 'right', order: readonly HomePlanet[] = SWITCH_ORDER): HomePlanet {
  const i = order.indexOf(from);
  if (i < 0) return from;
  const n = order.length;
  return order[(i + (side === 'right' ? 1 : -1) + n) % n];
}

/**
 * 3-4 (client 2026-12-11): no name, no icon at the top — the home is only its picture, like being inside a film. Moving
 * between planets is {bati} (「木星に行きたい」), the vehicle, or this: a slide in from the left or right edge (a thin
 * strip on each side, so the members and things in the scene keep their own touches). A faint glow follows the finger.
 */
export function TopBar({ planet, onSwitch }: { planet: HomePlanet; onSwitch?: (p: HomePlanet) => void }) {
  const drag = useRef<{ x: number; y: number; id: number; side: 'left' | 'right' } | null>(null);
  const [pull, setPull] = useState<{ side: 'left' | 'right'; d: number } | null>(null);
  if (!onSwitch) return null;
  const zone = (side: 'left' | 'right') => (
    <div
      key={side}
      className={`${s.edge} ${side === 'left' ? s.edgeL : s.edgeR}`}
      aria-hidden
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, side };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // a synthetic event has no capture
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const inward = side === 'left' ? e.clientX - d.x : d.x - e.clientX;
        setPull({ side, d: Math.max(0, Math.min(1, inward / EDGE_SWIPE_PX)) });
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        setPull(null);
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const inward = side === 'left' ? dx : -dx;
        if (inward >= EDGE_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
          // stage 1 (C11): the brush kit's swipe sound as the next planet comes
          playSe('swipe');
          onSwitch(planetAfterSwipe(planet, side));
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
        setPull(null);
      }}
    />
  );
  return (
    <>
      {zone('left')}
      {zone('right')}
      {pull && pull.d > 0 && <div className={`${s.edgeGlow} ${pull.side === 'left' ? s.edgeL : s.edgeR}`} style={{ opacity: 0.35 + pull.d * 0.6, transform: `scaleX(${0.4 + pull.d * 0.8})`, transformOrigin: pull.side === 'left' ? '0 50%' : '100% 50%' }} aria-hidden />}
    </>
  );
}
