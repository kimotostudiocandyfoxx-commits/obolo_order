'use client';

import { PLANETS, type HomeMapPlace } from '@obolo/shared';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { EclipseGuide, useResident } from './onboarding/EclipseGuide';
import { useI18n } from '@/lib/i18n/client';
import { usePlanetLock } from './PlanetLock';
import { PlanetSphere } from './PlanetSphere';
import { LineIcon } from '@/components/LineIcon';
import { homeMapPlaces, MAP_EARTH, MAP_MIN_TAP_PX, MAP_ORBIT_R } from '@/lib/homeMap';

/**
 * Home map. Earth in the centre; Moon at 12 o'clock; then clockwise
 * Saturn → Jupiter → Mercury → Venus → Mars → Uranus → Neptune (client layout, 2026-10-03) → Pluto (client decision
 * 2026-11-29: nine places, every 40°). The layout is lib/homeMap.ts, in % of a square stage so it fits any portrait phone.
 */
const ORBIT_R = MAP_ORBIT_R;

export function SolarSystem() {
  const { m } = useI18n();
  return (
    <div
      className="relative mx-auto square"
      style={{ width: 'min(100vw - 24px, 100svh - 210px, 620px)', containerType: 'inline-size' } as CSSProperties}
    >
      {/* orbit ring */}
      <div
        className="absolute rounded-full border border-dashed border-sky-200/20"
        style={{ inset: `${50 - ORBIT_R}%` }}
        aria-hidden
      />
      <div
        className="absolute rounded-full"
        style={{ inset: `${50 - ORBIT_R - 6}%`, background: 'radial-gradient(circle, transparent 60%, rgba(143,216,255,0.05) 75%, transparent 80%)' }}
        aria-hidden
      />

      {/* Earth */}
      <PlanetLink id="earth" route={PLANETS.earth.route} x={50} y={50} sizePct={MAP_EARTH} label={m.planets.earth.name} big />

      {/* the nine places on the ring (Pluto too, since 2026-11-29) */}
      {homeMapPlaces().map((p) => (
        <PlanetLink key={p.id} id={p.id} route={p.route} x={p.x} y={p.y} sizePct={p.sizePct} label={m.planets[p.id].name} delay={p.delay} />
      ))}
    </div>
  );
}

function PlanetLink({
  id,
  route,
  x,
  y,
  sizePct,
  label,
  big,
  delay = 0,
}: {
  id: HomeMapPlace;
  route: string;
  x: number;
  y: number;
  sizePct: number;
  label: string;
  big?: boolean;
  delay?: number;
}) {
  // Pluto has no registry entry; its new home really works (books fly to it, the library is real): the green dot too
  const live = id === 'pluto' || PLANETS[id].demo === 'live';
  // M-R341: Pluto / Neptune / Uranus open on their day of the first journey (8 / 9 / 10), an Obolo Order or not — the
  // same rule as their pages' lock (PlanetGate) and the same look for all three while locked
  const lock = usePlanetLock(id);
  const resident = useResident();
  const [guide, setGuide] = useState(false);
  if (lock.locked) {
    // a resident pressing a locked door: the Eclipse guide (M-R124 D08-S005); nothing shows it otherwise
    return (
      <div
        role={resident ? 'button' : undefined}
        onClick={resident ? () => setGuide(true) : undefined}
        className="absolute flex flex-col items-center opacity-55 grayscale-[60%]"
        style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
        aria-label={`${label}（${lock.note}）`}
      >
        {guide && <EclipseGuide what={`${label}の扉`} onClose={() => setTimeout(() => setGuide(false))} />}
        <span className="relative flex items-center justify-center" style={{ minWidth: MAP_MIN_TAP_PX, minHeight: MAP_MIN_TAP_PX }}>
          <PlanetSphere id={id} size={`${sizePct}cqw`} />
          <span className="absolute inset-0 flex items-center justify-center" style={{ fontSize: `${sizePct * 0.4}cqw` }}>
            <LineIcon id="lock" className="h-[1em] w-[1em]" />
          </span>
        </span>
        {/* two lines, nudged inward at the screen's edges (story chat 2026-11-02: cut at the left); from 15% / 85% since the
            nine places (2026-11-29), so Uranus's label does not lean onto Mars */}
        <span
          className="mt-[1.2cqw] flex flex-col items-center whitespace-nowrap rounded-xl px-[1.6cqw] py-[0.3cqw] text-center font-bold leading-tight text-white/80"
          style={{ fontSize: 'clamp(9px, 2.6cqw, 13px)', background: 'rgba(8,11,28,0.55)', transform: x < 15 ? `translateX(${(15 - x) * 2}%)` : x > 85 ? `translateX(-${(x - 85) * 2}%)` : undefined }}
        >
          <span>{label}</span>
          <span className="text-[0.85em] font-normal text-white/65">{lock.note}</span>
        </span>
      </div>
    );
  }
  return (
    <Link
      href={route}
      className={`group absolute flex flex-col items-center ${big ? '' : 'float'}`}
      style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', animationDelay: `${delay}s` }}
      aria-label={label}
    >
      {/* at least 44px to tap, even where the sphere is smaller (the Moon, Mercury and Pluto on a 360px phone) */}
      <span
        className={`flex items-center justify-center transition-transform duration-200 group-active:scale-90 ${big ? 'earth-glow' : ''}`}
        style={{ minWidth: MAP_MIN_TAP_PX, minHeight: MAP_MIN_TAP_PX }}
      >
        <PlanetSphere id={id} size={`${sizePct}cqw`} />
      </span>
      <span
        className="mt-[1.2cqw] whitespace-nowrap rounded-full px-[1.6cqw] py-[0.3cqw] font-bold text-white/90"
        style={{ fontSize: big ? 'clamp(12px, 3.8cqw, 18px)' : 'clamp(10px, 3.1cqw, 15px)', background: 'rgba(8,11,28,0.55)' }}
      >
        {label}
        {live && <span className="ml-1 inline-block h-[1.4cqw] w-[1.4cqw] min-h-1.5 min-w-1.5 rounded-full bg-emerald-300 align-middle" />}
      </span>
    </Link>
  );
}
