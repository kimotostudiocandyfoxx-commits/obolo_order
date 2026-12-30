'use client';

import dynamic from 'next/dynamic';
import { use, useState } from 'react';
import { setCurrentPlanet } from '@/lib/planet/current';
import { PLANET_IDS, PLANETS, isPlanetId } from '@/lib/planet/planets';
import { PlanetWarp } from '@/components/planet/warp/PlanetWarp';
import { exploreOn } from '@/lib/planet/current';
import { BrushArrival } from '@/components/moon3d/BrushArrival';

/**
 * /lab/planet/<id>: the plaza (the Jupiter meadow template: My-○○ in the centre, the oshi-○○ ring, the sky, islands, the rooms, Showtime)
 * in that planet's config (lib/planet/planets.ts, PlanetKit). Planets without their own art yet borrow Jupiter's with a placeholder look
 * (their frame theme, Bati / member form, ground and sky-disc tint, names). Same lab flags as /lab/trip-jupiter?world=meadow
 * (?sky=off, ?start=sky|interior|showtime|oshitree, ?debug=1 ...). /lab/trip-jupiter keeps working (it is Jupiter).
 * Tapping the planet in the sky opens the planet carousel; a warp swaps the plaza inside this page (components/planet/warp, design/spec/planet-warp.md).
 */
const MeadowLab = dynamic(() => import('@/components/meadow/MeadowLab').then((m) => m.MeadowLab), { ssr: false });
const SkyLab = dynamic(() => import('@/components/sky/SkyLab').then((m) => m.SkyLab), { ssr: false });

export default function PlanetLabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // set before the scenes mount (they read the current planet at init)
  const [cfg] = useState(() => setCurrentPlanet(id));
  // a planet without its exploration scene yet (world.explore false: Mercury) mounts the plaza alone, so nothing leads into Jupiter's sky
  // (per planet: a warp can change it, so it is read for the planet shown, not the first one)
  const [skyFlag] = useState(() => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('sky') !== 'off');
  if (!isPlanetId(id))
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui', lineHeight: 1.8 }}>
        {PLANET_IDS.map((p) => (
          <div key={p}>
            <a href={`/lab/planet/${p}`}>{PLANETS[p].nameJa} {PLANETS[p].home.name}</a>
          </div>
        ))}
      </div>
    );
  return (
    <>
    {/* the arrival half of the Moon's rocket jump (Mercury is a destination, route /lab/planet/mercury): lifts the brush cover the Moon left; does nothing without the Moon's flag */}
    <BrushArrival planet={cfg.id} />
    <PlanetWarp initial={cfg.id}>
      {(c, n) => (
        <>
          {skyFlag && exploreOn() ? <SkyLab key={n} /> : <MeadowLab key={n} />}
          {c.world.placeholder && (
            <div data-planet-placeholder style={{ position: 'fixed', left: '50%', bottom: 'max(10px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 80, pointerEvents: 'none', background: 'rgba(255,246,222,0.92)', color: '#6b4a2e', border: '2px dashed #6b4a2e55', borderRadius: 999, padding: '5px 12px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', fontFamily: '"M PLUS Rounded 1c", system-ui, sans-serif' }}>
              {c.nameJa}（仮）{c.home.name}・{c.home.oshiName}・{c.kindJa}
            </div>
          )}
        </>
      )}
    </PlanetWarp>
    </>
  );
}
