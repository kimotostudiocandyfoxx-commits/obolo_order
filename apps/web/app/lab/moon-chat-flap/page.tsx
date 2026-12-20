'use client';

import { skyBackground } from '@/lib/moonchat/sky';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { renderPlan } from '@/lib/moonchat/adapter';
import { FLAP_DWELLS, parseDwell, type FlapMode } from '@/lib/moonchat/flap';
import { OPENS, labFlapPack } from '@/lib/moonchat/labFlapPack';
import { FlatFigure } from '@/components/moonchat/FlatFigure';

/**
 * /lab/moon-chat-flap?friend=e01: the mouth-flap swap experiment, side by side. The same line is played with the same sticker three ways:
 *   none = closed picture only (the accepted way) · raw = the closed and open pictures swapped as the model made them (the whole figure may shift)
 *   head = the closed picture with only the open one's head region pasted over it (the body cannot move)
 * The swap follows the lip track, smoothed: a minimum dwell per picture (slider; 100 / 140 / 200 / 260 ms are the buttons), one swap per syllable
 * group at most, a tiny pop on each swap, closed again at the end of the line. Emotions without an accepted open picture stay closed.
 *   ?friend=e01|e03|e07   ?emotion=happy   ?flaprate=140   ?auto=0 (no replay loop)
 */
const FRIENDS = ['e01', 'e03', 'e07'];
const LINE = 'ありがとう、うれしい！やったね、ほんとにうれしいなあ';
const MODES: FlapMode[] = ['none', 'raw', 'head'];
const MODE_NOTE: Record<FlapMode, string> = { none: 'とじたまま', raw: 'そのまま入れかえ', head: 'あたまだけ入れかえ' };

function Lab() {
  const q = useSearchParams();
  const [friend, setFriend] = useState(q.get('friend') && FRIENDS.includes(q.get('friend') as string) ? (q.get('friend') as string) : 'e01');
  const [emotion, setEmotion] = useState(q.get('emotion') ?? 'happy');
  const [ms, setMs] = useState(parseDwell(q.get('flaprate')));
  const [n, setN] = useState(0);
  const [auto, setAuto] = useState(q.get('auto') !== '0');
  const [h, setH] = useState(560);
  const pack = useMemo(() => labFlapPack(friend), [friend]);
  const opens = OPENS[friend] ?? [];
  const plan = useMemo(() => renderPlan({ text: LINE, speaker: { id: friend }, meta: { v: 1, mood: 'joy', slot: emotion } }), [friend, emotion]);
  useEffect(() => {
    const f = () => setH(Math.max(300, Math.min(680, window.innerHeight - 190)));
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => { if (!auto) return; const t = setInterval(() => setN((k) => k + 1), 6200); return () => clearInterval(t); }, [auto]);
  useEffect(() => { setN((k) => k + 1); }, [friend, emotion, ms]);
  const key = `flap.${n}`;
  const btn = (on: boolean) => ({ padding: '5px 12px', borderRadius: 999, border: '2px solid #fff6de', background: on ? '#fff6de' : 'transparent', color: on ? '#1d1633' : '#fff6de', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' } as const);
  return (
    <div style={{ position: 'fixed', inset: 0, background: skyBackground('still', false), color: '#fff6de', fontFamily: "'Kaisei Decol', 'M PLUS Rounded 1c', system-ui, sans-serif", overflow: 'auto' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '10px 14px', background: '#1d1633cc' }}>
        {FRIENDS.map((f) => <button key={f} data-friend={f} onClick={() => setFriend(f)} style={btn(f === friend)}>{f}</button>)}
        <span style={{ opacity: 0.6 }}>|</span>
        {['neutral', 'happy', 'laugh', 'sad', 'angry', 'shy', 'thinking'].map((e) => <button key={e} data-emotion={e} onClick={() => setEmotion(e)} style={{ ...btn(e === emotion), opacity: opens.includes(e) ? 1 : 0.45 }} title={opens.includes(e) ? 'open picture accepted' : 'no open picture: closed only'}>{e}</button>)}
        <span style={{ opacity: 0.6 }}>|</span>
        {FLAP_DWELLS.map((d) => <button key={d} data-dwell={d} onClick={() => setMs(d)} style={btn(d === ms)}>{d}ms</button>)}
        <input data-dwell-slider type="range" min={60} max={320} step={10} value={ms} onChange={(e) => setMs(Number(e.target.value))} style={{ width: 160 }} />
        <b data-ms>{ms} ms</b>
        <button data-replay onClick={() => setN((k) => k + 1)} style={btn(false)}>もういちど</button>
        <button data-auto onClick={() => setAuto((a) => !a)} style={btn(auto)}>くりかえし</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, padding: '4px 8px', alignItems: 'end' }}>
        {MODES.map((m) => (
          <div key={m} data-col={m} style={{ display: 'grid', justifyItems: 'center', gap: 4 }}>
            <b style={{ fontSize: 18, background: '#1d1633cc', borderRadius: 999, padding: '2px 14px' }}>{m} <span style={{ fontSize: 13, opacity: 0.8 }}>{MODE_NOTE[m]}</span></b>
            <FlatFigure id={friend} h={h} plan={plan} lineKey={key} calm={false} stickers={pack} flap={m} flapMs={ms} />
          </div>
        ))}
      </div>
      <div style={{ textAlign: 'center', fontSize: 13, padding: 6, background: '#1d1633aa' }}>{friend}: open pictures for {opens.join(', ') || '-'}; the other emotions stay closed. 「{LINE}」</div>
    </div>
  );
}

export default function MoonChatFlapLab() {
  return (
    <Suspense fallback={null}>
      <Lab />
    </Suspense>
  );
}
