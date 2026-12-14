'use client';

import { useEffect } from 'react';
import { BrushSweep } from '@/components/brush';
import type { BrushPlanet } from '@/lib/brush/palette';
import { playSe } from '@/lib/brushui/sound';

/**
 * The kit's screen change: the brush library's paint-over (components/brush/BrushSweep — hundreds of small strokes cover
 * the screen, the scene is swapped under the paint, eraser strokes lift it off) with the kit's paper-painting whoosh.
 * Use it for every change of place inside a planet (home → show, home → trip, a place's door), so all planets move the
 * same way.
 *   <InkTransition run={n} planet="mars" onCovered={() => setScene('show')} />
 */
export function InkTransition({ run, planet, ms = 1300, onCovered, onDone }: { run: number; planet: BrushPlanet; ms?: number; onCovered?: () => void; onDone?: () => void }) {
  useEffect(() => {
    if (run) playSe('transition');
  }, [run]);
  return <BrushSweep run={run} planet={planet} ms={ms} onCovered={onCovered} onDone={onDone} zIndex={60} />;
}
