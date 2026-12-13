'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { BeatBackdrop } from '@/components/dachi/BeatLayer';
import { ChatFxLayer } from '@/components/dachi/ChatFx';
import { PLACE_ASPECT, PLACE_BG, PLACE_FLOOR, PLACE_WIDE } from '@/lib/talk/looks';
import { hueOfColour, samplePoseUrl } from '@/lib/talk/chatStyle';
import { beatRecipe, type Backdrop } from '@/lib/talk/beatRecipe';

type S = 'anime' | 'divine' | 'manga';

/**
 * client 2026-12-13 — 「チャットの演出」 per sender in the real TalkScene, with synthetic people only (the 8 sample personas
 * and their sample poses): /lab/chat-style-room?n=5&styles=divine,manga,anime,divine,manga&me=divine&say=1&lv=2
 *  n      others besides you (1 = a 1:1)
 *  styles each one's style in order (repeats when short); me = yours
 *  say    who says the newest line (an index; -1 = you); lv its pose level (1–3); cut=1 the cut-in over it; mood=a backdrop
 */
function Lab() {
  const q = useSearchParams();
  const n = Math.max(1, Math.min(12, Number(q.get('n') ?? 5)));
  const styles = (q.get('styles') ?? 'divine,manga,anime').split(',') as S[];
  const mine = (q.get('me') ?? 'anime') as S;
  const say = Number(q.get('say') ?? 0);
  const lv = Math.max(1, Math.min(3, Number(q.get('lv') ?? 1))) as 1 | 2 | 3;
  const place = n === 1 ? 'moonChat' : 'moonPlaza';
  const NAMES = ['みお', 'そうた', 'なぎ', 'れん', 'はるか', 'げん', 'ふみ', 'ゆう'];
  const COLORS = ['#f2c94c', '#ff6b5b', '#5b8cff', '#b06bff', '#3ccf8e', '#e2553f', '#d9a35b', '#c07bff'];
  const others: TalkPerson[] = Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    name: NAMES[i % 8],
    look: { of: `p${(i % 8) + 1}`, stand: `/ac/personas/p${(i % 8) + 1}-stand.webp` },
    color: COLORS[i % 8],
  }));
  const me: TalkPerson = { id: 'me', name: 'わたし', look: { of: 'me', stand: '/talk/user/stand.webp' }, color: '#f2d9a8', self: true, views: { back: '/talk/user/back.webp' } };
  const people = [...others, me];
  const styleOf: Record<string, 'divine' | 'manga'> = {};
  const poses: Record<string, Partial<Record<1 | 2 | 3, string>>> = {};
  others.forEach((p, i) => {
    const s = styles[i % styles.length];
    if (s === 'anime') return;
    styleOf[p.id] = s;
    poses[p.id] = { 1: samplePoseUrl(s, `p${(i % 8) + 1}`, 1)!, 2: samplePoseUrl(s, `p${(i % 8) + 1}`, 2)!, 3: samplePoseUrl(s, `p${(i % 8) + 1}`, 3)! };
  });
  if (mine !== 'anime') styleOf.me = mine;
  const speaker = say < 0 ? 'me' : `m${Math.min(say, n - 1)}`;
  const LINES: Record<1 | 2 | 3, string> = { 1: 'みんな、今日の新曲きいた？サビがほんとに良くて', 2: 'えっ、それ本当に!? すごすぎる!', 3: 'まかせて、ぜったい届けるから!' };
  const prev = others.find((p) => p.id !== speaker) ?? me;
  const items: TalkItem[] = [
    // client 2026-12-13 (吹き出しはなし、文字は大きく): the anime lines land big without a bubble too
    { id: 'l0', who: prev.id, text: 'おはよう、今日はなにしてた？', lyric: true, ...(styleOf[prev.id] ? { styleLevel: 1 as const } : {}) },
    { id: 'l1', who: speaker, text: LINES[lv], lyric: true, ...(styleOf[speaker] ? { styleLevel: lv } : {}) },
  ];
  const sp = people.find((p) => p.id === speaker)!;
  const mood = q.get('mood');
  const beat = mood ? { key: 'b', who: speaker, ms: 1e9, recipe: { ...beatRecipe(LINES[lv], { level: { show: 'strong', gag: 'strong' }, ladder: 'L2', rand: () => 0.5 }), backdrop: { kind: mood as Backdrop, variant: 'a' } } } : null;
  const cut = q.get('cut') === '1' && styleOf[speaker];
  return (
    <div className="fixed inset-0 flex flex-col bg-black">
      <div className="relative flex min-h-0 flex-1 flex-col">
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
          placeFloor={PLACE_FLOOR[place]}
          group={n >= 2 ? { name: 'みんなの部屋', count: n + 1 } : undefined}
          bar={{ title: n >= 2 ? 'みんなの部屋' : NAMES[0] }}
          styleOf={styleOf}
          stylePoses={poses}
          behind={beat ? <BeatBackdrop beat={beat} styled={!!styleOf[speaker]} /> : undefined}
          noMute
        />
        {cut && (
          <ChatFxLayer
            shot={{ kind: 'cut', style: 'anime', key: 'k', who: { name: sp.name, face: null, stand: sp.look?.stand ?? null }, words: LINES[3], colour: sp.color }}
            onDone={() => undefined}
            styled={{ style: styleOf[speaker], pose: poses[speaker]?.[3] ?? null, hue: hueOfColour(sp.color) }}
          />
        )}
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
