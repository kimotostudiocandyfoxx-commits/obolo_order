'use client';

import type { HomeRel, HomeWork } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MyIsland, islandOmakase } from '@/components/mercury/MyIsland';
import { getApi } from '@/lib/api';
import { songQueue } from '@/lib/player/mercury';
import { radio } from '@/lib/player/radio';
import { ROOM_ICON, roomLabel, roomsToShow, type RoomPlanet, ROOM_PLANETS } from '@/lib/player/rooms';
import { MercuryRadioLayer } from './MercuryPlayer';
import { MyPlaceButton } from './MyPlaceButton';
import { MyTheaterButton } from './MyTheaterButton';

/** a song is something with sound (not a picture) — the island's records */
const isSong = (w: HomeWork) => !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

/**
 * 〔マイアイランド〕/〔〇〇のアイランド〕 (M-R412 追記3): that person's island (the island of D06-S007b, drawn in code) with
 * their songs as records on the beach; a record tapped plays in the ship player (from that song on, the person's other
 * songs after it). 〔←〕 back: the song stops.
 */
export function IslandRoom({ personId, name, mine, works, onBack }: { personId: string; name: string; mine: boolean; works: readonly HomeWork[]; onBack: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => () => radio.stop(), []);
  const songs = works.filter(isSong);
  const rel: HomeRel = mine ? 'own' : 'stranger';
  const play = (w: HomeWork) => {
    radio.start(
      songQueue([{ id: personId, name, rel, works: songs }], { work: w, maker: { id: personId, name, rel } }),
      (x) => getApi().planetSong(x.id),
    );
  };
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[400] overflow-y-auto bg-[#071226] text-white" data-testid="island-room" onPointerDown={(e) => e.stopPropagation()}>
      <img src="/planets/bg-mercury.webp" alt="" className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-70" draggable={false} />
      <div className="relative mx-auto flex min-h-full max-w-md flex-col items-center px-4 pb-24 pt-4">
        <div className="flex w-full items-center gap-2">
          <button type="button" onClick={onBack} aria-label="もどる" className="rounded-full bg-black/40 px-3 py-1.5 text-sm font-bold" data-testid="island-back">
            ← もどる
          </button>
          <b className="flex-1 truncate text-center text-base drop-shadow">{roomLabel('mercury', name, mine)}</b>
          <span className="w-16" />
        </div>
        <div className="mt-10">
          <MyIsland look={islandOmakase(personId)} records={Math.min(songs.length, 5)} width={300} />
        </div>
        <div className="mt-4 grid w-full grid-cols-3 gap-3">
          {songs.map((w) => (
            <button key={w.id} type="button" onClick={() => play(w)} className="flex flex-col items-center gap-1" data-testid="island-record">
              <span className="block h-20 w-20 overflow-hidden rounded-full shadow-[0_0_18px_rgba(120,200,255,.55)] ring-2 ring-white/30">
                {w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : <i className="block h-full w-full bg-slate-700" />}
              </span>
              <span className="line-clamp-2 text-center text-[11px] font-bold leading-tight drop-shadow">{w.title}</span>
            </button>
          ))}
        </div>
      </div>
      <MercuryRadioLayer />
    </div>,
    document.body,
  );
}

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
        {ROOM_ICON.mercury} {roomLabel('mercury', name, mine)}
      </button>
      {open && <IslandRoom personId={personId} name={name} mine={mine} works={works} onBack={() => setOpen(false)} />}
    </>
  );
}

const BTN: Record<RoomPlanet, string> = {
  mercury: 'rounded-full border border-cyan-300/60 bg-cyan-500/20 px-4 py-1.5 text-xs font-black text-cyan-100',
  mars: 'rounded-full border border-pink-300/60 bg-pink-500/20 px-4 py-1.5 text-xs font-black text-pink-100',
  venus: 'rounded-full border border-amber-300/60 bg-amber-500/20 px-4 py-1.5 text-xs font-black text-amber-100',
  pluto: 'rounded-full border border-sky-300/60 bg-sky-500/20 px-4 py-1.5 text-xs font-black text-sky-100',
  neptune: 'rounded-full border border-teal-300/60 bg-teal-500/20 px-4 py-1.5 text-xs font-black text-teal-100',
};

/**
 * M-R412 追記・追記2・追記3: a profile's room buttons, in the trip's order (Mercury → Mars → Venus → Pluto → Neptune),
 * each only once that person has a work of its kind. `known`: the works a home's profile already has for its planet
 * (the other planets are loaded: GET /planet-home/<planet>/person/:id).
 */
export function RoomButtons({ personId, name, mine = false, known, className = '' }: { personId: string; name: string; mine?: boolean; known?: { planet: string; works: readonly HomeWork[] }; className?: string }) {
  const [works, setWorks] = useState<Partial<Record<RoomPlanet, readonly HomeWork[]>>>(() =>
    known && (ROOM_PLANETS as readonly string[]).includes(known.planet) ? { [known.planet as RoomPlanet]: known.works } : {},
  );
  useEffect(() => {
    let live = true;
    for (const p of ROOM_PLANETS) {
      if (known?.planet === p) continue;
      getApi()
        .planetPerson(p, personId)
        .then((v) => live && setWorks((w) => ({ ...w, [p]: v.works })))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [personId, known?.planet]);
  const shown = roomsToShow(Object.fromEntries(Object.entries(works).map(([k, v]) => [k, v?.length ?? 0])) as Partial<Record<RoomPlanet, number>>);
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
