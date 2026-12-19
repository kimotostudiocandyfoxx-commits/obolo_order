'use client';

import { PaintIcon, PaperCompass, PaperPlate, type UiVariant } from '@/components/sky/paperUi';
import { ensureFontCss } from './fonts';
import { Compass, Icon } from '@/components/sky/ui';
import { useEffect, useState } from 'react';
import { MEMBER_COLORS } from '@/lib/planet/memberColor';
import { setCurrentPlanet } from '@/lib/planet/current';

/** ?mode=ui in /lab/cutin-gallery: 3 variants (a paper pill, b ribbon, c wood plank) + the old look for the island title, the descend button and the edge chips / compass, on a Jupiter sky and a Mercury sea backdrop, at phone and iPad scale */
const VARS: (UiVariant)[] = ['old', 'a', 'b', 'c'];
const OLD_TOKEN: React.CSSProperties = { background: '#fff6de', color: '#6b4a2e', border: '2px solid #6b4a2e33', borderRadius: 999, boxShadow: '0 2px 0 #d9c49a', fontWeight: 700, padding: '6px 12px', lineHeight: 1 };

function Backdrop({ planet, children, k }: { planet: 'jupiter' | 'mercury'; children: React.ReactNode; k: number }) {
  const bg = planet === 'jupiter' ? 'linear-gradient(#c9bdf0,#f6d9d0 55%,#8fc77a)' : 'linear-gradient(#c9bdf0,#f6d9d0 35%,#7fd0cc 60%,#5fb8c4)';
  return <div style={{ background: bg, padding: 14, borderRadius: 12, display: 'grid', gap: 12, justifyItems: 'start', transform: `scale(${k})`, transformOrigin: '0 0', width: 400, height: 330 * 0.9 }}>{children}</div>;
}

function Set({ v, planet, accent }: { v: UiVariant; planet: 'jupiter' | 'mercury'; accent: string }) {
  const home = planet === 'jupiter' ? 'マイジュピター' : 'マイマーキュリー';
  const isl = planet === 'jupiter' ? 'ラーメンのジュピター' : 'ラーメンのマーキュリー';
  if (v === 'old') {
    return (
      <>
        <div style={{ ...OLD_TOKEN, fontSize: 14, padding: '8px 12px', background: '#e3b072', color: '#4a2e18' }}>{isl}</div>
        <div style={{ ...OLD_TOKEN, fontSize: 17, padding: '14px 24px', background: '#7fb85a', color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ filter: 'brightness(10)' }}><Icon k="down" size={20} /></span>{home}に降りる</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Compass /><div style={{ ...OLD_TOKEN, fontSize: 11, padding: '4px 8px' }}>ホーム</div><div style={{ ...OLD_TOKEN, fontSize: 11, padding: '4px 8px' }}>ゲーム</div></div>
      </>
    );
  }
  return (
    <>
      <PaperPlate v={v} size="m" accent={accent} icon={<PaintIcon k="island" size={20} />}>{isl}</PaperPlate>
      <PaperPlate v={v} size="l" hit accent={accent} icon={<PaintIcon k="cloudDown" size={26} />}>{home}に降りる</PaperPlate>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <PaperCompass accent={accent} />
        <PaperPlate v={v} size="s" hit icon={<PaintIcon k="home" size={16} />}>ホーム</PaperPlate>
        <PaperPlate v={v} size="s" hit>ゲーム</PaperPlate>
      </div>
    </>
  );
}

export function UiSheet() {
  const [ready, setReady] = useState(false);
  useEffect(() => { setCurrentPlanet('jupiter'); ensureFontCss(); void document.fonts?.load('700 20px "JupiterTitle"', 'ラーメンのジュピターに降りる北ホームゲーム').then(() => setReady(true), () => setReady(true)); }, []);
  if (!ready) return <main style={{ minHeight: '100vh' }} />;
  const acc = MEMBER_COLORS.fuji.hex, acc2 = MEMBER_COLORS.mint.hex;
  return (
    <main style={{ background: '#ece2cc', padding: 10, fontFamily: 'sans-serif', fontSize: 12, width: 1880 }} data-testid="ui-sheet">
      <div style={{ display: 'grid', gridTemplateColumns: `60px repeat(${VARS.length}, 415px) 60px repeat(2, 0px)`, gap: 12, alignItems: 'start' }}>
        {[['jupiter', acc, 1], ['mercury', acc2, 1], ['jupiter', acc, 1.25]].flatMap(([pl, ac, k], i) => (
          <div key={i} style={{ display: 'contents' }}>
            <div style={{ fontWeight: 700 }}>{pl as string}<br />{k === 1 ? 'phone' : 'iPad x1.25'}</div>
            {VARS.map((v) => (
              <div key={v}><div style={{ marginBottom: 3 }}>{v === 'old' ? 'old' : v === 'a' ? 'A paper pill' : v === 'b' ? 'B ribbon' : 'C wood plank'}</div>
                <Backdrop planet={pl as 'jupiter' | 'mercury'} k={k as number}><Set v={v} planet={pl as 'jupiter' | 'mercury'} accent={ac as string} /></Backdrop>
              </div>
            ))}
            <div /><div /><div />
          </div>
        ))}
      </div>
    </main>
  );
}
