'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { currentPlanet, setCurrentPlanet } from '@/lib/planet/current';
import type { PlanetId } from '@/lib/planet/planets';
import { createMyPlace, type MyPlace, type MyPlaceOpts } from './myPlace';
import { createPushed, type Pushed } from './pushed';

/** call it FIRST in a planet's page: everything shared (words, frames, sounds, colours) then belongs to this planet. Leaving gives the default (Jupiter) back, unless the next page has already set its own */
export function usePlazaPlanet(id: PlanetId): void {
  useState(() => setCurrentPlanet(id)); // before the scenes mount: they read it at init
  useEffect(() => { setCurrentPlanet(id); return () => { if (currentPlanet().id === id) setCurrentPlanet('jupiter'); }; }, [id]);
}
/** my マイ〜 (or, with owner: false, someone's) filled from a source; null until the works have come. Re-renders on every change */
export function useMyPlace<W>(o: MyPlaceOpts<W>, load: () => Promise<readonly W[]>): MyPlace<W> | null {
  const place = useMemo(() => createMyPlace(o), [o.planet, o.owner]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ready, setReady] = useState(false);
  useEffect(() => { let on = true; setReady(false); const fill = (w: readonly W[]) => { if (!on) return; place.setWorks(w); setReady(true); }; void load().then(fill, () => fill([])); return () => { on = false; }; }, [place]); // eslint-disable-line react-hooks/exhaustive-deps
  useSyncExternalStore(place.subscribe, place.version, () => 0);
  return ready ? place : null;
}
/** the 推す list of a planet, live */
export function usePushed(planet: string, remote?: NonNullable<Parameters<typeof createPushed>[1]>['remote']): Pushed {
  const p = useMemo(() => createPushed(planet, { remote }), [planet]); // eslint-disable-line react-hooks/exhaustive-deps
  useSyncExternalStore(p.subscribe, p.list, p.list);
  return p;
}
