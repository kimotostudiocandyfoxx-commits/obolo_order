'use client';

import { isHomePlanet, shipSceneOf, type HomePlanet } from '@obolo/shared';
import { useParams, useSearchParams } from 'next/navigation';
import { Fragment, Suspense } from 'react';
import { VinylDisc } from '@/components/player/VinylDisc';
import type { DiscCenter, DiscEffects } from '@/lib/player/vinyl';
import { LivePlanetHome } from '@/components/planetTemplate/LivePlanetHome';
import { IslandRoom } from '@/components/player/IslandRoom';
import { Theater } from '@/components/player/Theater';
import { TheaterRoom } from '@/components/player/TheaterRoom';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import { CAST_WORKS, castMercuryWorks, castWork } from '@/lib/planetTemplate/castWorks';

/**
 * /planets-preview/<planet> — the new common planet home (handoff 01 3章) with real data, for the story session to
 * compare with the prototype. Not linked from the app; the live planet screens stay as they are until each planet is
 * switched over (M-R326: lib/planetHomes.ts, off by default). ?sample=1 forces the sample cast.
 * ?island=<cast key> (client 2026-12-05): the Mercury island page of that resident, with the cast's songs as its records
 * (a preview of the layout only).
 * ?theater=<cast key> (client 2026-12-05, Mars phase 2): that resident's theater room, their film first and the other
 * residents' films as more posters (a preview of the layout only; ⏭ picks from the others).
 * ?sample=1&day=3…10 (M-R341): the cast as it is on that day of the first journey — KIMORIN⭐︎ and that day's oshi (9 on
 * day 3 … 18 on day 10; lib/planetTemplate/roster.ts). Without a day: the journey done as an Obolo Order (all of them).
 */
function Preview() {
  const params = useParams<{ planet: string }>();
  const q = useSearchParams();
  const planet: HomePlanet = isHomePlanet(params.planet ?? '') ? (params.planet as HomePlanet) : 'jupiter';
  const forced = q.get('sample') === '1';
  const d = Number(q.get('day'));
  const day = Number.isInteger(d) && d >= 3 && d <= 10 ? d : undefined;
  const island = q.get('island');
  // ?discs=1 (client 2026-12-05): the island record's centre × effect variants side by side, for the client to pick
  if (q.get('discs') === '1') return <DiscVariants />;
  const theater = q.get('theater');
  if (theater) {
    const who = CAST_WORKS.find((c) => c.key === theater) ?? CAST_WORKS[0];
    const now = new Date().toISOString();
    const own = castWork('mars', who, 'stranger', now);
    const others = CAST_WORKS.filter((c) => c.key !== who.key).map((c) => ({ id: `cast-${c.key}`, name: c.name, works: [castWork('mars', c, 'stranger', now)] }));
    const films = [own, ...others.slice(0, 4).map((o) => ({ ...o.works[0], id: `${o.works[0].id}-as-${who.key}` }))];
    // &mine=1 (client 2026-12-06): as their own マイシアター with only their first film (the empty frames for the next ones);
    // &warp=1: opened from the home through the warp, their film playing at once
    const mine = q.get('mine') === '1';
    const list = mine ? [own] : films;
    if (q.get('warp') === '1') return <Theater work={own} maker={who.name} personId={`cast-${who.key}`} more={list} mine={mine} pool={others} onBack={() => history.back()} />;
    return <TheaterRoom personId={`cast-${who.key}`} name={who.name} mine={mine} works={list} rider={marsRiderPicture(`cast-${who.key}`, own)} colour={marsColourOfWork(`cast-${who.key}`, own)} pool={others} onBack={() => history.back()} />;
  }
  if (island) {
    const who = CAST_WORKS.find((c) => c.key === island) ?? CAST_WORKS[0];
    // client 2026-12-05: their own songs (the story team's first and their further ones)
    const songs = castMercuryWorks(who, 'stranger', new Date().toISOString());
    return <IslandRoom personId={`cast-${who.key}`} name={who.name} mine={false} works={songs} onBack={() => history.back()} />;
  }
  return <LivePlanetHome planet={planet} forced={forced} sampleDay={day} hrefOf={(p) => `/planets-preview/${p}${forced ? `?sample=1${day ? `&day=${day}` : ''}` : ''}`} />;
}

/** the island record variants: a few ships (their scene's glow, a cast jacket) × centre none / spindle × effects none / themed */
function DiscVariants() {
  const ships = [
    { ship: 'g01-red', key: 'kimorin' },
    { ship: 'g12-purple', key: 'freezy' },
    { ship: 'g05-white', key: 'kaiser' },
    { ship: 'g06-pink', key: 'gari' },
  ];
  const variants: { center: DiscCenter; effects: DiscEffects; label: string }[] = [
    { center: 'none', effects: 'none', label: '中心なし・演出なし' },
    { center: 'spindle', effects: 'none', label: '金属の軸・演出なし' },
    { center: 'none', effects: 'themed', label: '中心なし・船ごとの演出' },
    { center: 'spindle', effects: 'themed', label: '金属の軸・船ごとの演出（標準）' },
  ];
  return (
    <main className="min-h-svh bg-[#070b1d] p-6 text-white" data-testid="disc-variants">
      <div className="grid gap-6" style={{ gridTemplateColumns: `140px repeat(${variants.length}, 1fr)` }}>
        <span />
        {variants.map((v) => (
          <b key={v.label} className="text-center text-sm">
            {v.label}
          </b>
        ))}
        {ships.map(({ ship, key }) => (
          <Fragment key={ship}>
            <b className="self-center text-sm">
              船 {ship}
              <br />
              {key}
            </b>
            {variants.map((v) => (
              <div key={v.label} className="flex items-center justify-center py-10">
                <VinylDisc pic={`/planets/cast/${key}/jacket-2.webp`} glow={shipSceneOf(ship).glow} playing size={180} ship={ship} center={v.center} effects={v.effects} />
              </div>
            ))}
          </Fragment>
        ))}
      </div>
    </main>
  );
}

export default function PlanetsPreviewPage() {
  return (
    <Suspense fallback={<main className="h-svh bg-[#04050d]" />}>
      <Preview />
    </Suspense>
  );
}
