'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { SKY_TINT, skyTimeOf, type SkyEvent } from '@/lib/talk/director';

/**
 * client 2026-12-09 — the Moon's sky over a talk (phase 1 of the chat quality push): the viewer's own time of day tints
 * it (dawn, day, dusk, night, midnight), and the 演出ディレクター's events play across it — shooting stars on joy, an
 * aurora on love and thanks, slow falling motes on sadness, confetti on a celebration, a shimmer of sparkles on magic.
 * Behind the people, never over the words. Transforms and opacity only; the light version draws fewer pieces;
 * reduced motion keeps only the tint.
 */
export function SkyFx({ event, reduced, lite }: { event: { kind: SkyEvent; key: string | number } | null; reduced?: boolean; lite?: boolean }) {
  const [time, setTime] = useState(() => skyTimeOf());
  useEffect(() => {
    const t = window.setInterval(() => setTime(skyTimeOf()), 5 * 60_000);
    return () => window.clearInterval(t);
  }, []);
  const tint = SKY_TINT[time];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" data-sky-time={time} data-testid="sky-fx">
      <style href="sky-fx" precedence="default">
        {SKY_CSS}
      </style>
      {/* client 2026-12-10: the tint fades in from nothing at the stage's top (it began at full strength there: a hard
          straight line across the Moon's sky under the talk at dawn, dusk and midnight) */}
      <div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, transparent, ${tint.top} 24%, ${tint.bottom} 62%, transparent)` }} />
      {event && !reduced && <SkyEventLayer key={event.key} kind={event.kind} lite={!!lite} />}
    </div>
  );
}

function SkyEventLayer({ kind, lite }: { kind: SkyEvent; lite: boolean }) {
  const n = lite ? 0.5 : 1;
  const rand = useMemo(() => {
    let s = 7;
    return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  }, []);
  if (kind === 'shooting')
    return (
      <>
        {Array.from({ length: Math.round(4 * n) || 2 }, (_, k) => (
          <span key={k} className="skyShoot" style={{ top: `${6 + rand() * 30}%`, left: `${30 + rand() * 60}%`, animationDelay: `${k * 0.35 + rand() * 0.2}s` } as CSSProperties} />
        ))}
      </>
    );
  if (kind === 'aurora')
    return (
      <>
        <span className="skyAurora" style={{ background: 'linear-gradient(100deg, transparent 10%, rgba(120,255,200,.32) 30%, rgba(160,140,255,.30) 55%, rgba(255,150,210,.24) 75%, transparent 92%)' }} />
        {!lite && <span className="skyAurora skyAurora2" style={{ background: 'linear-gradient(80deg, transparent 15%, rgba(140,200,255,.24) 40%, rgba(255,200,240,.2) 65%, transparent 90%)' }} />}
      </>
    );
  if (kind === 'drizzle')
    return (
      <>
        {Array.from({ length: Math.round(26 * n) }, (_, k) => (
          <span key={k} className="skyDrop" style={{ left: `${rand() * 100}%`, animationDelay: `${rand() * 1.6}s`, animationDuration: `${2.2 + rand() * 1.4}s`, opacity: 0.35 + rand() * 0.4 } as CSSProperties} />
        ))}
      </>
    );
  if (kind === 'confetti') {
    const colours = ['#ffd36e', '#ff8fb8', '#8fd6ff', '#b7f39a', '#c9a7ff'];
    return (
      <>
        {Array.from({ length: Math.round(34 * n) }, (_, k) => (
          <span
            key={k}
            className="skyConf"
            style={{ left: `${rand() * 100}%`, background: colours[k % colours.length], animationDelay: `${rand() * 0.6}s`, animationDuration: `${1.9 + rand() * 1.2}s`, ['--sx' as string]: `${(rand() * 2 - 1) * 60}px`, ['--rot' as string]: `${rand() * 720}deg`, width: `${6 + rand() * 5}px`, height: `${9 + rand() * 6}px` } as CSSProperties}
          />
        ))}
      </>
    );
  }
  return (
    <>
      {Array.from({ length: Math.round(18 * n) }, (_, k) => (
        <span key={k} className="skySpark" style={{ left: `${rand() * 100}%`, top: `${rand() * 55}%`, animationDelay: `${rand() * 1.4}s` } as CSSProperties} />
      ))}
    </>
  );
}

const SKY_CSS = `
.skyShoot { position: absolute; width: 140px; height: 2px; border-radius: 2px; background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,250,230,.95)); transform: rotate(-24deg); opacity: 0; animation: skyShoot 1.1s ease-out both; filter: drop-shadow(0 0 6px rgba(255,240,200,.9)); }
@keyframes skyShoot { 0% { opacity: 0; translate: 80px -36px; } 15% { opacity: 1; } 100% { opacity: 0; translate: -220px 100px; } }
.skyAurora { position: absolute; left: -20%; right: -20%; top: 2%; height: 42%; filter: blur(22px); opacity: 0; animation: skyAurora 5.5s ease-in-out both; transform-origin: 50% 0; }
.skyAurora2 { top: 10%; animation-delay: .6s; }
@keyframes skyAurora { 0% { opacity: 0; transform: skewX(-8deg) scaleY(.7); } 25% { opacity: 1; } 60% { opacity: .85; transform: skewX(6deg) scaleY(1.05); } 100% { opacity: 0; transform: skewX(-4deg) scaleY(.9); } }
.skyDrop { position: absolute; top: -6%; width: 2px; height: 14px; border-radius: 2px; background: linear-gradient(rgba(170,190,255,0), rgba(190,210,255,.9)); animation: skyDrop 2.6s linear both; }
@keyframes skyDrop { from { translate: 0 0; } to { translate: -18px 70vh; opacity: 0; } }
.skyConf { position: absolute; top: -4%; border-radius: 2px; opacity: 0; animation: skyConf 2.4s cubic-bezier(.3,.7,.5,1) both; }
@keyframes skyConf { 0% { opacity: 1; transform: translate(0, 0) rotate(0); } 100% { opacity: 0; transform: translate(var(--sx), 62vh) rotate(var(--rot)); } }
.skySpark { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: #fff; box-shadow: 0 0 10px 3px rgba(200,220,255,.9); opacity: 0; animation: skySpark 1.6s ease-in-out both 2; }
@keyframes skySpark { 0%, 100% { opacity: 0; transform: scale(.2); } 50% { opacity: 1; transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .skyShoot, .skyAurora, .skyDrop, .skyConf, .skySpark { animation: none !important; opacity: 0 !important; } }
`;
