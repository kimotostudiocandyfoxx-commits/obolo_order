'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The day's space time (SYS-S001, story 2026-10-14): Bluena works 88 minutes a day on the planets; after that {bati} says
 * 「今日は、ここまでだね。また明日！」 (M-R360: no MONBAN), back to the Moon temple, and the day's story continues tomorrow from the same scene.
 *  - M-R22: counted from the day's first rocket landing on the planet (M-R359) (a 'clock' step in the script), not in the temples of Earth and
 *    the Moon; nothing is shown.
 *  - M-R353 (SYS-S001 ⑤, client 2026-11-29): the count stops while {neo} is in the Moon workshop — and the day then ends on
 *    the Moon (M-R352). Time spent on a planet visited LATER that day from the home map counts toward the same 88 minutes
 *    (PlanetSpaceGate runs this same clock): once they are used up the planets' gate is closed until the next day.
 * PLACEHOLDER (P-SPACE-88): only while a planet's screen is open and visible, per calendar day on this device.
 */
export const SPACE_MINUTES = 88;
const today = () => new Date().toLocaleDateString('sv-SE');
type SpaceDay = { date: string; ms: number; over: boolean };

const keyOf = (userId: string) => `obolo.space.${userId}`;

/** today's count so far (a new calendar day starts from zero) */
export function readSpaceDay(userId: string): SpaceDay {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(userId)) ?? 'null') as SpaceDay | null;
    return v && v.date === today() ? v : { date: today(), ms: 0, over: false };
  } catch {
    return { date: today(), ms: 0, over: false };
  }
}
function writeSpaceDay(userId: string, v: SpaceDay) {
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

/** are today's 88 minutes used up (the gate closed until tomorrow)? */
export const spaceUsedUp = (userId: string): boolean => {
  const v = readSpaceDay(userId);
  return v.over || v.ms >= SPACE_MINUTES * 60_000;
};

/** `on`: the count applies at all (days 3+); `running`: it is counting now (between the 'clock' steps, or on a planet) */
export function useSpaceClock(userId: string | undefined, on: boolean, running: boolean) {
  const [state, setState] = useState({ timeUp: false, over: false });
  const runningRef = useRef(running);
  runningRef.current = running;
  useEffect(() => {
    if (!on || !userId) return;
    const v = readSpaceDay(userId);
    setState({ timeUp: v.ms >= SPACE_MINUTES * 60_000, over: v.over });
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const step = Math.min(now - last, 10_000);
      last = now;
      if (document.visibilityState !== 'visible' || !runningRef.current) return;
      const cur = readSpaceDay(userId);
      const next = { ...cur, ms: cur.ms + step };
      writeSpaceDay(userId, next);
      if (next.ms >= SPACE_MINUTES * 60_000) setState((s) => ({ ...s, timeUp: true }));
      if (!next.over) setState((s) => (s.over ? { ...s, over: false } : s));
    }, 5_000);
    return () => clearInterval(id);
  }, [on, userId]);
  const finish = useCallback(() => {
    if (!userId) return;
    writeSpaceDay(userId, { ...readSpaceDay(userId), over: true });
    setState({ timeUp: true, over: true });
  }, [userId]);
  return { ...state, finish };
}
