'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { PLACE_ASPECT, PLACE_BG, PLACE_FLOOR, PLACE_WIDE } from '@/lib/talk/looks';

/**
 * client 2026-12-12 — the group talk by member count (lib/talk/groupLayout.ts) with synthetic people only (the 8 sample
 * personas in public/ac/personas, repeated): /lab/group-tiers?n=12 (others besides you), &place=moonChat for the 1:1
 * background, &say=3 for who speaks (an index), &rule=a|b for the floor rule.
 */
function Lab() {
  const q = useSearchParams();
  const n = Math.max(1, Math.min(40, Number(q.get('n') ?? 6)));
  const place = q.get('place') ?? (n === 1 ? 'moonChat' : 'moonPlaza');
  const say = Number(q.get('say') ?? 0);
  const rule = q.get('rule') === 'a' ? 'a' : 'b';
  const NAMES = ['あや', 'そうた', 'みお', 'けんと', 'まゆみ', 'ひろし', 'ふみえ', 'るい'];
  const others: TalkPerson[] = Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    name: `${NAMES[i % 8]}${i >= 8 ? Math.floor(i / 8) + 1 : ''}`,
    look: { of: `p${(i % 8) + 1}`, stand: `/ac/personas/p${(i % 8) + 1}-stand.webp` },
    color: '#9fe0c0',
  }));
  const people: TalkPerson[] = [...others, { id: 'me', name: 'わたし', look: { of: 'me', stand: '/talk/user/stand.webp' }, color: '#f2d9a8', self: true, views: { back: '/talk/user/back.webp' } }];
  const items: TalkItem[] = [{ id: 'l1', who: `m${Math.min(say, n - 1)}`, text: 'みんな、今日の新曲きいた？', lyric: true }];
  return (
    <div className="fixed inset-0 flex flex-col bg-black"><div className="relative flex min-h-0 flex-1 flex-col">
      <TalkScene
        people={people}
        items={items}
        framing="ots"
        otsAt={0.46}
        moonLight
        zoomSpeaker
        log
        dock={150}
        place={PLACE_BG[place]}
        placeAspect={PLACE_ASPECT[place]}
        placeWide={PLACE_WIDE[place]}
        groupRule={rule}
        placeFloor={PLACE_FLOOR[place]}
        group={n >= 2 ? { name: 'みんなの部屋', count: n + 1 } : undefined}
        onCrowd={() => alert('members')}
        bar={{ title: n >= 2 ? 'みんなの部屋' : NAMES[0] }}
        noMute
      />
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
