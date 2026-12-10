'use client';

import { DachiThread } from '@/components/dachi/DachiThread';
import { CHARACTER_AVATAR, useDachiThreads } from '@/lib/dachi/useDachiThreads';
import { characterLook } from '@/lib/talk/looks';
import { useDachiGroups } from '@/lib/dachi/useDachiGroups';
import { groupThreadId, isGroupThread } from '@/lib/dachi/groupThread';
import type { GroupFriend } from '@/components/dachi/GroupSheets';
import { MoonAtelier } from './MoonAtelier';

/**
 * The Moon home: {bati}'s chat and the great hall of the ダチ (M-R212: the ダチ threads under {bati} in the left drawer,
 * from day 3 on). /moon/atelier, and since M-R366 also the end of day 3 (HomeGate: the day's countdown at the top right,
 * components/onboarding/NewPlanetClock).
 */
export function MoonHome() {
  const { threads, list, reload, markRead } = useDachiThreads();
  const { groups, reload: reloadGroups, markRead: markGroupRead } = useDachiGroups();
  // client 2026-12-08: the ダチ who can be asked into a group. client 2026-12-09: the story characters who are your ダチ
  // too (KIMORIN⭐︎ / MIKIE⭐︎DRILL / MISAKO⭐︎ answer in the group) — so a member with no friends yet can try a group
  const friends: GroupFriend[] = [
    ...list.filter((t) => t.kind === 'dachi').map((t) => ({ id: t.id, name: t.name, stand: t.talk?.stand ?? null, avatar: t.pic })),
    ...list.filter((t) => t.kind !== 'dachi').map((t) => ({ id: t.kind, name: t.name, stand: characterLook(t.kind)?.stand ?? null, avatar: t.pic ?? CHARACTER_AVATAR[t.kind] ?? null, character: true })),
  ];
  return (
    <>
    {/* client 2026-12-08: no corner {bati} button on the Moon — {bati} stands at the centre of the temple and you talk to it
        there (「〇〇の島に行きたい」 is asked in its chat). components/bati/MoonBatiButton.tsx is kept, unused here. */}
    <MoonAtelier
      threads={threads}
      groups={groups}
      friends={friends}
      renderThread={(id, ctx) => isGroupThread(id) ? (
        <DachiThread
          key={id}
          id={id}
          group={groups.find((g) => groupThreadId(g.id) === id)}
          friends={friends}
          onList={ctx.openList}
          banner={ctx.banner}
          onBack={ctx.back}
          onDevice={ctx.openDevice}
          onOpenThread={ctx.open}
          onRead={(t) => markGroupRead(t.slice(2))}
          onGroup={(g) => {
            void reloadGroups();
            if (!g) ctx.openList();
          }}
          onGone={() => void reload()}
        />
      ) : (
        <DachiThread
          key={id}
          id={id}
          thread={list.find((t) => t.id === id)}
          onList={ctx.day ? ctx.closeDay : ctx.openList}
          day={ctx.day}
          banner={ctx.banner}
          onBack={ctx.back}
          onDevice={ctx.openDevice}
          onOpenThread={ctx.open}
          onRead={markRead}
          onGone={() => {
            void reload();
            ctx.openList();
          }}
        />
      )}
    />
    </>
  );
}
