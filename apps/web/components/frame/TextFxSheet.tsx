'use client';

import { useEffect, useRef, useState } from 'react';
import { ensureWords, paintWord, wordFontSpec, type TextFont, type TextFx } from './wordPaint';

/** ?mode=textfx in /lab/cutin-gallery: the words on fans and sails, font (Yusei Magic / Kaisei Decol Bold) x treatment (old / a / b), at the size they are shown (phone / iPad) */
const FANS = ['ラーメン', 'K-Pop', 'ねこ飯', 'イラスト'];
const SAILS = ['ボカロ', '弾き語り', 'K-POP'];
const FXS: TextFx[] = ['old', 'a', 'b'];
const FONTS: TextFont[] = ['yusei', 'kaisei'];
const CELL = 512;

function fanCanvas(word: string, fx: TextFx, font: TextFont): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = CELL;
  const g = c.getContext('2d')!;
  g.translate(CELL / 2, CELL / 2);
  const r = CELL * 0.44;
  const grad = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#fffaf0'); grad.addColorStop(1, '#f3e6c8');
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = CELL * 0.03; g.strokeStyle = '#c98b42'; g.stroke();
  // fit: one line, the word as large as the face allows (the app's fanFit rule: one line for short words)
  const rx = r * 0.78, ry = r * 0.78;
  let fs = Math.round(ry * 0.85);
  g.font = wordFontSpec(fs, font);
  const w = g.measureText(word).width;
  if (w > rx * 2) fs = Math.max(14, Math.floor(fs * (rx * 2) / w));
  paintWord(g, [word], fs, () => fs * 0.04, { fx, font, seed: word.length * 7 + fs, ink: '#4a3020' });
  return c;
}
function sailCanvas(word: string, fx: TextFx, font: TextFont): HTMLCanvasElement {
  const S = 2, W = 256, H = 160;
  const c = document.createElement('canvas');
  c.width = W * S; c.height = H * S;
  const g = c.getContext('2d')!;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.beginPath(); g.moveTo(10, 14); g.quadraticCurveTo(W / 2, 24, W - 10, 14); g.lineTo(W - 18, H - 22); g.quadraticCurveTo(W / 2, H - 6, 14, H - 18); g.closePath();
  g.fillStyle = '#fbf1da'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#8a5a34'; g.stroke();
  let fs = word.length > 4 ? 46 : 58;
  g.font = wordFontSpec(fs, font);
  while (g.measureText(word).width > W - 56 && fs > 22) g.font = wordFontSpec((fs -= 2), font);
  g.translate(W / 2, H / 2);
  paintWord(g, [word], fs, () => 2, { fx, font, seed: word.length * 11 + fs, ink: '#6b4226' });
  return c;
}

function Shown({ src, w, h }: { src: HTMLCanvasElement; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.clearRect(0, 0, w, h);
    g.drawImage(src, 0, 0, w, h); // the atlas minified to its on-screen size (what the GPU does with the mips)
  }, [src, w, h]);
  return <canvas ref={ref} width={w} height={h} style={{ display: 'block' }} />;
}

export function TextFxSheet({ wide = false }: { wide?: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { void Promise.all(FONTS.map((f) => ensureWords([...FANS, ...SAILS], f))).then(() => setReady(true)); }, []);
  if (!ready) return <main style={{ minHeight: '100vh', background: '#d9c49a' }} />;
  const phone = 72, ipad = 118;
  return (
    <main style={{ background: '#d9c49a', padding: 10, width: wide ? 1500 : 1380, fontFamily: 'sans-serif', fontSize: 12 }} data-testid="textfx-sheet">
      <div style={{ display: 'grid', gridTemplateColumns: `130px repeat(${FANS.length}, ${ipad + 8}px) repeat(${FANS.length}, ${phone + 8}px) repeat(${SAILS.length}, 150px)`, gap: 6, alignItems: 'center' }}>
        <div />
        {FANS.map((w) => <div key={'i' + w}>iPad {w}</div>)}
        {FANS.map((w) => <div key={'p' + w}>phone {w}</div>)}
        {SAILS.map((w) => <div key={'s' + w}>sail {w}</div>)}
        {FONTS.flatMap((font) => FXS.map((fx) => (
          <div key={font + fx} style={{ display: 'contents' }}>
            <div style={{ fontWeight: 700 }}>{font === 'yusei' ? 'Yusei Magic' : 'Kaisei Decol'}<br />{fx}</div>
            {FANS.map((w) => <Shown key={'i' + w} src={fanCanvas(w, fx, font)} w={ipad} h={ipad} />)}
            {FANS.map((w) => <Shown key={'p' + w} src={fanCanvas(w, fx, font)} w={phone} h={phone} />)}
            {SAILS.map((w) => <Shown key={'s' + w} src={sailCanvas(w, fx, font)} w={150} h={94} />)}
          </div>
        )))}
      </div>
    </main>
  );
}
