'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { TimeUpWords } from '@/components/onboarding/StoryExtras';
import { useAuth } from '@/lib/auth';
import { useSpaceClock } from '@/lib/onboarding/spaceClock';

/**
 * M-R353 (SYS-S001 ⑤, client 2026-11-29): a planet visited from the home map counts toward the day's 88 minutes, the
 * same clock as the story's (lib/onboarding/spaceClock.ts) — from day 3 on. Once they are used up the gate is closed
 * until the next day: the planet's screen gives way to the time-up words. Nothing counts while the screen is hidden.
 */
export function PlanetSpaceGate({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const on = !!me && me.journeyDay >= 3;
  const space = useSpaceClock(me?.id, on, on);
  useEffect(() => {
    if (on && space.timeUp && !space.over) space.finish();
  }, [on, space]);
  if (on && (space.timeUp || space.over))
    return (
      <main className="pt-safe pb-safe flex h-full min-h-[60svh] flex-col items-center justify-center gap-3 bg-black px-8 text-center">
        <span className="mb-4 h-3 w-3 rounded-full bg-sky-100 shadow-[0_0_40px_12px_rgba(140,200,255,0.45)]" />
        <TimeUpWords />
      </main>
    );
  return <>{children}</>;
}
