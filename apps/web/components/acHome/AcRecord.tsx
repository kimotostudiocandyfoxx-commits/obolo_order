'use client';

import { useRef, useState, type CSSProperties } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import { onScreen, type AcCover } from '@/lib/acHome/layout';
import { playSample } from '@/lib/planetTemplate/sfx';

/** the glows a tap turns the record through (Saturn's colours) */
export const RECORD_GLOWS = ['#ff9fd8', '#a9b8ff', '#8ff0e0', '#ffd27a', '#c99bff'] as const;

/**
 * Saturn's floor is the record (client 2026-12-11, the new Saturn stage): it turns slowly under everyone — light runs
 * round its grooves — and a tap on it spins it up for a moment, changing the colour of the light in its grooves (as the
 * record of before turned and took colours). Drawn over the painting as light only (screen blend), under the figures.
 */
export function AcRecord({ stage, cover, W, H }: { stage: AcStage; cover: AcCover; W: number; H: number }) {
  const rec = stage.record!;
  const [cx, cy] = onScreen(cover, stage, rec.c);
  const rx = rec.rx * stage.iw * cover.s;
  const ry = rec.ry * stage.ih * cover.s;
  const [n, setN] = useState(0);
  const [fast, setFast] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const glow = RECORD_GLOWS[n % RECORD_GLOWS.length];
  // the part of the record on the screen: from its far edge down
  const top = Math.max(0, cy - ry);
  const spin = () => {
    playSample('warp', 0.35);
    setN((v) => v + 1);
    setFast(true);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setFast(false), 1600);
  };
  return (
    <>
      <span
        className="pointer-events-none absolute block"
        style={{ left: cx - rx, top: cy - ry, width: rx * 2, height: ry * 2, zIndex: 1, mixBlendMode: 'screen', WebkitMaskImage: 'radial-gradient(closest-side, #000 92%, transparent 100%)', maskImage: 'radial-gradient(closest-side, #000 92%, transparent 100%)' }}
        data-testid="ac-record"
        data-glow={glow}
      >
        <span
          className={`ac-spin absolute inset-0 block rounded-full`}
          style={{
            animationDuration: fast ? '0.7s' : '14s',
            background: `conic-gradient(from 0deg, transparent 0deg, ${glow}66 18deg, transparent 40deg, transparent 150deg, ${glow}44 170deg, transparent 195deg, transparent 290deg, #ffffff40 305deg, transparent 320deg)`,
            WebkitMaskImage: 'repeating-radial-gradient(closest-side, #000 0 1.2%, transparent 1.2% 2.6%)',
            maskImage: 'repeating-radial-gradient(closest-side, #000 0 1.2%, transparent 1.2% 2.6%)',
            transition: 'background .6s',
          } as CSSProperties}
        />
      </span>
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
