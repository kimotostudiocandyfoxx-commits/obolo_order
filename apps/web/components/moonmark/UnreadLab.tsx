'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar, CREAM, FONT, Figure, INK } from '@/components/moon/art';
import { UnreadMark } from './UnreadMark';
import { UNREAD_VARIANTS, type UnreadVariant } from './unreadMark';

const SKY = 'radial-gradient(120% 90% at 50% 0%, #1b2552 0%, #0d1334 62%, #090d26 100%)';
const QUILT = '#d3cade';
const COUNTS = [1, 3, 9, 12];
const label = (n: number) => (n > 9 ? '10+' : String(n));

/** a few flat white brush dabs, like stars, so the night panel does not read as a flat block */
function Stars() {
  const pts = useMemo(() => Array.from({ length: 16 }, (_, i) => { const r = (k: number) => { const x = Math.sin(i * 97 + k * 31) * 10000; return x - Math.floor(x); }; return { x: r(1) * 100, y: r(2) * 100, s: 1 + r(3) * 2 }; }), []);
  return <>{pts.map((p, i) => <i key={i} style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, width: p.s * 1.6, height: p.s, borderRadius: 3, background: '#ffffff', opacity: 0.55, transform: `rotate(${i * 37}deg)` }} />)}</>;
}

function Panel({ bg, title, children, style }: { bg: string; title: string; children: React.ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ position: 'relative', background: bg, borderRadius: 14, padding: '10px 12px 12px', overflow: 'hidden', ...style }}>
      {bg === SKY && <Stars />}
      <div style={{ position: 'relative', fontSize: 11, opacity: 0.6, marginBottom: 6, color: bg === SKY ? '#e6e1f8' : INK }}>{title}</div>
      <div style={{ position: 'relative' }}>{children}</div>
    </div>
  );
}

const cell: CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 4 };

export function UnreadLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [still, setStill] = useState(q.get('still') === '1');
  const [tick, setTick] = useState(0);
  const zoom = Number(q.get('zoom')) || 2;
  const planes = (v: UnreadVariant) => `/lab/moon3d?unread=${v}&ucount=${v === 4 ? 6 : 3}&light=1`;

  const row = (v: UnreadVariant, scale: number, counts: number[], dark: boolean) => (
    <div style={{ display: 'flex', gap: 14 * scale, alignItems: 'flex-end', flexWrap: 'wrap' }}>
      {counts.map((n) => (
        <div key={n} style={cell}>
          <UnreadMark n={n} variant={v} scale={scale} still={still} arrive={tick} seed={n * 3 + v} />
          <span style={{ fontSize: 10, opacity: 0.55, color: dark ? '#e6e1f8' : INK }}>{label(n)}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div data-unread-lab style={{ minHeight: '100vh', background: '#1a1f3d', fontFamily: FONT, color: '#f3eefc', padding: '14px 16px 40px', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <b style={{ fontSize: 18 }}>みどくの しるし: 6ぱたーん</b>
        <button data-arrive onClick={() => setTick((t) => t + 1)} style={btn}>あたらしい メッセージが きた</button>
        <button data-still onClick={() => setStill((s) => !s)} aria-pressed={still} style={{ ...btn, background: still ? '#f1d68c' : CREAM }}>{still ? 'うごき: なし' : 'うごき: あり'}</button>
        <span style={{ fontSize: 12, opacity: 0.65 }}>1がデフォルト。えらんだ ばんごうを おしえてね（?unread=1〜6）</span>
      </div>
      {UNREAD_VARIANTS.map((v) => (
        <section key={v.id} data-variant={v.id} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) minmax(0,1fr) 190px', gap: 10, alignItems: 'stretch', marginBottom: 12 }}>
          <div style={{ padding: '6px 4px' }}>
            <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{v.id}</div>
            <b style={{ fontSize: 17 }}>{v.name}</b>
            <div style={{ fontSize: 12, opacity: 0.75, margin: '4px 0 8px', lineHeight: 1.4 }}>{v.note}</div>
            <a data-plaza-link={v.id} href={planes(v.id)} style={{ fontSize: 12, color: '#f1d68c' }}>3Dひろばで みる →</a>
          </div>
          <Panel bg={SKY} title="よぞら  1x / ズーム">
            {row(v.id, 1, COUNTS, true)}
            <div style={{ height: 10 }} />
            {row(v.id, zoom, [3, 12], true)}
          </Panel>
          <Panel bg={QUILT} title="ゆかの いろ  1x / ズーム">
            {row(v.id, 1, COUNTS, false)}
            <div style={{ height: 10 }} />
            {row(v.id, zoom, [3, 12], false)}
          </Panel>
          <Panel bg="#16204a" title="ともだちの うえ / リスト">
            <div style={{ display: 'flex', justifyContent: 'center', position: 'relative', paddingTop: 44 }}>
              <Figure userId="e01" h={120} />
              <div style={{ position: 'absolute', left: v.anchor.cx === -0.5 ? '50%' : `calc(50% + ${v.anchor.dx * 120}px)`, top: 44 + v.anchor.dy * 120, transform: `translate(${v.anchor.cx * 100}%, -100%)` }}>
                <UnreadMark n={v.id === 4 ? 5 : 3} variant={v.id} still={still} arrive={tick} />
              </div>
            </div>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, background: CREAM, borderRadius: 12, padding: '6px 8px', color: INK }}>
              <Avatar userId="e02" size={34} />
              <b style={{ fontSize: 13, flex: 1 }}>ミオ</b>
              <UnreadMark n={2} variant={v.id} scale={0.75} still={still} arrive={tick} />
            </div>
          </Panel>
        </section>
      ))}
    </div>
  );
}

const btn: CSSProperties = { border: 'none', borderRadius: 999, padding: '9px 16px', background: CREAM, color: INK, fontFamily: FONT, fontWeight: 700, fontSize: 14, cursor: 'pointer', minHeight: 40 };
