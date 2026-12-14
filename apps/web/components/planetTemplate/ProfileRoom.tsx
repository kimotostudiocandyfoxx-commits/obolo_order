'use client';

import { marsColourHex, type HomeWork, type RoomTypePlanet } from '@obolo/shared';
import { useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { areaOnScreen, planetRoomBox, type PersonRoom } from '@/lib/player/planetRooms';
import { CoverCard } from '@/components/player/NeptuneArcade';
import { coverOf, coverTemplate } from '@/lib/player/neptuneArcade';
import { emptyOf } from '@/lib/player/emptyState';
import { PLUTO_PAGES, URANUS_STANDS, rectOnScreen, roomType } from '@/lib/player/roomDisplays';
import { GoodsMock } from './five/GoodsMock';
import { goodsKindOfWork } from '@/lib/planetTemplate/five';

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

type Px = { left: number; top: number; width: number; height: number };
const at = (r: Px): CSSProperties => ({ left: r.left, top: r.top, width: r.width, height: r.height });
/** soft edges, so nothing sits on the painting as a hard rectangle */
const feather = (inner = 72): CSSProperties => ({
  WebkitMaskImage: `radial-gradient(ellipse at 50% 50%, #000 ${inner}%, transparent 100%)`,
  maskImage: `radial-gradient(ellipse at 50% 50%, #000 ${inner}%, transparent 100%)`,
});
const edgeFeather = (px: number): CSSProperties => {
  const m = `linear-gradient(to right, transparent, #000 ${px}px, #000 calc(100% - ${px}px), transparent), linear-gradient(to bottom, transparent, #000 ${px}px, #000 calc(100% - ${px}px), transparent)`;
  return { WebkitMaskImage: m, maskImage: m, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' } as CSSProperties;
};
const INK = '#3b2a1c';

/**
 * Client 2026-12-06: the person's room behind their profile — one of the planet's 6 room types in their member colour
 * (lib/player/planetRooms.ts). Their newest work sits right in the room's display (a tap opens it); sideways the room
 * stands large on the left over a blurred copy of itself. Saturn's has no display: the kororins hop on its record floor.
 *
 * Client 2026-12-08 (R59 on the iPad: the works looked like square pictures pasted on the painting): the work is set
 * INTO the room — Pluto's cover printed on the open book's right page with its title on the left one (no card); Uranus's
 * goods standing on the stage / in the glass case with a shadow, a reflection and the case's light; a screen's picture
 * glowing behind glass with soft edges; an artwork in its frame with the frame's shadow on it. An empty display stays
 * part of the room (blank pages, an empty spotlit stand, a dim screen), your own saying what will hang there.
 */
export function ProfileRoom({ planet, room, size, work, onOpen, mine = false }: { planet: RoomTypePlanet; room: PersonRoom; size: { w: number; h: number }; work: HomeWork | null; onOpen: (w: HomeWork) => void; /** your own room: its empty display says your work will hang here */ mine?: boolean }) {
  const box = planetRoomBox(planet, size.w, size.h, room.floor);
  const pic = picOfWork(work);
  const c = memberColourOfWork(work);
  const glow = c ? marsColourHex(c) : '#ffffff';
  const a = room.area ? areaOnScreen(room.area, box) : null;
  const type = roomType(room.room);
  const noun = emptyOf(planet).noun;
  const label = work ? work.title || work.text || 'さくひん' : 'まだ作品がないよ';

  let display: ReactNode = null;
  if (a && planet === 'pluto') display = <PlutoBook pages={(PLUTO_PAGES[type] ?? null)?.map((r) => rectOnScreen(r, box)) ?? null} area={a} pic={pic} title={work?.title ?? ''} mine={mine} empty={!work} noun={noun} />;
  else if (a && planet === 'uranus') display = <UranusStand stand={URANUS_STANDS[type] ? rectOnScreen(URANUS_STANDS[type], box) : null} area={a} work={work} pic={pic} glow={glow} mine={mine} empty={!work} noun={noun} />;
  else if (a && planet === 'jupiter') display = <FramedArt area={a} pic={pic} glow={glow} mine={mine} empty={!work} noun={noun} />;
  else if (a) display = <GlassScreen planet={planet} area={a} work={work} pic={pic} glow={glow} mine={mine} noun={noun} />;

  // the tap target: the display's own spot (the pages / stand / screen), never drawn
  const tap = a && planet === 'pluto' && PLUTO_PAGES[type] ? spanOf(PLUTO_PAGES[type].map((r) => rectOnScreen(r, box))) : a && planet === 'uranus' && URANUS_STANDS[type] ? rectOnScreen(URANUS_STANDS[type], box) : a;
  return (
    <div aria-hidden={!a} className="absolute inset-0 z-0 overflow-hidden" data-testid="profile-room" data-room={`${planet}-${room.room}`}>
      {size.w > size.h && planet !== 'saturn' && (
        <i className="absolute inset-0 block" style={{ backgroundImage: `url(${room.src})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(18px) brightness(.55) saturate(1.1)', transform: 'scale(1.1)' }} />
      )}
      <img src={room.src} alt="" draggable={false} className="absolute max-w-none select-none" style={{ left: box.left, top: box.top, width: box.width, height: box.height, filter: planet === 'neptune' ? 'saturate(.74) brightness(.97)' : undefined }} />
      {/* shared layout round 2 (海王星のゲーム部屋がピンクのネオンっぽい): the game room toned into the deep-sea ink — its neon
          pinks calmed under a wash of teal-blue ink (the painting itself is kept) */}
      {planet === 'neptune' && <i aria-hidden className="pointer-events-none absolute block" style={{ left: box.left, top: box.top, width: box.width, height: box.height, background: 'linear-gradient(180deg, rgba(18,52,78,.28), rgba(10,34,58,.36))', mixBlendMode: 'multiply' }} />}
      {display}
      {tap && (
        <button
          type="button"
          disabled={!work}
          onClick={() => work && onOpen(work)}
          aria-label={label}
          className="absolute bg-transparent"
          style={{ ...at(tap), WebkitTapHighlightColor: 'transparent' }}
          data-testid={work && pic ? 'profile-room-work' : 'profile-room-fill'}
          data-display={planet === 'pluto' ? 'book' : planet === 'uranus' ? 'stand' : planet === 'jupiter' ? 'frame' : 'screen'}
        />
      )}
    </div>
  );
}

const spanOf = (rs: Px[]): Px => {
  const l = Math.min(...rs.map((r) => r.left));
  const t = Math.min(...rs.map((r) => r.top));
  const r = Math.max(...rs.map((x) => x.left + x.width));
  const b = Math.max(...rs.map((x) => x.top + x.height));
  return { left: l, top: t, width: r - l, height: b - t };
};

/** Pluto: printed on the painted open book — the cover on the right page, the title on the left (ink, on the paper) */
function PlutoBook({ pages, area, pic, title, mine, empty, noun }: { pages: Px[] | null; area: Px; pic: string | null; title: string; mine: boolean; empty: boolean; noun: string }) {
  const [L, R] = pages ?? [
    { left: area.left, top: area.top, width: area.width * 0.48, height: area.height },
    { left: area.left + area.width * 0.52, top: area.top, width: area.width * 0.48, height: area.height },
  ];
  const fs = Math.max(9, Math.min(15, L.width * 0.1));
  return (
    <>
      {/* the left page: the title, printed */}
      <div className="pointer-events-none absolute flex flex-col items-center justify-center px-[10%] text-center" style={{ ...at(L), mixBlendMode: 'multiply', color: INK }} data-testid="profile-room-page-l">
        {!empty && title ? (
          <>
            <span className="block leading-snug" style={{ fontFamily: '"Shippori Mincho","Noto Serif JP",serif', fontWeight: 800, fontSize: fs, opacity: 0.88, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {title}
            </span>
            <i className="mt-[6%] block h-px w-[46%]" style={{ background: `linear-gradient(90deg, transparent, ${INK}88, transparent)` }} />
          </>
        ) : empty && mine ? (
          <span className="block leading-relaxed" style={{ fontFamily: '"Shippori Mincho","Noto Serif JP",serif', fontWeight: 700, fontSize: fs * 0.9, opacity: 0.7 }} data-testid="profile-room-empty">
            ここに
            <br />
            あなたの{noun}が
          </span>
        ) : null}
      </div>
      {/* the right page: the cover, printed on the paper (the page's own curve and light stay) */}
      <div className="pointer-events-none absolute" style={{ ...at(R), mixBlendMode: 'multiply' }} data-testid="profile-room-page-r">
        {pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pic} alt="" draggable={false} className="absolute inset-[6%] h-[88%] w-[88%] object-contain" style={{ ...feather(70), opacity: 0.92, filter: 'sepia(.12) saturate(.92) contrast(1.02)' }} />
        ) : empty && mine ? (
          <span className="absolute inset-0 flex items-center justify-center text-center leading-relaxed" style={{ fontFamily: '"Shippori Mincho","Noto Serif JP",serif', fontWeight: 700, fontSize: fs * 0.9, color: INK, opacity: 0.7 }}>
            飾られるよ
          </span>
        ) : null}
        {/* the gutter's shade, so the print follows the page into the fold */}
        <i className="absolute inset-y-0 left-0 block w-[22%]" style={{ background: 'linear-gradient(90deg, rgba(60,40,20,.22), transparent)' }} />
      </div>
      {/* an empty book: a soft shimmer of light over its blank pages */}
      {empty && (
        <i className="pointer-events-none absolute block" style={{ ...at(spanOf([L, R])), background: 'radial-gradient(ellipse at 50% 50%, rgba(255,236,180,.35), transparent 70%)', mixBlendMode: 'screen', animation: 'roomBreath 4.5s ease-in-out infinite' }} />
      )}
      <style>{ROOM_CSS}</style>
    </>
  );
}

/** Uranus: the goods standing on the stage / in the case — a contact shadow, a faint reflection, the case's light and glass */
function UranusStand({ stand, area, work, pic, glow, mine, empty, noun }: { stand: Px | null; area: Px; work: HomeWork | null; pic: string | null; glow: string; mine: boolean; empty: boolean; noun: string }) {
  const r = stand ?? area;
  const lit = !stand; // a painted dark window: lit from inside, so the goods are not on a black rectangle
  return (
    <>
      {lit && (
        <i className="pointer-events-none absolute block" style={{ ...at(r), ...edgeFeather(Math.max(4, r.width * 0.05)), background: `radial-gradient(ellipse at 50% 8%, rgba(255,246,228,.95), ${glow}55 45%, rgba(40,26,60,.85) 100%)` }} />
      )}
      {/* the spotlight from above */}
      <i className="pointer-events-none absolute block" style={{ left: r.left + r.width * 0.12, top: r.top - r.height * 0.1, width: r.width * 0.76, height: r.height * 1.05, background: 'linear-gradient(rgba(255,250,235,.55), rgba(255,250,235,0) 85%)', clipPath: 'polygon(38% 0, 62% 0, 100% 100%, 0 100%)', mixBlendMode: 'screen', ...feather(55) }} />
      {work ? (
        <div className="pointer-events-none absolute" style={at(r)} data-testid="profile-room-goods">
          {/* the contact shadow */}
          <i className="absolute block rounded-[50%]" style={{ left: '20%', right: '20%', bottom: '-1%', height: '9%', background: 'radial-gradient(ellipse, rgba(40,20,60,.5), transparent 70%)' }} />
          {/* the goods themselves (their kind's mock-up with the art on it), standing; a faint reflection under them */}
          <div className="absolute inset-x-0 bottom-[2%] flex justify-center" style={{ filter: `drop-shadow(0 3px 5px rgba(40,20,60,.35)) drop-shadow(0 0 10px ${glow}55)` }}>
            <GoodsMock kind={goodsKindOfWork(work)} art={pic} width={Math.round(Math.min(r.width * 0.72, r.height * 0.8))} />
          </div>
          <div className="absolute inset-x-0 flex justify-center" style={{ top: '98%', transform: 'scaleY(-1)', opacity: 0.18, WebkitMaskImage: 'linear-gradient(to top, #000, transparent 55%)', maskImage: 'linear-gradient(to top, #000, transparent 55%)' }} aria-hidden>
            <GoodsMock kind={goodsKindOfWork(work)} art={pic} width={Math.round(Math.min(r.width * 0.72, r.height * 0.8))} />
          </div>
        </div>
      ) : empty ? (
        <div className="pointer-events-none absolute flex flex-col items-center justify-end pb-[6%]" style={at(r)}>
          <i className="block rounded-[50%]" style={{ width: '46%', height: '12%', background: `radial-gradient(ellipse, ${glow}aa, transparent 70%)`, animation: 'roomBreath 3.6s ease-in-out infinite' }} />
          {mine && (
            <span className="mt-[3%] text-center font-black leading-snug text-white" style={{ fontSize: phraseFit(r.width * 0.84, noun, 14), textShadow: '0 1px 4px rgba(60,20,80,.8), 0 0 10px rgba(60,20,80,.5)' }} data-testid="profile-room-empty">
              <Phrases parts={['ここに', `あなたの${noun}が`, '飾られるよ']} />
            </span>
          )}
        </div>
      ) : null}
      {/* the glass: a soft sheen over it */}
      <i className="pointer-events-none absolute block" style={{ ...at(r), background: 'linear-gradient(115deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.22) 42%, rgba(255,255,255,0) 50%)', mixBlendMode: 'screen' }} />
      <style>{ROOM_CSS}</style>
    </>
  );
}

/** Jupiter: the artwork in the painted frame — the frame's shadow falling on it, canvas grain, edges soft into the frame */
function FramedArt({ area, pic, glow, mine, empty, noun }: { area: Px; pic: string | null; glow: string; mine: boolean; empty: boolean; noun: string }) {
  const e = Math.max(3, Math.min(area.width, area.height) * 0.03);
  return (
    <div className="pointer-events-none absolute overflow-hidden" style={{ ...at(area), ...edgeFeather(e) }} data-testid="profile-room-frame">
      {pic ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pic} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <i className="absolute inset-0 block" style={{ background: 'radial-gradient(circle at 45% 40%, #fbf3df, #e6d6b0 70%, #cdb98d)' }} />
      )}
      {/* canvas grain and the frame's shadow on the picture */}
      <i className="absolute inset-0 block" style={{ background: 'repeating-linear-gradient(45deg, rgba(0,0,0,.035) 0 1px, transparent 1px 3px)', mixBlendMode: 'multiply' }} />
      <i className="absolute inset-0 block" style={{ boxShadow: `inset ${e}px ${e * 1.4}px ${e * 3}px rgba(20,10,0,.45), inset 0 0 ${e * 4}px rgba(20,10,0,.25)` }} />
      {empty && mine && (
        <span className="absolute inset-0 flex items-center justify-center px-[10%] text-center font-black leading-snug" style={{ color: INK, opacity: 0.7, fontSize: phraseFit(area.width * 0.8, noun, 15) }} data-testid="profile-room-empty">
          <Phrases parts={['ここに', `あなたの${noun}が`, '飾られるよ']} />
        </span>
      )}
      {!pic && !empty && <i className="absolute inset-0 block" style={{ background: `radial-gradient(circle, ${glow}33, transparent 70%)` }} />}
    </div>
  );
}

/** Venus / Neptune: a picture glowing behind the painted screen's glass — soft edges, scanlines, a glare, a little light spill */
function GlassScreen({ planet, area, work, pic, glow, mine, noun }: { planet: RoomTypePlanet; area: Px; work: HomeWork | null; pic: string | null; glow: string; mine: boolean; noun: string }) {
  const e = Math.max(3, Math.min(area.width, area.height) * 0.035);
  const card = planet === 'neptune' && work && coverOf(work).kind === 'card';
  return (
    <>
      {/* the screen's light spilling a little into the room */}
      <i className="pointer-events-none absolute block" style={{ left: area.left - area.width * 0.08, top: area.top - area.height * 0.08, width: area.width * 1.16, height: area.height * 1.16, background: `radial-gradient(ellipse, ${glow}38, transparent 70%)`, mixBlendMode: 'screen' }} />
      <div className="pointer-events-none absolute overflow-hidden" style={{ ...at(area), ...edgeFeather(e), background: '#07060f' }} data-testid="profile-room-screen">
        {card && work ? (
          <CoverCard id={work.id} title={work.title ?? ''} template={coverTemplate(work)} figure={(coverOf(work) as { figure?: string | null }).figure ?? null} size={Math.min(area.width, area.height)} glow={glow} />
        ) : pic ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pic} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover" style={{ filter: 'blur(12px) brightness(.55)' }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pic} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain" style={{ opacity: 0.95 }} />
          </>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={emptyOf(planet).src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ opacity: 0.55, filter: 'saturate(.9)' }} onError={(ev) => ((ev.currentTarget as HTMLImageElement).style.display = 'none')} />
            <i className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 45%, ${glow}44, transparent 75%)`, animation: 'roomBreath 4s ease-in-out infinite' }} />
            {!work && mine && (
              <span className="absolute inset-x-[8%] top-1/2 -translate-y-1/2 text-center font-black leading-snug text-white" style={{ fontSize: phraseFit(area.width * 0.84, noun, Math.max(11, Math.min(16, Math.min(area.width, area.height) * 0.09))), textShadow: '0 0 8px rgba(0,0,0,.6), 0 2px 4px rgba(0,0,0,.85)' }} data-testid="profile-room-empty">
                <Phrases parts={['ここに', `あなたの${noun}が`, '飾られるよ']} />
              </span>
            )}
          </>
        )}
        {/* the glass: fine scanlines, a vignette, a glare */}
        <i className="absolute inset-0 block" style={{ background: 'repeating-linear-gradient(rgba(255,255,255,.035) 0 1px, transparent 1px 3px)', mixBlendMode: 'screen' }} />
        <i className="absolute inset-0 block" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 58%, rgba(0,0,0,.5))' }} />
        <i className="absolute inset-0 block" style={{ background: 'linear-gradient(155deg, rgba(255,255,255,.2), rgba(255,255,255,0) 34%)', mixBlendMode: 'screen' }} />
      </div>
      <style>{ROOM_CSS}</style>
    </>
  );
}

const ROOM_CSS = '@keyframes roomBreath{0%,100%{opacity:.55}50%{opacity:1}}@media (prefers-reduced-motion: reduce){[style*="roomBreath"]{animation:none!important}}';

/**
 * Shared layout round 2 (「ここにあなたのアー｜トが飾られるよ」 on the iPad): a short line that breaks only between its
 * phrases, never inside a word.
 */
function Phrases({ parts }: { parts: string[] }) {
  return (
    <span style={{ display: 'block' }}>
      {parts.map((p, i) => (
        <span key={i} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
          {p}
        </span>
      ))}
    </span>
  );
}

/** the size at which the longest phrase of 「ここに / あなたの〇〇が / 飾られるよ」 fits the width (never under 7 px) */
export function phraseFit(width: number, noun: string, max: number): number {
  const longest = Math.max(4, `あなたの${noun}が`.length, '飾られるよ'.length);
  return Math.max(7, Math.min(max, Math.floor(width / (longest * 1.06))));
}
