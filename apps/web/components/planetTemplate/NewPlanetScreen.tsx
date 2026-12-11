'use client';

import type { HomePlanet } from '@obolo/shared';
import type { ReactNode } from 'react';
import { DemoBanner } from '@/components/DemoBanner';
import { PlanetGate } from '@/components/PlanetLock';
import { PlanetShell } from '@/components/PlanetShell';
import { RequireAuth } from '@/components/RequireAuth';
import { FirstVisitStory } from '@/components/story/FirstVisitStory';
import { LivePlanetHome } from './LivePlanetHome';

/**
 * M-R326: a live planet route showing the new common home in place of the planet's screen of before (only when
 * lib/planetHomes.ts says so: off by default). The frame around it is the route's own of before — the same header,
 * the same sign-in wall (`auth`) and the same journey lock (`gate`: the planet's name on the lock) — so who may come
 * in, and when, does not change with the screen. Pluto has no header of its own yet (it is not in the planet list).
 */
export function NewPlanetScreen({ planet, auth = false, gate }: { planet: HomePlanet; auth?: boolean; gate?: string }) {
  // M-R419 (story 2026-12-08): no daily 88 minutes any more — a planet is open as long as the member likes
  const live = <LivePlanetHome planet={planet} emptyAsSample={false} hrefOf={(p) => `/${p}`} className="relative h-full w-full overflow-hidden bg-[#04050d]" />;
  // M-R460: an Obolo Order's first visit to Pluto / Neptune / Uranus plays that planet's own scenes once, over the home
  const home =
    planet === 'pluto' || planet === 'neptune' || planet === 'uranus' ? (
      <>
        {live}
        <FirstVisitStory planet={planet} />
      </>
    ) : (
      live
    );
  const wall = (x: ReactNode) => (auth ? <RequireAuth>{x}</RequireAuth> : x);
  const lock = (x: ReactNode) =>
    gate ? (
      <PlanetGate planet={planet} name={gate}>
        {x}
      </PlanetGate>
    ) : (
      x
    );
  // Pluto is not in the planet list: the same wall and journey lock (day 8, M-R341), full height (client 2026-12-11:
  // no planet has a top bar now — every home is the full screen)
  if (planet === 'pluto') return wall(lock(<div className="h-svh">{home}</div>));
  return (
    <PlanetShell id={planet} bare live>
      <DemoBanner />
      {wall(lock(<div className="h-svh">{home}</div>))}
    </PlanetShell>
  );
}
