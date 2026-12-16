'use client';

import { useState, type CSSProperties } from 'react';

/**
 * Lab (client 2026-12-16, design/spec/home-layout.md): the unified home layout shown on Venus — the seat (見て楽しむ) at
 * the bottom left, the vehicle (旅) at the back left, Bati at the bottom right, the sky's planet at the top, and the
 * member's own mini at one fixed spot in the middle front with its own mark (a tap goes to their own place). 〔いまの配置〕
 * shows where the seat and the vehicle are today (lib/acHome/stages.ts AC_SEAT_AT / AC_RIDE_AT). New files only: no home
 * of the app is changed.
 */
type Spot = { cx: number; cy: number; h: number };
const NOW: { seat: Spot; ride: Spot } = { seat: { cx: 0.63, cy: 0.67, h: 0.17 }, ride: { cx: 0.27, cy: 0.44, h: 0.13 } };
const NEXT: { seat: Spot; ride: Spot } = { seat: { cx: 0.21, cy: 0.8, h: 0.17 }, ride: { cx: 0.24, cy: 0.45, h: 0.13 } };
/** the own mini's fixed spot (centre across, feet, height — fractions of the box) */
const OWN = { cx: 0.5, feet: 0.93, h: 0.17 };
/** the others, clear of the seat, the vehicle, the own spot and Bati's corner */
const OTHERS: { id: string; name: string; cx: number; feet: number; h: number }[] = [
  { id: 'p2', name: 'ルナ', cx: 0.8, feet: 0.8, h: 0.13 },
  { id: 'p3', name: 'ソラ', cx: 0.62, feet: 0.7, h: 0.1 },
  { id: 'p4', name: 'ミオ', cx: 0.86, feet: 0.62, h: 0.085 },
  { id: 'p5', name: 'カイ', cx: 0.7, feet: 0.4, h: 0.1 },
  { id: 'p6', name: 'ユズ', cx: 0.46, feet: 0.6, h: 0.08 },
];
const SAY: Record<string, string> = {
  seat: '左下は「見て楽しむ」。ここからラジオのショーへ。',
  ride: '左の奥は「のりもの」。ここから旅へ。',
  own: 'じぶんのミニキャラ。タップで、じぶんの場所（マイラジオ局）へ。',
  sky: '空の惑星。タップで、ほかの惑星をえらぶ。',
  bati: '右下はバティ。たのみごとはここ。',
};

const tagFont: CSSProperties = { fontFamily: '"Yuji Syuku", serif', letterSpacing: '0.04em' };

export default function HomeLayoutLab() {
  const [next, setNext] = useState(true);
  const [said, setSaid] = useState('見えているものは、ぜんぶタップできる。');
  const at = next ? NEXT : NOW;
  const tap = (k: keyof typeof SAY) => () => setSaid(SAY[k]);
  const thing = (kind: 'seat' | 'ride', s: Spot, wide: number) => (
    <button
      type="button"
      onClick={tap(kind)}
      aria-label={kind === 'seat' ? '見て楽しむ' : 'のりもの'}
      data-testid={`lab-${kind}`}
      style={{ position: 'absolute', left: `${s.cx * 100}%`, top: `${s.cy * 100}%`, height: `${s.h * 100}%`, aspectRatio: String(wide), transform: 'translate(-50%, -50%)', transition: 'left .7s cubic-bezier(.2,.9,.25,1.05), top .7s cubic-bezier(.2,.9,.25,1.05)', background: 'none', border: 0, padding: 0, zIndex: kind === 'seat' ? 22 : 13 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ac/objects/venus-${kind}.webp`} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', animation: kind === 'ride' ? 'labFloat 5.2s ease-in-out infinite' : undefined }} />
    </button>
  );
  const mini = (id: string, name: string, cx: number, feet: number, h: number, own = false) => (
    <button
      key={id}
      type="button"
      onClick={own ? tap('own') : () => setSaid(`${name}のページへ。`)}
      data-testid={own ? 'lab-own' : `lab-${id}`}
      style={{ position: 'absolute', left: `${cx * 100}%`, top: `${(feet - h) * 100}%`, height: `${h * 100}%`, aspectRatio: '1', transform: 'translateX(-50%)', background: 'none', border: 0, padding: 0, zIndex: Math.round(feet * 30) }}
    >
      {own && <span aria-hidden style={{ position: 'absolute', left: '50%', bottom: '-6%', width: '92%', height: '20%', transform: 'translateX(-50%)', borderRadius: '50%', border: '2px solid #ffd9a0', opacity: 0.9, animation: 'labRing 2.8s ease-out infinite' }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ac/sample/venus/${id}.webp`} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', animation: `labBob ${3.4 + (cx * 7) % 1.6}s ease-in-out infinite` }} />
      <span style={{ ...tagFont, position: 'absolute', left: '50%', top: '100%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', padding: '1px 10px 2px', fontSize: own ? 15 : 12, color: own ? '#2a1606' : '#fff8ea', background: own ? '#ffd9a0' : 'rgba(30,18,40,.72)', borderRadius: '3px 9px 4px 10px' }}>
        {own ? `${name}（じぶん）` : name}
      </span>
    </button>
  );
  return (
    <main style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#120c1c', touchAction: 'manipulation' }} data-testid="home-layout-lab" data-layout={next ? 'next' : 'now'}>
      <style>{`@keyframes labFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7%)}}@keyframes labBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3.5%)}}@keyframes labRing{0%{transform:translateX(-50%) scale(.7);opacity:.9}100%{transform:translateX(-50%) scale(1.35);opacity:0}}@media (prefers-reduced-motion: reduce){*{animation:none!important}}`}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ac/stage/venus.webp" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '60% 40%' }} />
      {/* the sky's planet: Venus's painting has none — the picker's painted planet goes here (design/spec/home-layout.md) */}
      <button type="button" onClick={tap('sky')} data-testid="lab-sky" style={{ ...tagFont, position: 'absolute', left: '24%', top: '15%', width: '24%', aspectRatio: '1', transform: 'translate(-50%, -50%)', borderRadius: '50%', border: '2px dashed rgba(255,248,234,.85)', background: 'radial-gradient(circle at 35% 30%, rgba(255,235,200,.55), rgba(190,120,150,.35))', color: '#fff8ea', fontSize: 13 }}>
        空の惑星
      </button>
      {thing('ride', at.ride, 440 / 363)}
      {thing('seat', at.seat, 440 / 396)}
      {OTHERS.map((o) => mini(o.id, o.name, o.cx, o.feet, o.h))}
      {mini('p1', 'あなた', OWN.cx, OWN.feet, OWN.h, true)}
      <button type="button" onClick={tap('bati')} data-testid="lab-bati" style={{ ...tagFont, position: 'absolute', right: 12, bottom: 14, width: 84, height: 84, borderRadius: '50%', border: 0, background: 'rgba(30,18,40,.78)', color: '#fff8ea', fontSize: 14, zIndex: 40 }}>
        バティ
      </button>
      <p style={{ ...tagFont, position: 'absolute', left: 12, right: 12, top: 'calc(env(safe-area-inset-top) + 10px)', margin: 0, padding: '8px 14px', background: 'rgba(30,18,40,.78)', color: '#fff8ea', fontSize: 15, lineHeight: 1.5, borderRadius: '4px 12px 5px 13px', zIndex: 50 }} data-testid="lab-said">
        {said}
      </p>
      <button type="button" onClick={() => setNext((v) => !v)} data-testid="lab-toggle" style={{ ...tagFont, position: 'absolute', left: 12, bottom: 'calc(env(safe-area-inset-bottom) + 14px)', padding: '10px 16px', border: 0, background: '#ffd9a0', color: '#2a1606', fontSize: 15, borderRadius: '4px 12px 5px 13px', zIndex: 50 }}>
        {next ? 'いまの配置を見る' : '新しい配置を見る'}
      </button>
    </main>
  );
}
