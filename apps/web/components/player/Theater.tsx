'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { marsColourHex } from '@obolo/shared';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import { WARP_AGAIN_MS, WARP_FIRST_MS, WARP_LEAVE_MS } from '@/lib/player/stage';
import { markWarpSeen, warpMs } from '@/lib/player/theater';
import { Warp, type WarpFrom } from './stage';
import { TheaterRoom, type TheaterPoolPerson } from './TheaterRoom';

export type { WarpFrom };

/** the warp back out of the room (ms) */
export const LEAVE_MS = WARP_LEAVE_MS;

/**
 * Client 2026-12-04 (the Mars home): 〔シアターで観る〕 → the maker's theater. Client 2026-12-06 (没入感): the camera dives
 * into the tapped rider's glowing disc — the rider flies to the middle of the screen and grows until its disc's light
 * fills everything, then the room comes out of that light (~0.95 s the first time, ~0.6 s after; a tap skips it). ← out of
 * the room plays it backwards: the light shrinks back into the disc where the rider was. Client 2026-12-05 (phase 2): the
 * theater is their flying theater room (TheaterRoom) — the work tapped plays at once, their other films float as posters;
 * 〔この人のシアターへ〕 on the end card opens another person's room here. From a profile (〔マイシアター〕/〔〇〇のシアター〕):
 * no warp, the room as it is. Drawn over the whole page (portals), so no planet's layer can clip it. The warp is the
 * shared stage's (./stage Warp, shape "disc").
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
  const [ms] = useState(() => (warpMs() > 400 ? WARP_FIRST_MS : WARP_AGAIN_MS));
  const [phase, setPhase] = useState<'warp' | 'room' | 'leave'>(warp ? 'warp' : 'room');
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
  return (
    <>
      {room}
      <Warp dir={phase === 'warp' ? 'in' : 'out'} ms={phase === 'warp' ? ms : LEAVE_MS} from={from} picture={pic} glow={glow} shape="disc" anchor={0.86} phase={phase} onSkip={() => land.current()} />
    </>
  );
}
