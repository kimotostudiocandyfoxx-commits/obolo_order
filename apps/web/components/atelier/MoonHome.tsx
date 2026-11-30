'use client';

import { DachiThread } from '@/components/dachi/DachiThread';
import { useDachiThreads } from '@/lib/dachi/useDachiThreads';
import { MoonAtelier } from './MoonAtelier';

/**
 * The Moon home: {bati}'s chat and the great hall of the ダチ (M-R212: the ダチ threads under {bati} in the left drawer,
 * from day 3 on). /moon/atelier, and since M-R366 also the end of day 3 (HomeGate: the day's countdown at the top right,
 * components/onboarding/NewPlanetClock).
 */
export function MoonHome() {
  const { threads, list, reload, markRead } = useDachiThreads();
  return (
    <MoonAtelier
      threads={threads}
      renderThread={(id, ctx) => (
        <DachiThread
          key={id}
          id={id}
          thread={list.find((t) => t.id === id)}
          onList={ctx.day ? ctx.closeDay : ctx.openList}
          day={ctx.day}
          banner={ctx.banner}
          onBack={ctx.back}
          onDevice={ctx.openDevice}
          onRead={markRead}
          onGone={() => {
            void reload();
            ctx.openList();
          }}
        />
      )}
    />
  );
}
