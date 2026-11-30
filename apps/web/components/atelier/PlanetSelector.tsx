'use client';

import type { HomePlanet } from '@obolo/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PlanetSphere } from '@/components/PlanetSphere';
import { useAuth } from '@/lib/auth';
import { visitedPlanets } from '@/lib/moon/visited';
import { templateConfig } from '@/lib/planetTemplate/config';

const ITEM = 52;

/**
 * M-R366 (story 094b8a43): the band at the top of the Moon home to choose where to go — the Moon under the cursor (you
 * are here), the planets visited so far beside it (lib/moon/visited: Moon and Saturn at the end of day 3, one more each
 * day). Slide it sideways to bring a planet under the cursor; a tap on a planet (or on the one under the cursor) opens
 * its home — the time there counts toward the day's 88 minutes as on every planet (SYS-S001).
 */
export function PlanetSelector() {
  const { me } = useAuth();
  const router = useRouter();
  const planets = visitedPlanets(me?.journeyDay ?? 0);
  const items: ('moon' | HomePlanet)[] = ['moon', ...planets];
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const on = () => setAt(Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / ITEM))));
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [items.length]);
  if (!planets.length) return null;
  const go = (k: number) => {
    const p = items[k];
    if (p === 'moon') return row.current?.scrollTo({ left: 0, behavior: 'smooth' });
    router.push(`/${p}`);
  };
  const cur = items[at];
  return (
    <div className="relative mb-1.5 w-[min(78vw,300px)]" data-testid="planet-selector" data-at={cur}>
      {/* the cursor: a thin ring of light in the middle (the Moon under it first) */}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-[2px] z-[2] h-[44px] w-[44px] -translate-x-1/2 rounded-full border border-[#fff1c8]/90 shadow-[0_0_14px_rgba(255,226,160,.8),inset_0_0_8px_rgba(255,226,160,.4)]" />
      <div
        ref={row}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        style={{ paddingLeft: `calc(50% - ${ITEM / 2}px)`, paddingRight: `calc(50% - ${ITEM / 2}px)`, maskImage: 'linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)' }}
      >
        {items.map((p, k) => {
          const name = p === 'moon' ? '月' : templateConfig(p).name;
          return (
            <button key={p} type="button" onClick={() => go(k)} className="flex shrink-0 snap-center flex-col items-center" style={{ width: ITEM }} aria-label={p === 'moon' ? '月（いまいる所）' : `${name}へ`} aria-current={p === 'moon'} data-testid={`planet-selector-${p}`}>
              <span className={`grid h-[48px] w-[48px] place-items-center transition ${k === at ? 'scale-100 opacity-100' : 'scale-[0.78] opacity-60'}`}>
                {p === 'moon' ? (
                  <PlanetSphere id="moon" size={34} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={templateConfig(p).icon} alt="" className="h-[38px] w-[38px] object-contain" draggable={false} />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-0.5 text-center text-[11px] font-bold tracking-[0.2em] text-[#f4f1ff]/85 [text-shadow:0_1px_6px_#000]" data-testid="planet-selector-label">
        {cur === 'moon' ? '月' : (
          <button type="button" onClick={() => go(at)} className="rounded-full border border-amber-200/60 bg-amber-200/15 px-3 py-0.5 text-amber-50">
            {templateConfig(cur).name}へ ›
          </button>
        )}
      </p>
    </div>
  );
}
