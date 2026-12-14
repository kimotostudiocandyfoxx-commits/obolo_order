'use client';

import type { CSSProperties } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import type { AcCover } from '@/lib/acHome/layout';
import type { AcSkyClouds as Clouds } from '@/lib/acHome/skyClouds';

/**
 * Client 2026-12-13 (空の雲が本当に流れるように — 今は空がその場でにじむだけ): the painting's own clouds, cut out as layers
 * (scripts/home-sky/build.py), drift slowly sideways over a clean sky plate, each depth at its own pace (the low far ones
 * slowest), breathing very slightly. Each layer is a full-width strip whose two ends cross-fade, laid three times side by side,
 * so it wraps with no seam. The whole is clipped to the open sky (the plate's alpha): the clouds pass behind the planets,
 * the towers and the trees. At rest it is the painting exactly; reduced motion: still.
 */
export function AcSkyClouds({ stage, clouds, cover, place }: { stage: AcStage; clouds: Clouds; cover: AcCover; place: string }) {
  const w = stage.iw * cover.s;
  const h = stage.ih * cover.s;
  const base = `/ac/sky/${place}`;
  const clip = `url(${base}/plate.webp)`;
  // the period of a strip: its width less the cross-faded end
  const period = w * (1 - clouds.feather);
  const box: CSSProperties = {
    left: cover.x,
    top: cover.y + clouds.plate.y * h,
    width: w,
    height: clouds.plate.h * h,
    zIndex: 0,
    WebkitMaskImage: clip,
    maskImage: clip,
    WebkitMaskSize: '100% 100%',
    maskSize: '100% 100%',
  };
  return (
    <div className="pointer-events-none absolute overflow-hidden" style={box} data-testid="ac-sky-clouds">
      <style href="ac-sky-clouds" precedence="default">
        {CSS}
      </style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${base}/plate.webp`} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      {clouds.layers.map((l) => {
        const seconds = 1 / l.speed / (stage.iw / 1024) * (1 - clouds.feather);
        return (
          <div
            key={l.k}
            className="absolute"
            style={{ left: 0, top: (l.y - clouds.plate.y) * h, width: w, height: l.h * h }}
          >
            <div className="acCloudBreath absolute inset-0" style={{ animationDuration: `${17 + l.k * 6}s`, animationDelay: `${-l.k * 5}s` }}>
              <div className="acCloudDrift absolute inset-y-0" style={{ left: -period, width: w + 2 * period, ['--p' as string]: `${period}px`, animationDuration: `${seconds}s` } as CSSProperties}>
                {[0, 1, 2].map((j) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={j} src={`${base}/c${l.k}.webp`} alt="" className="absolute top-0 h-full" style={{ left: j * period, width: w }} draggable={false} />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CSS = `
@keyframes acCloudDrift { from { transform: translate3d(0,0,0); } to { transform: translate3d(var(--p),0,0); } }
.acCloudDrift { animation: acCloudDrift linear infinite; will-change: transform; }
@keyframes acCloudBreath { 0%,100% { transform: scale(1,1); } 50% { transform: scale(1.012,1.028); } }
.acCloudBreath { animation: acCloudBreath ease-in-out infinite; transform-origin: 50% 70%; }
@media (prefers-reduced-motion: reduce) { .acCloudDrift, .acCloudBreath { animation: none; } }
`;
