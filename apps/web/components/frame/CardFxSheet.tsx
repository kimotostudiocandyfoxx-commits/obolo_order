'use client';

import { useEffect, useState } from 'react';
import { WingedContainer } from './WingedContainer';
import { FRAME_CSS } from './WingedContainer';
import type { CardFx } from './FrameDeco';
import { setCurrentPlanet } from '@/lib/planet/current';
import { ensureFontCss } from './fonts';

/** ?mode=cardfx2 in /lab/cutin-gallery: the big winged frame, old vs A (refined gilt) vs B (+ brush ring) vs C (+ paper), Jupiter and Mercury, normal and for sale */
const V: CardFx[] = ['old', 'a', 'b', 'c'];
const WINGS = ['old', 'a', 'b'] as const;
export function CardFxSheet() {
  const [ready, setReady] = useState(false);
  useEffect(() => { ensureFontCss(); void document.fonts?.load('700 20px "JupiterTitle"', 'ラーメンの星').then(() => setReady(true), () => setReady(true)); }, []);
  if (!ready) return <main style={{ minHeight: '100vh' }} />;
  const rows: { theme: string; src: string; sale: false | 'b'; label: string }[] = [
    { theme: 'jupiter', src: '/planets/cast/croco/art.webp', sale: false, label: 'Jupiter' },
    { theme: 'mercury', src: '/planets/cast/croco/jacket-2.webp', sale: false, label: 'Mercury' },
    { theme: 'jupiter', src: '/planets/cast/ebi/art.webp', sale: 'b', label: 'Jupiter for sale' },
  ];
  return (
    <main style={{ background: 'linear-gradient(#c9bdf0,#f6d9d0 60%,#9fcf8a)', padding: 16, width: 1700 }} data-testid="cardfx-sheet">
      <style>{FRAME_CSS}</style>
      <div style={{ display: 'grid', gridTemplateColumns: `90px repeat(${V.length}, 400px)`, gap: 14, alignItems: 'center' }}>
        <div />
        {V.map((v) => <div key={v} style={{ fontWeight: 700 }}>{v === 'old' ? 'old' : v === 'a' ? 'A refined gilt' : v === 'b' ? 'B + brush ring' : 'C + brush ring + paper'}</div>)}
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'contents' }}>
            <div style={{ fontWeight: 700 }}>{r.label}</div>
            {V.map((v) => (
              <div key={v} style={{ position: 'relative', height: 470, display: 'grid', placeItems: 'center' }}>
                {r.theme === 'jupiter' ? <JW v={v} r={r} /> : <MW v={v} r={r} />}
              </div>
            ))}
          </div>
        ))}
      </div>
      <h3 style={{ margin: '24px 0 8px' }}>wings (frame craft B): old art / A layered rounded / B layered slim</h3>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${WINGS.length * 2}, 330px)`, gap: 10 }}>
        {['jupiter', 'mercury'].flatMap((th) => WINGS.map((w) => (
          <div key={th + w} style={{ position: 'relative', height: 400, display: 'grid', placeItems: 'center' }}>
            <div style={{ position: 'absolute', top: 0, fontWeight: 700 }}>{th} wing {w}</div>
            <Planet id={th}><WingedContainer d={230} src={th === 'jupiter' ? '/planets/cast/croco/art.webp' : '/planets/cast/croco/jacket-2.webp'} title={th === 'jupiter' ? 'ラーメンの星' : '夜明けの海'} theme={th} bob={false} deco="b" wing={w} /></Planet>
          </div>
        )))}
      </div>
    </main>
  );
}
function Planet({ id, children }: { id: string; children: React.ReactNode }) { setCurrentPlanet(id); return <>{children}</>; }
const JW = ({ v, r }: { v: CardFx; r: { src: string; sale: false | 'b' } }) => <Planet id="jupiter"><WingedContainer d={260} src={r.src} title="ラーメンの星" theme="jupiter" bob={false} sale={r.sale} deco={v} /></Planet>;
const MW = ({ v, r }: { v: CardFx; r: { src: string } }) => <Planet id="mercury"><WingedContainer d={260} src={r.src} title="夜明けの海" theme="mercury" bob={false} deco={v} /></Planet>;
