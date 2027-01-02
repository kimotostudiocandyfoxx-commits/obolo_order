'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPlazaProvider, othersPlazaName, plazaFromSearch, plazaNameOf, type UserPlaza } from '@/lib/planet/plazas';
import { setVisitContext, visitStart, visitStep, type CardPhase, type VisitEffects, type VisitEvent, type VisitState } from '@/lib/planet/visit';
import { stageOf } from '@/lib/meadow/treeGrowth';

/**
 * VISITING on a planet: the flow of Jupiter's plaza (lib/planet/visit.ts is the same machine), for a scene that is rebuilt by its React key.
 *   const v = usePlazaVisit('uranus');   <Scene key={v.at ?? 'me'} guest={v.guest} stage={v.stage ?? myStage} /> <PlazaVisitLayer v={v} />
 * One browser history entry per hop (back = one step back), ?plaza=<user id> in the address, a ダチのみ plaza answers with a note and nothing moves.
 */
export type PlazaVisit = {
  /** whose plaza is shown (null = mine) */ at: string | null; guest: UserPlaza | null; /** the host's growth stage, null at home */ stage: number | null;
  /** the maker's figure on a card was tapped; `keep` in the answer = keep the work on the card now, `note` = show this text */ tapMaker(userId: string, card: CardPhase): VisitEffects;
  /** おうち while visiting */ home(): void;
  /** for PlazaVisitLayer: a counter per flight, and what to do when the screen is covered */ flight: number; covered(): void; banner: { text: string; key: number } | null;
};
export function usePlazaVisit(planet: string): PlazaVisit {
  const people = getPlazaProvider(); const [vs, setVs] = useState<VisitState>(() => visitStart(typeof window === 'undefined' ? null : plazaFromSearch(window.location.search, people, planet))); const ref = useRef(vs); ref.current = vs;
  const [flight, setFlight] = useState(0); const guest = vs.at ? people.get(vs.at, planet) : null;
  const nameOf = (at: string | null) => { const g = at ? people.get(at, planet) : null; return g ? othersPlazaName(g.displayName, planet) : plazaNameOf(planet); };
  const [banner, setBanner] = useState<PlazaVisit['banner']>(() => (vs.at ? { text: nameOf(vs.at), key: 0 } : null));
  const url = (at: string | null) => { const u = new URL(window.location.href); for (const k of ['visit', 'start', 'inside', 'plaza']) u.searchParams.delete(k); if (at) u.searchParams.set('plaza', at); return u.toString(); };
  const go = useCallback((e: VisitEvent) => { const r = visitStep(ref.current, e, people, planet); if (r.s !== ref.current) { ref.current = r.s; setVs(r.s); } if (r.fx.wipe) setFlight((n) => n + 1); return r.fx; }, [planet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setVisitContext(vs.at); return () => setVisitContext(null); }, [vs.at]);
  useEffect(() => { const pop = (e: PopStateEvent) => { const s = e.state as { plaza?: string | null } | null; go({ t: 'goto', userId: s && 'plaza' in s ? s.plaza ?? null : plazaFromSearch(window.location.search, people, planet) }); }; window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop); }, [go]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    at: vs.at, guest, stage: guest ? stageOf(guest.worksCount, planet) : null, flight, banner,
    tapMaker(userId, card) { const fx = go({ t: 'tapMini', userId, card }); if (fx.wipe && ref.current.to) history.pushState({ plaza: ref.current.to }, '', url(ref.current.to)); return fx; },
    home() { const fx = go({ t: 'home' }); if (fx.wipe) history.pushState({ plaza: null }, '', url(null)); },
    covered() { if (ref.current.to === undefined) return; const at = go({ t: 'covered' }).arrive ?? null; if (url(at) !== window.location.href) history.replaceState(history.state, '', url(at)); setBanner({ text: nameOf(at), key: Date.now() }); },
  };
}
