'use client';

import { marsColourHex, type HomeWork, type RoomTypePlanet } from '@obolo/shared';
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { areaOnScreen, planetRoomBox, type PersonRoom } from '@/lib/player/planetRooms';
import { CoverCard } from '@/components/player/NeptuneArcade';
import { coverOf, coverTemplate } from '@/lib/player/neptuneArcade';
import { emptyOf } from '@/lib/player/emptyState';

/** a work's picture for the room's display (a jacket, a cover, an artwork, the goods' art) */
const picOfWork = (w: HomeWork | null | undefined) => (w ? w.thumbUrl || (w.kind === 'jupiter_post' ? w.url : null) : null);

/** the element's size, kept up to date */
export function useElementSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth || 390, h: el.clientHeight || 844 });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** where the profile's shelf goes in a room: upright under the display, sideways in the panel right of the room */
export function roomShelfStyle(planet: RoomTypePlanet, room: PersonRoom, size: { w: number; h: number }): CSSProperties | undefined {
  if (planet === 'saturn' || !room.area) return undefined;
  const box = planetRoomBox(planet, size.w, size.h);
  if (size.w > size.h) return { left: Math.round(box.left + box.width + 8) };
  const a = areaOnScreen(room.area, box);
  return { top: `max(calc(92px + env(safe-area-inset-top, 0px)), ${Math.round(a.top + a.height + 10)}px)` };
}

/**
 * Client 2026-12-06: the person's room behind their profile — one of the planet's 6 room types in their member colour
 * (lib/player/planetRooms.ts). Their newest work sits right in the room's display (a tap opens it); sideways the room
 * stands large on the left over a blurred copy of itself. Saturn's has no display: the kororins hop on its record floor.
 */
export function ProfileRoom({ planet, room, size, work, onOpen, mine = false }: { planet: RoomTypePlanet; room: PersonRoom; size: { w: number; h: number }; work: HomeWork | null; onOpen: (w: HomeWork) => void; /** your own room: its empty display says your work will hang here */ mine?: boolean }) {
  const box = planetRoomBox(planet, size.w, size.h, room.floor);
  const pic = picOfWork(work);
  const c = memberColourOfWork(work);
  const glow = c ? marsColourHex(c) : '#ffffff';
  const a = room.area ? areaOnScreen(room.area, box) : null;
  const book = planet === 'pluto';
  const goods = planet === 'uranus';
  return (
    <div aria-hidden={!a} className="absolute inset-0 z-0 overflow-hidden" data-testid="profile-room" data-room={`${planet}-${room.room}`}>
      {size.w > size.h && planet !== 'saturn' && (
        <i className="absolute inset-0 block" style={{ backgroundImage: `url(${room.src})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(18px) brightness(.55) saturate(1.1)', transform: 'scale(1.1)' }} />
      )}
      <img src={room.src} alt="" draggable={false} className="absolute max-w-none select-none" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />
      {/* audit H3: with no picture (a game with no cover yet), the room's painted display is never left black */}
      {a && (!work || !pic || (planet === 'neptune' && coverOf(work).kind === 'card')) && (
        <button
          type="button"
          disabled={!work}
          onClick={() => work && onOpen(work)}
          aria-label={work ? work.title || work.text || 'さくひん' : 'まだ作品がないよ'}
          className="absolute overflow-hidden"
          style={{ left: a.left, top: a.top, width: a.width, height: a.height, borderRadius: book ? 4 : Math.min(a.width, a.height) * 0.04, boxShadow: `0 0 ${Math.round(Math.min(a.width, a.height) * 0.18)}px ${glow}66` }}
          data-testid="profile-room-fill"
        >
          {planet === 'neptune' && work ? (
            <CoverCard id={work.id} title={work.title ?? ''} template={coverTemplate(work)} figure={(coverOf(work) as { figure?: string | null }).figure ?? null} size={Math.min(a.width, a.height)} glow={glow} />
          ) : (
            <i className="absolute inset-0 block" style={{ background: book ? 'radial-gradient(circle at 50% 50%, #fffaf0, #e9dcb8)' : `radial-gradient(circle at 50% 45%, ${glow}77, #0c0816 75%)` }} />
          )}
          {/* client 2026-12-08 (クオリティの提案「作品が0個」): an empty display shows the planet's painted empty picture; your own says your work will hang here */}
          {!work && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={emptyOf(planet).src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')} />
              {mine && (
                <span className="absolute inset-x-[8%] top-1/2 -translate-y-1/2 text-center font-black leading-snug text-white" style={{ fontSize: Math.max(11, Math.min(16, Math.min(a.width, a.height) * 0.09)), textShadow: '0 0 8px rgba(0,0,0,.6), 0 2px 4px rgba(0,0,0,.85)' }} data-testid="profile-room-empty">
                  ここにあなたの{emptyOf(planet).noun}が飾られるよ
                </span>
              )}
            </>
          )}
        </button>
      )}
      {a && work && pic && !(planet === 'neptune' && coverOf(work).kind === 'card') && (
        <button
          type="button"
          onClick={() => onOpen(work)}
          aria-label={work.title || work.text || 'さくひん'}
          className="absolute overflow-hidden"
          style={{
            left: a.left,
            top: a.top,
            width: a.width,
            height: a.height,
            borderRadius: book ? 4 : Math.min(a.width, a.height) * 0.04,
            boxShadow: `0 0 ${Math.round(Math.min(a.width, a.height) * 0.18)}px ${glow}88`,
            background: book ? 'transparent' : '#05050a',
          }}
          data-testid="profile-room-work"
        >
          <img
            src={pic}
            alt=""
            draggable={false}
            className="h-full w-full select-none"
            style={{ objectFit: book || goods ? 'contain' : 'cover', filter: book ? 'drop-shadow(0 2px 4px rgba(0,0,0,.35))' : undefined, padding: book ? '4% 0' : undefined }}
          />
        </button>
      )}
    </div>
  );
}
