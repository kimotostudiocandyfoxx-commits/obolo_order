'use client';

/**
 * client 2026-12-13 (月にちょっと筆っぽい要素を): a few tiny brush motes and glints drifting slowly over a home's painting
 * (the brush library's tinted sprites, the planet's palette — moon: silver, pale violet, a little gold), so the white
 * temple stays clean and the brush mood comes on top. Under the figures and every bar (z 1, no pointer events); the
 * brush field sleeps under reduced motion (no motes), so nothing moves then.
 */
import { useEffect } from 'react';
import { BrushLayer, useBrush } from '@/components/brush';
import type { AcStage } from '@/lib/acHome/stages';

export function AcStageMotes({ motes }: { motes: NonNullable<AcStage['motes']> }) {
  const brush = useBrush();
  useEffect(() => {
    // a moment after the painting shows, so the first motes do not all start at once
    const t = window.setTimeout(() => brush.motes({ dir: motes.dir, rate: motes.rate, speed: motes.speed }), 600);
    return () => {
      window.clearTimeout(t);
      brush.motes(null);
    };
  }, [brush, motes.dir, motes.rate, motes.speed]);
  return <BrushLayer ref={brush.ref} planet={motes.planet} max={40} zIndex={1} />;
}
