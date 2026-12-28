'use client';
// /lab/chatstage — the prototype host. A thin lab bar (hidden with ?bar=0) switches scene / the mock song outcome / the mic. All content is scripted; no network, no paid service.
import { useEffect, useMemo, useState } from 'react';
import { ChatStage, type MockOutcome } from './ChatStage';

const OUT: [MockOutcome, string][] = [['ok', 'せいこう'], ['fail', 'しっぱい'], ['short', 'マナなし'], ['flagged', 'だめな ことば']];
export function ChatStageLab() {
  const [q, setQ] = useState<URLSearchParams | null>(null); const [scene, setScene] = useState<'one' | 'group'>('one'); const [outcome, setOutcome] = useState<MockOutcome>('ok'); const [bar, setBar] = useState(true); const [key, setKey] = useState(0);
  useEffect(() => { const p = new URLSearchParams(window.location.search); setQ(p); setScene(p.get('scene') === 'group' ? 'group' : 'one'); setOutcome((['ok', 'fail', 'short', 'flagged'] as const).includes(p.get('outcome') as MockOutcome) ? (p.get('outcome') as MockOutcome) : 'ok'); setBar(p.get('bar') !== '0'); }, []);
  const kinds = useMemo(() => q?.get('kinds')?.split(',').filter(Boolean), [q]);
  if (!q) return <div style={{ position: 'fixed', inset: 0, background: '#241c4a' }} />;
  const safe = q.get('safe') === '0' ? { top: 0, bottom: 0 } : { top: Number(q.get('safeTop') ?? 47), bottom: Number(q.get('safeBottom') ?? 34) };
  const kb = q.get('kb') ? Number(q.get('kb')) : undefined; const mic = (['fake', 'real', 'denied', 'unsupported'] as const).find((m) => m === q.get('mic'));
  const b = (on: boolean) => ({ minHeight: 32, padding: '0 10px', borderRadius: 16, border: '1px solid #8d84b3', background: on ? '#fff4d8' : 'transparent', color: on ? '#1d1633' : '#c9bff0', fontSize: 12, whiteSpace: 'nowrap' as const });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0f0b24', overflow: 'hidden' }}>
      <ChatStage key={`${scene}|${outcome}|${key}`} scene={scene} kinds={kinds} outcome={outcome} safe={safe} kbSim={kb} reduced={q.get('reduced') === '1'} sound={q.get('sound') !== '0'} hist={Number(q.get('hist') ?? 0)} stickerLabel={(['v1', 'v2', 'v3'] as const).find((v) => v === q.get('stickerlabel'))} cam={q.get('cam') ? Number(q.get('cam')) : undefined} mic={mic} testStyles={q.get('styles') === 'test'} />
      {bar && (
        <div data-labbar style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 50, display: 'flex', gap: 4, padding: '3px 4px', overflowX: 'auto', background: 'rgba(15,11,36,.9)', pointerEvents: 'auto' }}>
          <button style={b(scene === 'one')} onClick={() => setScene('one')}>1対1</button><button style={b(scene === 'group')} onClick={() => setScene('group')}>グループ</button>
          {OUT.map(([k, l]) => <button key={k} style={b(outcome === k)} onClick={() => setOutcome(k)}>{l}</button>)}
          <button style={b(false)} onClick={() => setKey((k) => k + 1)}>はじめから</button>
        </div>
      )}
    </div>
  );
}
