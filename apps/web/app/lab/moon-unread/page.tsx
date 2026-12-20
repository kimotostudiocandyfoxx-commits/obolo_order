'use client';

import { useState } from 'react';
import { UnreadMark } from '@/components/moonmark/UnreadMark';

/**
 * /lab/moon-unread: the one unread mark (a thick dry-brush crescent, no number) on the night sky and the lavender quilt, idle and on arrival. ?still=1 = no motion.
 * Spec: design/spec/moon-core/UNREAD-MARK.md
 */
const SKY = 'radial-gradient(120% 90% at 50% 0%, #1b2552 0%, #0d1334 62%, #090d26 100%)';
const QUILT = '#d3cade';
const btn = { border: 'none', borderRadius: 999, padding: '9px 16px', background: '#fff6de', color: '#6b4a2e', fontWeight: 700, fontSize: 14, cursor: 'pointer', minHeight: 40 } as const;

export default function MoonUnreadPage() {
  const [tick, setTick] = useState(0);
  const [still, setStill] = useState(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('still') === '1');
  return (
    <div data-unread-lab style={{ minHeight: '100vh', background: '#1a1f3d', color: '#f3eefc', padding: 16, boxSizing: 'border-box', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <b>みどくの しるし（かずは だしません）</b>
        <button data-arrive onClick={() => setTick((t) => t + 1)} style={btn}>あたらしい メッセージが きた</button>
        <button onClick={() => setStill((s) => !s)} aria-pressed={still} style={{ ...btn, background: still ? '#f1d68c' : '#fff6de' }}>{still ? 'うごき: なし' : 'うごき: あり'}</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {[SKY, QUILT].map((bg, i) => (
          <div key={i} style={{ background: bg, borderRadius: 14, padding: 24, display: 'flex', gap: 40, alignItems: 'flex-end', justifyContent: 'center', minHeight: 260 }}>
            <UnreadMark n={1} still={still} arrive={tick} seed={3} />
            <UnreadMark n={1} scale={2.2} still={still} arrive={tick} seed={5} />
            <UnreadMark n={1} scale={0.7} still={still} arrive={tick} seed={8} />
          </div>
        ))}
      </div>
    </div>
  );
}
