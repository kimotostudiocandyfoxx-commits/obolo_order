'use client';

import { useEffect, useMemo, useState } from 'react';
import { counterOpenness } from '@/lib/text/counters';
import { ensureWords, paintWord, wordFontSpec, TEXT_FONTS, type TextFont, type TextFx } from './wordPaint';

/**
 * ?mode=textfx in /lab/cutin-gallery: the six text treatments for the words on fans and sails (R131), each drawn at the size it is shown (phone / iPad) with its
 * counter-openness score (lib/text/counters.ts: how much of the glyph holes / gaps stays paper-light; 1 = all open). The real fans in the plaza take the same
 * flags: ?textfont=kaisei|yusei|zenmaru|yujiboku|mochiy|kurenaido  ?textfx=old|a|b|c|d|e|f
 */
const FANS = ['メカ', 'ペン画', 'スケボー', 'ラーメン', 'K-Pop', 'イラスト'];
export const PATTERNS: { id: string; name: string; font: TextFont; fx: TextFx }[] = [
  { id: 'now', name: 'now (Kaisei + b)', font: 'kaisei', fx: 'b' },
  { id: 'A', name: 'A Kaisei Decol Bold, thin line', font: 'kaisei', fx: 'd' },
  { id: 'B', name: 'B Yusei Magic, thin line', font: 'yusei', fx: 'd' },
  { id: 'C', name: 'C Zen Maru Gothic Bold, clean', font: 'zenmaru', fx: 'c' },
  { id: 'D', name: 'D Yuji Boku brush, thin line', font: 'yujiboku', fx: 'd' },
  { id: 'E', name: 'E Mochiy Pop, cream sticker', font: 'mochiy', fx: 'e' },
  { id: 'F', name: 'F Zen Kurenaido, soft line', font: 'kurenaido', fx: 'f' },
];
const CELL = 256;

function fanFace(word: string, fx: TextFx, font: TextFont, ink = true): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = CELL;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.translate(CELL / 2, CELL / 2);
  const r = CELL * 0.44;
  g.fillStyle = '#f7ecd2';
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = CELL * 0.03; g.strokeStyle = '#c98b42'; g.stroke();
  const rx = r * 0.78;
  let fs = Math.round(r * 0.78 * 0.85);
  g.font = wordFontSpec(fs, font);
  const w = g.measureText(word).width + (['c', 'd', 'e', 'f'].includes(fx) ? fs * 0.04 * (word.length - 1) : 0);
  if (w > rx * 2) fs = Math.max(14, Math.floor((fs * rx * 2) / w));
  if (ink) paintWord(g, [word], fs, () => fs * 0.04, { fx, font, seed: word.length * 7 + fs, ink: '#4a3020' });
  else { g.font = wordFontSpec(fs, font); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(word, 0, fs * 0.04); }
  return c;
}
function score(word: string, fx: TextFx, font: TextFont) {
  const fin = fanFace(word, fx, font).getContext('2d')!.getImageData(0, 0, CELL, CELL).data;
  const ref = fanFace(word, fx, font, false).getContext('2d')!.getImageData(0, 0, CELL, CELL).data;
  const bare = fanFace('', fx, font, false).getContext('2d')!.getImageData(0, 0, CELL, CELL).data;
  const m = new Uint8Array(CELL * CELL), l = new Uint8Array(CELL * CELL);
  for (let i = 0; i < CELL * CELL; i++) {
    m[i] = ref[i * 4] < 90 && bare[i * 4] > 150 ? 1 : 0; // bare glyph fill (black on the face)
    l[i] = fin[i * 4] > 215 && fin[i * 4 + 1] > 200 ? 1 : 0; // still paper-light
  }
  return counterOpenness(m, l, CELL, CELL, Math.max(2, Math.round(CELL * 0.022))).openness;
}

function Shown({ src, w }: { src: HTMLCanvasElement; w: number }) {
  return <canvas width={w} height={w} style={{ display: 'block' }} ref={(c) => { if (!c) return; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, w, w); g.drawImage(src, 0, 0, w, w); }} />;
}

export function TextFxSheet() {
  const [ready, setReady] = useState(false);
  useEffect(() => { void Promise.all(TEXT_FONTS.map((f) => ensureWords(FANS, f))).then(() => setReady(true)); }, []);
  const rows = useMemo(() => (!ready ? [] : PATTERNS.map((p) => {
    const sc = FANS.map((w) => score(w, p.fx, p.font));
    return { p, sc, mean: sc.reduce((a, b) => a + b, 0) / sc.length };
  })), [ready]);
  useEffect(() => { (window as unknown as { __textfxScores?: unknown }).__textfxScores = rows.map((r) => ({ id: r.p.id, mean: +r.mean.toFixed(3), sc: r.sc.map((x) => +x.toFixed(2)) })); }, [rows]);
  if (!ready) return <main style={{ minHeight: '100vh', background: '#d9c49a' }} />;
  const ipad = 118, phone = 64;
  return (
    <main style={{ background: '#d9c49a', padding: 10, width: 1330, fontFamily: 'sans-serif', fontSize: 12 }} data-testid="textfx-sheet">
      <div style={{ display: 'grid', gridTemplateColumns: `150px repeat(${FANS.length}, ${ipad + 4}px) repeat(${FANS.length}, ${phone + 4}px)`, gap: 4, alignItems: 'center' }}>
        <div />
        {FANS.map((w) => <div key={'i' + w}>iPad {w}</div>)}
        {FANS.map((w) => <div key={'p' + w}>phone {w}</div>)}
        {rows.map(({ p, sc, mean }) => (
          <div key={p.id} style={{ display: 'contents' }}>
            <div style={{ fontWeight: 700 }}>{p.name}<br />open {(mean * 100).toFixed(0)}%</div>
            {FANS.map((w, k) => <div key={'i' + w}><Shown src={fanFace(w, p.fx, p.font)} w={ipad} /><small>{(sc[k] * 100).toFixed(0)}%</small></div>)}
            {FANS.map((w) => <Shown key={'p' + w} src={fanFace(w, p.fx, p.font)} w={phone} />)}
          </div>
        ))}
      </div>
    </main>
  );
}
