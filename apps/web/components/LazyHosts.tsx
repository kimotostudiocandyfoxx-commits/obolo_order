'use client';

import dynamic from 'next/dynamic';

/**
 * Root-layout hosts that are not needed for the first paint: their code is fetched after the page is up (perf audit 2026-12-22: ~0.3 MB of the layout's JS).
 * Each one only reacts to the account, the clock or the address, never to a synchronous event, so mounting a moment later changes nothing for the user.
 */
export const TesterBar = dynamic(() => import('./TesterBar').then((m) => m.TesterBar), { ssr: false });
export const NewPlanetClock = dynamic(() => import('./onboarding/NewPlanetClock').then((m) => m.NewPlanetClock), { ssr: false });
export const HalfClock = dynamic(() => import('./half/HalfClock').then((m) => m.HalfClock), { ssr: false });
export const FpsMeter = dynamic(() => import('./player/stage/FpsMeter').then((m) => m.FpsMeter), { ssr: false });
export const InAppGuide = dynamic(() => import('./InAppGuide').then((m) => m.InAppGuide), { ssr: false });
