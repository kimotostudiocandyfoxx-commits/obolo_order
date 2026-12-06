'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { marsColourHex } from '@obolo/shared';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import { markWarpSeen, warpMs } from '@/lib/player/theater';
import { TheaterRoom, type TheaterPoolPerson } from './TheaterRoom';

/**
 * Client 2026-12-04 (the Mars home): 〔シアターで観る〕 → the rider (client 2026-12-06; the UFO before) shoots off at great speed (streaks, the UFO shrinking
 * away up the screen; ~0.7 s the first time, ~0.3 s after, a tap skips it) → the maker's theater. Client 2026-12-05
 * (phase 2): the theater is their flying theater room (TheaterRoom) — the work tapped plays on its square screen at
 * once, their other films float as posters. From a profile (〔マイシアター〕/〔〇〇のシアター〕): no warp, the room as it is.
 * Drawn over the whole page (portals), so no planet's layer can clip it.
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
}: {
  /** the work tapped (null: from a profile — nothing plays until a poster is tapped) */
  work: HomeWork | null;
  maker: string;
  /** whose theater (their room is fixed per person); none: the maker's name stands for them */
  personId?: string;
  /** the rider's picture as it flies off, and hovering in the room (none: theirs from their works) */
  rider?: string | null;
  onBack: () => void;
  /** M-R412: the maker's other films */
  more?: readonly HomeWork[];
  /** the warp in (from a profile: none) */
  warp?: boolean;
  mine?: boolean;
  /** the people ⏭ may pick from */
  pool?: readonly TheaterPoolPerson[];
}) {
  const id = personId ?? work?.author?.id ?? maker;
  const pic = useMemo(() => rider ?? marsRiderPicture(id, work ?? more[0] ?? null), [rider, id, work, more]);
  const colour = marsColourOfWork(id, work ?? more[0] ?? null);
  const [ms] = useState(() => warpMs());
  const [phase, setPhase] = useState<'warp' | 'room'>(warp ? 'warp' : 'room');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const land = useRef(() => setPhase('room'));
  useEffect(() => {
    if (phase !== 'warp') return;
    const t = setTimeout(() => land.current(), ms);
    return () => clearTimeout(t);
  }, [phase, ms]);
  useEffect(() => {
    if (phase === 'room') markWarpSeen();
  }, [phase]);
  if (!mounted) return null;
  if (phase === 'room') return <TheaterRoom personId={id} name={maker} mine={mine} works={more} start={work} rider={pic} colour={colour} pool={pool} onBack={onBack} />;
  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-black" data-testid="theater" data-phase="warp" onClick={(e) => e.stopPropagation()}>
      <style>{`
@keyframes warpUfo{0%{transform:translate(-50%,-50%) scale(1);opacity:1;filter:blur(0)}60%{opacity:1}100%{transform:translate(-50%,-260%) scale(.08);opacity:0;filter:blur(3px)}}
@keyframes warpLines{from{transform:scale(.2);opacity:0}30%{opacity:1}to{transform:scale(2.6);opacity:0}}
@keyframes warpFlash{0%,70%{opacity:0}85%{opacity:.9}100%{opacity:0}}
`}</style>
      <div className="absolute inset-0 overflow-hidden" onClick={() => land.current()} data-testid="theater-warp" data-ms={ms}>
        <div
          aria-hidden
          className="absolute inset-[-50%]"
          style={{
            background: 'repeating-conic-gradient(from 0deg, rgba(255,95,210,.0) 0deg 5deg, rgba(255,160,235,.85) 5deg 5.6deg, rgba(120,200,255,0) 5.6deg 11deg, rgba(150,220,255,.7) 11deg 11.4deg)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 0 8%, #000 30%, #000 100%)',
            maskImage: 'radial-gradient(circle, transparent 0 8%, #000 30%, #000 100%)',
            animation: `warpLines ${ms}ms cubic-bezier(.5,0,1,1) both`,
          }}
        />
        {pic && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pic} alt="" draggable={false} className="absolute left-1/2 top-1/2 w-40" style={{ animation: `warpUfo ${ms}ms cubic-bezier(.6,0,.9,.4) both`, filter: `drop-shadow(0 0 18px ${marsColourHex(colour)})` }} />
        )}
        <div aria-hidden className="absolute inset-0 bg-white" style={{ animation: `warpFlash ${ms}ms linear both` }} />
      </div>
    </div>,
    document.body,
  );
}
