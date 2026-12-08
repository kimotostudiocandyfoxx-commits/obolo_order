'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { ChatFxLayer, useChatFx } from '@/components/dachi/ChatFx';
import { BeatBackdrop, BeatLayer, useBeat } from '@/components/dachi/BeatLayer';
import { castLook } from '@/lib/talk/demoLooks';
import { DACHI_COLOR, PLACE_BG, SELF_COLOR } from '@/lib/talk/looks';
import { chatDirections } from '@/lib/talk/chatCamera';
import { moodShape } from '@/lib/talk/mangaType';
import { fullPlan, moodOf, saveFxSettings, type FxLevel } from '@/lib/talk/chatFx';

/**
 * /kakunin-5798f28713/chatfx — the ダチ talk's 演出 laid bare for review (client 2026-12-08): the same stage, camera
 * grammar, typography, bubble shapes, cut-ins and beats as a real talk, on stand-in looks. ?show=strong|normal|calm
 * &gag=…&line=<n> plays that line as the newest; ?bare=1 hides the panel (frame strips). 〔もう一回〕 replays it.
 */
const LINES: [string, string][] = [
  ['them', 'ねえ聞いて、今日テスト返ってきた'],
  ['me', 'どうだった？'],
  ['them', 'やった！！合格した！！'],
  ['me', 'まじで！？おめでとう！'],
  ['them', 'ありがとう、ほんとうれしい'],
  ['them', 'OK！まかせて！'],
  ['me', 'え、ちょっと待って…それ最悪じゃん'],
  ['them', '月の魔法、キラキラしてた'],
  ['them', 'まって笑 それはないwww'],
  ['them', 'ゆるさん……！！'],
];

function Harness() {
  const q = useSearchParams();
  const show = (q.get('show') as FxLevel) || 'strong';
  const gag = (q.get('gag') as FxLevel) || show;
  const upto = Math.min(LINES.length, Math.max(1, Number(q.get('line') ?? LINES.length)));
  const bare = q.get('bare') === '1';
  useEffect(() => saveFxSettings('kakunin-chatfx', { show, gag }), [show, gag]);
  const fx = useChatFx('kakunin-chatfx');
  const beat = useBeat();
  const [n, setN] = useState(upto - 1);
  const people: TalkPerson[] = useMemo(
    () => [
      { id: 'them', name: 'ソラ', look: castLook('friend'), color: DACHI_COLOR, views: { back: '/talk/friend/back.webp' } },
      { id: 'me', name: 'ミオ', look: castLook('user'), color: SELF_COLOR, self: true, views: { back: '/talk/user/back.webp' } },
    ],
    [],
  );
  const shown = LINES.slice(0, n + 1).map(([who, text], k) => ({ id: `l${k}`, who, text, kind: 'text' as const, at: k * 4000 }));
  const dirs = chatDirections(shown, { level: show, backs: new Set(['me', 'them']) });
  const type = show === 'strong' ? ('manga' as const) : show === 'normal' ? ('mild' as const) : undefined;
  const items: TalkItem[] = shown.map((l) => ({
    id: l.id,
    who: l.who,
    text: l.text,
    ...(dirs.get(l.id) ? { direction: dirs.get(l.id) } : {}),
    ...(type ? { type, ...(moodShape(moodOf(l.text), type) ? { moodShape: moodShape(moodOf(l.text), type)! } : {}) } : {}),
  }));
  const played = useRef(-1);
  const play = (k: number) => {
    const [who, text] = LINES[k];
    const sp = people.find((p) => p.id === who)!;
    const other = people.find((p) => p.id !== who)!;
    const m = { text, kind: 'text' as const, seconds: null, fromMe: who === 'me', stage: null };
    // the review always shows the strongest version the dials allow (no frequency rule here)
    const plan = q.get('cut') === '1' ? fullPlan(m) : null;
    if (plan) fx.replay(m, { name: sp.name, face: null, stand: sp.look?.stand ?? null }, { back: other.views?.back ?? null, stand: other.look?.stand ?? null, me: other.self ?? false });
    beat.fire({ text, who, level: { show, gag }, ladder: (q.get('ladder') as 'L1' | 'L2' | 'L3') || 'L2', seed: Number(q.get('seed') ?? 0) });
  };
  useEffect(() => {
    played.current = n;
    const t = setTimeout(() => play(n), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return (
    <main className="relative mx-auto flex h-svh max-w-xl flex-col overflow-hidden bg-[#0b1027] text-amber-50">
      <TalkScene people={people} items={items} place={PLACE_BG.moon} top={0} bar={{ title: 'ソラ' }} noMute behind={<BeatBackdrop beat={beat.now} />} />
      <BeatLayer beat={beat.now} onDone={beat.clear} />
      <ChatFxLayer shot={fx.shot} onDone={fx.clear} />
      {bare && <button onClick={() => play(n)} className="absolute bottom-0 left-0 z-[60] h-2 w-2 opacity-0" data-testid="replay" aria-label="もう一回" />}
      {!bare && (
        <div className="absolute inset-x-0 bottom-0 z-[60] flex flex-wrap gap-1 bg-black/60 p-2 text-[11px]">
          {LINES.map(([, t], k) => (
            <button key={k} onClick={() => setN(k)} className={`rounded-full px-2 py-1 ${k === n ? 'bg-amber-200 text-black' : 'bg-white/10'}`}>
              {t.slice(0, 8)}
            </button>
          ))}
          <button onClick={() => play(n)} className="rounded-full bg-sky-300 px-2 py-1 text-black" data-testid="replay">
            もう一回
          </button>
        </div>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Harness />
    </Suspense>
  );
}
