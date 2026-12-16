'use client';

/**
 * client 2026-12-14 — 「ライブ」, the new version's chat (design/spec/chat-v2.md), on the real chat (TalkScene) with two
 * synthetic members as their own moving painted figures (the 4.3-head rig, components/talk/LiveFigure): 筆's words and
 * ink room, the escalation's cut-ins (the anime band; the gold storm once, at the climax), poses picked by each line.
 *   /lab/chat-live            the scripted conversation plays (a new line every few seconds, many moods)
 *   ?upto=5                   a still: the first five lines, no playing      ?from=10  playing starts at line 10
 *   ?a=p2&b=p1                the two synthetic faces (public/rig/member-43/faces)
 *   ?robeA=teal&robeB=red     their robe colours (lib/rig/gl ROBE_COLOURS)   ?earsA=cat&earsB=fox  their ears
 *   ?live=0                   no moving figures (the painted looks): the cost to compare with
 *   ?side=1                   both seen from the front side by side (else: you over the shoulder, as the 1:1 talk is)
 */
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { BeatBackdrop } from '@/components/dachi/BeatLayer';
import { AnimeCutIn } from '@/components/player/stage/AnimeCutIn';
import { liveSnapshot, type LiveRigSpec } from '@/components/talk/LiveFigure';
import { PLACE_ASPECT, PLACE_BG, PLACE_FLOOR } from '@/lib/talk/looks';
import { beatRecipe, type Backdrop } from '@/lib/talk/beatRecipe';
import { moodOf, type ChatMood } from '@/lib/talk/chatFx';
import { cutBandOf } from '@/components/dachi/ChatFx';

/** the conversation: every feeling the chat knows, two big reactions, and one climax (L3) at the end */
const SCRIPT: { who: 'a' | 'me'; text: string; level: 1 | 2 | 3; backdrop?: Backdrop }[] = [
  { who: 'a', text: 'やっほー！ひさしぶり', level: 1 },
  { who: 'me', text: 'ひさしぶり。元気だった？', level: 1 },
  { who: 'a', text: 'みて、これ新しい曲つくったの！', level: 2 },
  { who: 'me', text: 'えっ、まじ！？すごすぎる', level: 2, backdrop: 'surprise' },
  { who: 'a', text: 'あはは、サビで転調するんだよ', level: 2, backdrop: 'laugh' },
  { who: 'me', text: 'うーん、どうやって作ってるんだろう', level: 1 },
  { who: 'a', text: 'まかせて、天才だからね', level: 2 },
  { who: 'me', text: 'ちょっと失敗した曲もあるけど…', level: 1 },
  { who: 'a', text: 'ありがとう、聴いてくれてうれしい', level: 1, backdrop: 'love' },
  { who: 'me', text: '今夜、月の魔法で上映会しよう！', level: 2, backdrop: 'magic' },
  { who: 'a', text: 'おめでとう！これは伝説の一曲になる！', level: 3, backdrop: 'celebrate' },
  { who: 'me', text: 'またね、おやすみ', level: 1 },
];
const LINE_MS = 3600;

function Lab() {
  const q = useSearchParams();
  const side = q.get('side') === '1';
  const upto = q.get('upto');
  const play = upto == null;
  // the painted poses' face windows: the rig on the branch lost them in member-look round 3 (d3936c38) — the round-2 ones
  // (same view sizes) are kept here for the lab until the rig has them again (?pf=0: the rig as it is)
  const pf = q.get('pf') === '0' ? undefined : '/lab/chat-live/pose-faces.json';
  const rigA: LiveRigSpec = { base: '/rig/member-43', face: q.get('a') ?? 'p2', robe: q.get('robeA') ?? 'teal', ears: q.get('earsA') ?? 'bear', poseFaces: pf };
  const rigB: LiveRigSpec = { base: '/rig/member-43', face: q.get('b') ?? 'p1', robe: q.get('robeB') ?? 'red', ears: q.get('earsB') ?? 'fox', poseFaces: pf };
  const people: TalkPerson[] = useMemo(
    () => [
      { id: 'a', name: 'みお', look: { of: 'p2', stand: '/ac/personas/p2-stand.webp' }, color: '#3ccf8e' },
      side
        ? { id: 'me', name: 'わたし', look: { of: 'me', stand: '/ac/personas/p1-stand.webp' }, color: '#f2d9a8' }
        : { id: 'me', name: 'わたし', look: { of: 'me', stand: '/talk/user/stand.webp' }, color: '#f2d9a8', self: true, views: { back: '/talk/user/back.webp' } },
    ],
    [side],
  );
  // ?from=10: playing starts at that line (the climax quickly)
  const [shown, setShown] = useState(play ? Math.max(1, Math.min(SCRIPT.length, Number(q.get('from') ?? 1))) : Math.max(1, Math.min(SCRIPT.length, Number(upto))));
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => setShown((s) => (s >= SCRIPT.length ? s : s + 1)), LINE_MS);
    return () => clearInterval(t);
  }, [play]);
  const items: TalkItem[] = SCRIPT.slice(0, shown).map((l, i) => ({ id: `l${i}`, who: l.who, text: l.text, lyric: true, styleLevel: l.level }));
  const last = SCRIPT[shown - 1];
  // the mood room behind (筆's ink backdrops, under the people and words)
  const [backdrop, setBackdrop] = useState<Backdrop | null>(null);
  useEffect(() => {
    if (last?.backdrop) setBackdrop(last.backdrop);
  }, [last]);
  const beat = backdrop ? { key: `b-${backdrop}-${shown}`, who: last.who, ms: 1e9, recipe: { ...beatRecipe(last.text, { level: { show: 'strong', gag: 'strong' }, ladder: last.level === 3 ? 'L3' : 'L2', rand: () => 0.5 }), ladder: (last.level === 3 ? 'L3' : 'L2') as 'L2' | 'L3', backdrop: { kind: backdrop, variant: 'a' } } } : null;
  // the escalation's cut-in at a level-3 line: the anime band, opened by the gold storm (the climax, once)
  const [cut, setCut] = useState<{ key: string; who: string; words: string; face: string | null; mood: ChatMood } | null>(null);
  useEffect(() => {
    if (!last || last.level !== 3) return;
    const key = `cut-${shown}`;
    const t1 = window.setTimeout(() => setCut({ key, who: last.who === 'a' ? 'みお' : 'わたし', words: last.text.replace(/！.*$/, '！'), face: liveSnapshot(last.who) ?? people.find((x) => x.id === last.who)?.look?.stand ?? null, mood: moodOf(last.text) }), 900);
    const t2 = window.setTimeout(() => setCut((c) => (c?.key === key ? null : c)), 900 + 2600);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, [shown, last]);
  const liveOf = { a: true, me: true } as const;
  // ?live=0: the same talk without the moving figures (their painted looks) — to compare the cost
  const liveRig: Record<string, LiveRigSpec> = q.get('live') === '0' ? {} : { a: rigA, me: rigB };
  const place = 'moonChat';
  return (
    <div className="fixed inset-0 flex flex-col bg-black" data-testid="chat-live-lab" data-shown={shown}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TalkScene
          people={people}
          items={items}
          {...(side ? {} : { framing: 'ots' as const, otsAt: 0.46 })}
          moonLight
          zoomSpeaker
          log
          dock={150}
          place={PLACE_BG[place]}
          brushRoom
          brushOf={liveOf}
          liveOf={liveOf}
          liveRig={liveRig}
          placeAspect={PLACE_ASPECT[place]}
          placeFloor={PLACE_FLOOR[place]}
          bar={{ title: 'みお' }}
          behind={beat ? <BeatBackdrop beat={beat} styled={false} brush /> : undefined}
          noMute
        />
        {cut && (
          <div className="absolute inset-x-0 top-0 z-[30] h-[min(56svh,520px)]" data-testid="chat-live-cut">
            <AnimeCutIn out={false} name={cut.who} face={cut.face} bust band={cutBandOf(cut.mood)} colour="#3ccf8e" words={cut.words} wordsKey={cut.key} special style={{ top: '22%', left: '50%', width: 'min(100%, 720px)', translate: '-50% 0', height: 190, zIndex: 31 }} testId="chat-cutin" />
          </div>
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
