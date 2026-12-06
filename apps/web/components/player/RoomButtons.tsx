'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { ROOM_ICON, roomLabel, roomsToShow, type RoomPlanet, ROOM_PLANETS } from '@/lib/player/rooms';
import { IslandRoom } from './IslandRoom';
import { MyPlaceButton } from './MyPlaceButton';
import { MyTheaterButton } from './MyTheaterButton';
import { PillGlyph } from './controls/GlowPill';

function IslandButton({ personId, name, mine, works, className }: { personId: string; name: string; mine: boolean; works: readonly HomeWork[]; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        data-testid="my-island"
      >
        <PillGlyph kind={ROOM_ICON.mercury} size={15} />
        <span>{roomLabel('mercury', name, mine)}</span>
      </button>
      {open && <IslandRoom personId={personId} name={name} mine={mine} works={works} onBack={() => setOpen(false)} />}
    </>
  );
}

/** client 2026-12-06: one line each (no 〔えびすけのラジオ / 局〕), a drawn icon before the words; the row scrolls sideways */
const PILL = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-black';
const BTN: Record<RoomPlanet, string> = {
  mercury: `${PILL} border-cyan-300/60 bg-cyan-500/20 text-cyan-100`,
  mars: `${PILL} border-pink-300/60 bg-pink-500/20 text-pink-100`,
  venus: `${PILL} border-amber-300/60 bg-amber-500/20 text-amber-100`,
  pluto: `${PILL} border-sky-300/60 bg-sky-500/20 text-sky-100`,
  neptune: `${PILL} border-teal-300/60 bg-teal-500/20 text-teal-100`,
  jupiter: `${PILL} border-yellow-300/60 bg-yellow-500/20 text-yellow-100`,
  uranus: `${PILL} border-cyan-300/60 bg-fuchsia-500/20 text-cyan-50`,
};

/**
 * M-R412 追記・追記2・追記3: a profile's room buttons, in the trip's order (Mercury → Mars → Venus → Pluto → Neptune),
 * each only once that person has a work of its kind. `known`: the works a home's profile already has for its planet
 * (the other planets are loaded: GET /planet-home/<planet>/person/:id).
 */
export function RoomButtons({ personId, name, mine = false, known, className = '', exclude = [] }: { personId: string; name: string; mine?: boolean; known?: { planet: string; works: readonly HomeWork[] }; className?: string; /** rooms not to offer here (the island page leaves out its own island) */ exclude?: readonly RoomPlanet[] }) {
  const [works, setWorks] = useState<Partial<Record<RoomPlanet, readonly HomeWork[]>>>(() =>
    known && (ROOM_PLANETS as readonly string[]).includes(known.planet) ? { [known.planet as RoomPlanet]: known.works } : {},
  );
  useEffect(() => {
    let live = true;
    for (const p of ROOM_PLANETS) {
      if (known?.planet === p || exclude.includes(p)) continue;
      getApi()
        .planetPerson(p, personId)
        .then((v) => live && setWorks((w) => ({ ...w, [p]: v.works })))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [personId, known?.planet]);
  const shown = roomsToShow(Object.fromEntries(Object.entries(works).map(([k, v]) => [k, v?.length ?? 0])) as Partial<Record<RoomPlanet, number>>).filter((p) => !exclude.includes(p));
  if (!shown.length) return null;
  return (
    <div className={className || 'flex flex-wrap items-center gap-2'} data-testid="room-buttons">
      {shown.map((p) =>
        p === 'mercury' ? (
          <IslandButton key={p} personId={personId} name={name} mine={mine} works={works.mercury ?? []} className={BTN.mercury} />
        ) : p === 'mars' ? (
          <MyTheaterButton key={p} personId={personId} name={name} mine={mine} works={works.mars} className={BTN.mars} />
        ) : (
          <MyPlaceButton key={p} planet={p} personId={personId} name={name} mine={mine} works={works[p]} className={BTN[p]} />
        ),
      )}
    </div>
  );
}
