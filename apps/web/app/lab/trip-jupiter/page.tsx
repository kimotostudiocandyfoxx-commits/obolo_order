'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { exploreOn, setCurrentPlanet } from '@/lib/planet/current';
import { PlanetWarp } from '@/components/planet/warp/PlanetWarp';

/** 木星の蝶の旅 — the shared trip engine's first skin (client 2026-12-16; design/spec/trip-engine.md). three.js loads on this page only.
 * ?world=meadow: the fresh Jupiter meadow (design/spec/meadow-look.md), its own small scene */
const TripLab = dynamic(() => import('@/components/trip3d/TripLab').then((m) => m.TripLab), { ssr: false });
const MeadowLab = dynamic(() => import('@/components/meadow/MeadowLab').then((m) => m.MeadowLab), { ssr: false });
/** the sky exploration over the meadow (components/sky; ?sky=off keeps the plain meadow) */
const SkyLab = dynamic(() => import('@/components/sky/SkyLab').then((m) => m.SkyLab), { ssr: false });

export default function TripJupiterPage() {
  // this page is Jupiter (PlanetKit: /lab/planet/<id> shows the same plaza for any planet)
  useState(() => setCurrentPlanet('jupiter'));
  const [w, setW] = useState<string | null | undefined>(undefined);
  useEffect(() => setW(new URLSearchParams(window.location.search).get('world')), []);
  if (w === undefined) return null;
  // the meadow plaza with the planet warp (design/spec/planet-warp.md): tapping the sky planet warps in this page; the URL becomes
  // /lab/planet/<id> (a reload lands on that planet), and the plaza for the planet shown follows its own exploration setting
  if (w === 'meadow') {
    const skyOff = new URLSearchParams(window.location.search).get('sky') === 'off';
    return <PlanetWarp initial="jupiter">{(_c, n) => (!skyOff && exploreOn() ? <SkyLab key={n} /> : <MeadowLab key={n} />)}</PlanetWarp>;
  }
  return <TripLab />;
}
