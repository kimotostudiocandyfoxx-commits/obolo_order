'use client';

import type { CSSProperties } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import type { AcCover } from '@/lib/acHome/layout';
import type { AcSkyClouds as Clouds } from '@/lib/acHome/skyClouds';

/**
 * Client 2026-12-13 (空の雲が本当に流れるように — 今は空がその場でにじむだけ): the painting's own clouds, cut out as layers
 * (scripts/home-sky/build.py), move slowly over a clean sky plate, each depth at its own pace (the low far ones slowest),
 * breathing very slightly. The whole is clipped to the open sky (the plate's alpha): the clouds pass behind the planets,
 * the towers and the trees. At rest it is the painting exactly; reduced motion: still.
 *
 * Client 2026-12-14 (2〜3分たつと雲のゴーストが出る — mostly Venus, Uranus): the layers used to wrap round endlessly, so after
 * a couple of minutes the strips' far parts — filled past the open sky when they were cut (stretched and mirrored paint,
 * a piece of a pillar) and the cross-faded joins — drifted into the sky as see-through ghosts. Now each layer sways
 * slowly to and fro instead (a long ease, a few tens of px, its own period), so only the clouds that were in the sky
 * ever show there.
 */
export function AcSkyClouds({ stage, clouds, cover, place }: { stage: AcStage; clouds: Clouds; cover: AcCover; place: string }) {
  const w = stage.iw * cover.s;
  const h = stage.ih * cover.s;
  const base = `/ac/sky/${place}`;
  const clip = `url(${base}/plate.webp)`;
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
        // the sway: a few seconds' worth of the layer's old drift each way (painting px → screen px), one slow cycle
        const amp = Math.min(18, l.speed * 1024 * 4) * cover.s;
        const seconds = 96 + l.k * 31;
        return (
          <div
            key={l.k}
            className="absolute"
            style={{ left: 0, top: (l.y - clouds.plate.y) * h, width: w, height: l.h * h }}
          >
            <div className="acCloudBreath absolute inset-0" style={{ animationDuration: `${17 + l.k * 6}s`, animationDelay: `${-l.k * 5}s` }}>
              <div className="acCloudSway absolute inset-0" style={{ ['--a' as string]: `${amp.toFixed(1)}px`, animationDuration: `${seconds}s`, animationDelay: `${-l.k * 23}s` } as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${base}/c${l.k}.webp`} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CSS = `
@keyframes acCloudSway { 0%,100% { transform: translate3d(calc(-1 * var(--a)),0,0); } 50% { transform: translate3d(var(--a),0,0); } }
.acCloudSway { animation: acCloudSway ease-in-out infinite; will-change: transform; }
@keyframes acCloudBreath { 0%,100% { transform: scale(1,1); } 50% { transform: scale(1.012,1.028); } }
.acCloudBreath { animation: acCloudBreath ease-in-out infinite; transform-origin: 50% 70%; }
@media (prefers-reduced-motion: reduce) { .acCloudSway, .acCloudBreath { animation: none; } }
`;
