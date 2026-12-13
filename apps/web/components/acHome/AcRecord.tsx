'use client';

import { useState } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import { onScreen, type AcCover } from '@/lib/acHome/layout';
import { playSample } from '@/lib/planetTemplate/sfx';

/** the glows a tap turns the record through (Saturn's colours) */
export const RECORD_GLOWS = ['#ff9fd8', '#a9b8ff', '#8ff0e0', '#ffd27a', '#c99bff'] as const;

/**
 * Saturn's floor is the record (client 2026-12-11, the new Saturn stage). Since 2026-12-13 no light runs on it (the client: the ring of light is not needed); earlier: light ran
 * round its grooves — and a tap on it spins it up for a moment, changing the colour of the light in its grooves (as the
 * record of before turned and took colours). Drawn over the painting as light only (screen blend), under the figures.
 */
export function AcRecord({ stage, cover, W, H }: { stage: AcStage; cover: AcCover; W: number; H: number }) {
  const rec = stage.record!;
  const [, cy] = onScreen(cover, stage, rec.c);
  const ry = rec.ry * stage.ih * cover.s;
  const [n, setN] = useState(0);
  const glow = RECORD_GLOWS[n % RECORD_GLOWS.length];
  // the part of the record on the screen: from its far edge down
  const top = Math.max(0, cy - ry);
  const spin = () => {
    playSample('warp', 0.35);
    setN((v) => v + 1);
  };
  return (
    <>
      {/* client 2026-12-13 (土星の床に時々出る光の輪はいらない): no light runs round the grooves any more; the record
          keeps only its tap (the sound) */}
      <span className="hidden" data-testid="ac-record" data-glow={glow} />
      {/* the tap: the record's floor in view (under the figures and the things, which take their own taps) */}
      <button
        type="button"
        aria-label="レコードを回す"
        className="absolute"
        style={{ left: 0, top, width: W, height: Math.max(0, H - top), zIndex: 1 }}
        onClick={spin}
        data-testid="ac-record-spin"
      />
    </>
  );
}
