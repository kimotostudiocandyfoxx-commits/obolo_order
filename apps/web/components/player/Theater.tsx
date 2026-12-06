'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { marsColourHex } from '@obolo/shared';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import { markWarpSeen, warpMs } from '@/lib/player/theater';
import { TheaterRoom, type TheaterPoolPerson } from './TheaterRoom';

/** where the rider was on the page when 〔シアターで観る〕 was tapped (the warp starts and ends there) */
export interface WarpFrom {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** the warp back out of the room (ms) */
export const LEAVE_MS = 560;
/** the disc on the rider's picture (its glow is where the camera dives in): a fraction of its height */
const DISC_Y = 0.86;

/**
 * Client 2026-12-04 (the Mars home): 〔シアターで観る〕 → the maker's theater. Client 2026-12-06 (没入感): the camera dives
 * into the tapped rider's glowing disc — the rider flies to the middle of the screen and grows until its disc's light
 * fills everything, then the room comes out of that light (~0.95 s the first time, ~0.6 s after; a tap skips it). ← out of
 * the room plays it backwards: the light shrinks back into the disc where the rider was. Client 2026-12-05 (phase 2): the
 * theater is their flying theater room (TheaterRoom) — the work tapped plays at once, their other films float as posters;
 * 〔この人のシアターへ〕 on the end card opens another person's room here. From a profile (〔マイシアター〕/〔〇〇のシアター〕):
 * no warp, the room as it is. Drawn over the whole page (portals), so no planet's layer can clip it.
 */
export function Theater({
  work,
  maker,
  personId,
  rider,
  onBack,
  more = [],
  warp = true,
  mine = false,
  pool = [],
  from = null,
}: {
  /** the work tapped (null: from a profile — nothing plays until a poster is tapped) */
  work: HomeWork | null;
  maker: string;
  /** whose theater (their room is fixed per person); none: the maker's name stands for them */
  personId?: string;
  /** the rider's picture in the warp, and hovering in the room (none: theirs from their works) */
  rider?: string | null;
  onBack: () => void;
  /** M-R412: the maker's other films */
  more?: readonly HomeWork[];
  /** the warp in (from a profile: none) */
  warp?: boolean;
  mine?: boolean;
  /** the people ⏭ may pick from */
  pool?: readonly TheaterPoolPerson[];
  /** the rider on the page when tapped (none: the middle of the bottom) */
  from?: WarpFrom | null;
}) {
  const id0 = personId ?? work?.author?.id ?? maker;
  // whose room is open (the end card's 〔この人のシアターへ〕 opens another person's from the pool)
  const [who, setWho] = useState<{ id: string; name: string; works: readonly HomeWork[]; start: HomeWork | null; mine: boolean; n: number }>(() => ({ id: id0, name: maker, works: more, start: work, mine, n: 0 }));
  const first = who.n === 0;
  const pic = useMemo(() => (first && rider) || marsRiderPicture(who.id, who.start ?? who.works[0] ?? null), [first, rider, who]);
  const colour = marsColourOfWork(who.id, who.start ?? who.works[0] ?? null);
  const glow = marsColourHex(colour);
  const [ms] = useState(() => (warpMs() > 400 ? 950 : 600));
  const [phase, setPhase] = useState<'warp' | 'room' | 'leave'>(warp ? 'warp' : 'room');
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    setMounted(true);
    setSize({ w: window.innerWidth, h: window.innerHeight });
  }, []);
  const land = useRef(() => setPhase('room'));
  useEffect(() => {
    if (phase !== 'warp') return;
    const t = setTimeout(() => land.current(), ms);
    return () => clearTimeout(t);
  }, [phase, ms]);
  useEffect(() => {
    if (phase === 'room') markWarpSeen();
    if (phase !== 'leave') return;
    const t = setTimeout(onBack, LEAVE_MS);
    return () => clearTimeout(t);
  }, [phase, onBack]);
  if (!mounted) return null;

  const back = () => (warp ? setPhase('leave') : onBack());
  const visit = (pid: string) => {
    const p = pool.find((q) => q.id === pid);
    if (!p) return;
    setWho((w) => ({ id: p.id, name: p.name, works: p.works, start: null, mine: false, n: w.n + 1 }));
  };
  const room =
    phase !== 'warp' ? (
      <TheaterRoom
        key={`${who.id}-${who.n}`}
        personId={who.id}
        name={who.name}
        mine={who.mine}
        works={who.works}
        start={who.start}
        rider={pic}
        colour={colour}
        pool={pool}
        onBack={back}
        onVisit={pool.length ? visit : undefined}
        arrive={warp && first}
        leaving={phase === 'leave'}
      />
    ) : null;
  if (phase === 'room' || !warp) return room;

  // the warp (in, or backwards out): the rider from where it was to the middle, growing into its disc's light
  const f = from ?? { x: size.w / 2 - 80, y: size.h * 0.62, w: 160, h: 240 };
  const discX = f.x + f.w / 2;
  const discY = f.y + f.h * DISC_Y;
  const dx = size.w / 2 - discX;
  const dy = size.h * 0.55 - discY;
  const dur = phase === 'warp' ? ms : LEAVE_MS;
  const dir = phase === 'warp' ? 'normal' : 'reverse';
  return (
    <>
      {room}
      {createPortal(
        <div className={`fixed inset-0 z-[1001] ${phase === 'leave' ? 'pointer-events-none' : ''}`} data-testid="theater" data-phase={phase} onClick={(e) => e.stopPropagation()}>
          <style>{`
@keyframes warpDim{from{opacity:0}to{opacity:1}}
@keyframes warpDive{0%{transform:translate3d(0,0,0) scale(1)}45%{transform:translate3d(var(--dx),var(--dy),0) scale(1.5)}100%{transform:translate3d(var(--dx),var(--dy),0) scale(9);opacity:.15}}
@keyframes warpLight{0%{transform:translate(-50%,-50%) scale(0);opacity:0}35%{opacity:.6}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes warpRings{from{transform:translate(-50%,-50%) scale(.15);opacity:0}30%{opacity:.85}to{transform:translate(-50%,-50%) scale(1.6);opacity:0}}
`}</style>
          <div className="absolute inset-0 overflow-hidden" onClick={() => phase === 'warp' && land.current()} data-testid="theater-warp" data-ms={dur}>
            <div aria-hidden className="absolute inset-0 bg-[#07030f]" style={{ opacity: 0.8, animation: `warpDim ${dur * 0.5}ms ease-out ${dir} both` }} />
            {/* the disc's light spreading from where the disc goes until it is everything */}
            <div
              aria-hidden
              className="absolute rounded-full"
              style={{ left: size.w / 2, top: size.h * 0.55, width: Math.hypot(size.w, size.h) * 2.2, height: Math.hypot(size.w, size.h) * 2.2, background: `radial-gradient(circle, #fff 0%, ${glow} 16%, ${glow}cc 30%, #0b0618 62%)`, animation: `warpLight ${dur}ms cubic-bezier(.7,0,.9,.5) ${dir} both` }}
            />
            {[0, 1, 2].map((i) => (
              <i key={i} aria-hidden className="absolute block" style={{ borderRadius: "50%", left: size.w / 2, top: size.h * 0.55, width: Math.min(size.w, size.h) * 0.9, height: Math.min(size.w, size.h) * 0.3, border: `2px solid ${glow}`, boxShadow: `0 0 18px ${glow}`, animation: `warpRings ${dur * 0.7}ms ease-out ${i * dur * 0.12}ms ${dir} both` }} />
            ))}
            {pic && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pic}
                alt=""
                draggable={false}
                className="absolute"
                style={{ left: f.x, top: f.y, width: f.w, height: f.h, objectFit: 'contain', transformOrigin: `50% ${DISC_Y * 100}%`, ['--dx' as string]: `${dx}px`, ['--dy' as string]: `${dy}px`, animation: `warpDive ${dur}ms cubic-bezier(.55,0,.85,.35) ${dir} both`, filter: `drop-shadow(0 0 18px ${glow})` }}
                data-testid="theater-warp-rider"
              />
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
