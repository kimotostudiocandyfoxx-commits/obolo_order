'use client';

import type { CSSProperties } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import type { AcCover } from '@/lib/acHome/layout';
import type { AcSkyClouds as Clouds } from '@/lib/acHome/skyClouds';

/**
 * Client 2026-12-14 (雲が動いていないので絵が止まって見える — 今ある雲を忠実に再現して背景から消し、自然な雲のように少しずつ動かす):
 * every cloud of the painting is its own sprite, cut out of the painting itself (its exact colours and shapes,
 * scripts/home-sky/build.py), over a sky plate that is the still everywhere except under the clouds, where it is the
 * clean sky. Each cloud drifts with the wind at the pace of its depth (the low far ones slowest), breathing very slightly
 * (one uniform scale — never stretched one way), and a cloud that leaves on one side comes back in off the other edge
 * (never popping up in the open sky). A sky that is all cloud (Venus) scrolls as one seamless band instead.
 *
 * At rest (and with reduced motion) it is the painting. All of it is clipped to the open sky (the plate's alpha), so the
 * clouds pass behind the planets, the towers and the leaves. Cheap: a few images moved by the compositor.
 */
export function AcSkyClouds({ stage, clouds, cover, place }: { stage: AcStage; clouds: Clouds; cover: AcCover; place: string }) {
  const w = stage.iw * cover.s;
  const h = stage.ih * cover.s;
  const base = `/ac/sky/${place}`;
  const clip = `url(${base}/plate.webp)`;
  const py = clouds.plate.y * h;
  const box: CSSProperties = {
    left: cover.x,
    top: cover.y + py,
    width: w,
    height: clouds.plate.h * h,
    zIndex: 0,
    WebkitMaskImage: clip,
    maskImage: clip,
    WebkitMaskSize: '100% 100%',
    maskSize: '100% 100%',
  };
  const band = clouds.band;
  const sidePct = band ? ((band.side / band.w) * 100).toFixed(1) : '0';
  const sides = `linear-gradient(to right,transparent 0,#000 ${sidePct}%,#000 ${100 - Number(sidePct)}%,transparent 100%)`;
  return (
    <div className="pointer-events-none absolute overflow-hidden" style={box} data-testid="ac-sky-clouds" data-ac-clouds={clouds.clouds.length + (band ? 1 : 0)}>
      <style href="ac-sky-clouds" precedence="default">
        {CSS}
      </style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${base}/plate.webp`} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      {band && (
        // its two sides melt into the still painting
        <div className="absolute overflow-hidden" style={{ left: band.x * w, top: band.y * h - py, width: band.w * w, height: band.h * h, WebkitMaskImage: sides, maskImage: sides }}>
          <div
            className="acCloudBand absolute top-0 h-full"
            style={
              {
                left: -band.period * w,
                width: (band.w + band.period) * w,
                backgroundImage: `url(${base}/c0.webp)`,
                backgroundSize: `${(band.period * w).toFixed(2)}px 100%`,
                backgroundRepeat: 'repeat-x',
                ['--d' as string]: `${(band.period * w).toFixed(2)}px`,
                animationDuration: `${(band.period / band.speed).toFixed(1)}s`,
              } as CSSProperties
            }
          />
        </div>
      )}
      {clouds.clouds.map((c) => (
        // the drift: from just off the left edge across the period (the width plus its depth's widest cloud), started
        // where the cloud is in the painting (--x0: its place at rest, used as it is with reduced motion)
        <div
          key={c.i}
          className="acCloudDrift absolute"
          style={
            {
              left: -c.w * w,
              top: c.y * h - py,
              width: c.w * w,
              height: c.h * h,
              ['--d' as string]: `${(c.period * w).toFixed(2)}px`,
              ['--x0' as string]: `${((c.x + c.w) * w).toFixed(2)}px`,
              animationDuration: `${(c.period / c.speed).toFixed(1)}s`,
              animationDelay: `${(-(c.x + c.w) / c.speed).toFixed(1)}s`,
            } as CSSProperties
          }
        >
          <div className="acCloudBreath absolute inset-0" style={{ animationDuration: `${23 + ((c.i * 7) % 13)}s`, animationDelay: `${-((c.i * 11) % 17)}s` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${base}/c${c.i}.webp`} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
          </div>
        </div>
      ))}
    </div>
  );
}

const CSS = `
@keyframes acCloudDrift { from { transform: translate3d(0,0,0); } to { transform: translate3d(var(--d),0,0); } }
.acCloudDrift, .acCloudBand { animation: acCloudDrift linear infinite; will-change: transform; }
@keyframes acCloudBreath { 0%,100% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(0,-1.5px,0) scale(1.012); } }
.acCloudBreath { animation: acCloudBreath ease-in-out infinite; transform-origin: 50% 60%; }
@media (prefers-reduced-motion: reduce) {
  .acCloudDrift, .acCloudBand, .acCloudBreath { animation: none; }
  .acCloudDrift { transform: translate3d(var(--x0),0,0); }
}
`;
