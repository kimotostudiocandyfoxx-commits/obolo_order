'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Root-layout hosts that are not needed for the first paint (perf audit 2026-12-22: ~0.3 MB of the layout's JS). Their code is fetched, and they mount, once the page
 * has loaded and the browser is idle (on the /lab pages, the 3D scenes, 4 s after that so the scene's own downloads go first). Each one only reacts to the account,
 * the clock or the address, never to a synchronous event, so mounting a moment later changes nothing for the user. (The hosts that answer events keep mounting at once.)
 */
function Later({ children }: { children: ReactNode }) {
  const lab = (usePathname() ?? '').startsWith('/lab/');
  const [on, setOn] = useState(false);
  useEffect(() => {
    let t: number | undefined;
    const idle = () => {
      const go = () => setOn(true);
      const run = () => { if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(go, { timeout: 2500 }); else go(); };
      if (lab) t = window.setTimeout(run, 4000); else run();
    };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
    return () => { window.removeEventListener('load', idle); if (t) window.clearTimeout(t); };
  }, [lab]);
  return on ? <>{children}</> : null;
}

const lazy = <P extends object>(load: () => Promise<React.ComponentType<P>>) => {
  const C = dynamic(load, { ssr: false });
  return function LazyHost(props: P) { return <Later><C {...props} /></Later>; };
};

export const TesterBar = lazy(() => import('./TesterBar').then((m) => m.TesterBar));
export const NewPlanetClock = lazy(() => import('./onboarding/NewPlanetClock').then((m) => m.NewPlanetClock));
export const HalfClock = lazy(() => import('./half/HalfClock').then((m) => m.HalfClock));
export const FpsMeter = lazy(() => import('./player/stage/FpsMeter').then((m) => m.FpsMeter));
export const InAppGuide = lazy(() => import('./InAppGuide').then((m) => m.InAppGuide));
export const BluenaDock = lazy(() => import('./bluena/BluenaDock').then((m) => m.BluenaDock));
