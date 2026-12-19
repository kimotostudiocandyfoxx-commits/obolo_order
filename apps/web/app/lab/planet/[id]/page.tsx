'use client';

import dynamic from 'next/dynamic';
import { use, useState } from 'react';
import { setCurrentPlanet } from '@/lib/planet/current';
import { PLANET_IDS, PLANETS, isPlanetId } from '@/lib/planet/planets';
import { exploreOn } from '@/lib/planet/current';

/**
 * /lab/planet/<id>: the plaza (the Jupiter meadow template: My-○○ in the centre, the oshi-○○ ring, the sky, islands, the rooms, Showtime)
 * in that planet's config (lib/planet/planets.ts, PlanetKit). Planets without their own art yet borrow Jupiter's with a placeholder look
 * (their frame theme, Bati / member form, ground and sky-disc tint, names). Same lab flags as /lab/trip-jupiter?world=meadow
 * (?sky=off, ?start=sky|interior|showtime|oshitree, ?debug=1 ...). /lab/trip-jupiter keeps working (it is Jupiter).
 */
const MeadowLab = dynamic(() => import('@/components/meadow/MeadowLab').then((m) => m.MeadowLab), { ssr: false });
const SkyLab = dynamic(() => import('@/components/sky/SkyLab').then((m) => m.SkyLab), { ssr: false });

export default function PlanetLabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // set before the scenes mount (they read the current planet at init)
  const [cfg] = useState(() => setCurrentPlanet(id));
  // a planet without its exploration scene yet (world.explore false: Mercury) mounts the plaza alone, so nothing leads into Jupiter's sky
  const [sky] = useState(() => exploreOn() && (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('sky') !== 'off'));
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
    <div data-planet={cfg.id} style={{ position: 'fixed', inset: 0 }}>
      {sky ? <SkyLab /> : <MeadowLab />}
      {cfg.world.placeholder && (
        <div data-planet-placeholder style={{ position: 'fixed', left: '50%', bottom: 'max(10px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 80, pointerEvents: 'none', background: 'rgba(255,246,222,0.92)', color: '#6b4a2e', border: '2px dashed #6b4a2e55', borderRadius: 999, padding: '5px 12px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', fontFamily: '"M PLUS Rounded 1c", system-ui, sans-serif' }}>
          {cfg.nameJa}（仮）{cfg.home.name}・{cfg.home.oshiName}・{cfg.kindJa}
        </div>
      )}
    </div>
  );
}
