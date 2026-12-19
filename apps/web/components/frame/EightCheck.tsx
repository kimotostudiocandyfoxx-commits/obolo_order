'use client';

import { useEffect, useState } from 'react';
import { fillInkCentred, inkCentreOffset } from '@/lib/frame/eightMark';
import { loadTitleFont, titleFamily } from './fonts';

/**
 * ?mode=eight in /lab/cutin-gallery: the pixel test for the numeral 8 (R131). Every canvas renderer of the 8 (WebGL idle atlas, room atlas + coin, the DOM frame's
 * canvas) calls fillInkCentred; this page draws it with each theme's face and the fallback stacks, at several sizes and DPRs, measures the ink bounding box
 * and publishes the worst offset from the circle's centre (fraction of the coin's diameter) in `window.__eightCheck` (scripts/screens/eight.mjs asserts <= 1 %).
 */
const FACES = [
  { id: 'jupiter', css: () => titleFamily('jupiter') },
  { id: 'mercury', css: () => titleFamily('mercury') },
  { id: 'kaisei-serif', css: () => "'Kaisei Decol', serif" },
  { id: 'sans', css: () => 'sans-serif' },
  { id: 'serif', css: () => 'serif' },
];
const SIZES = [24, 48, 96, 200];
const DPRS = [1, 1.5, 2, 3];

export function EightCheck() {
  const [rows, setRows] = useState<{ face: string; size: number; dpr: number; dx: number; dy: number }[] | null>(null);
  useEffect(() => {
    void Promise.all([loadTitleFont('jupiter', '8'), loadTitleFont('mercury', '8')]).then(() => {
      const old: number[] = [];
      const out: { face: string; size: number; dpr: number; dx: number; dy: number }[] = [];
      for (const f of FACES) for (const size of SIZES) for (const dpr of DPRS) {
        const px = Math.ceil(size * dpr), c = document.createElement('canvas');
        c.width = c.height = px;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.scale(dpr, dpr);
        g.fillStyle = '#000';
        g.font = `900 ${size * 0.66}px ${f.css()}`;
        fillInkCentred(g, '8', size / 2, size / 2);
        const r = inkCentreOffset(g.getImageData(0, 0, px, px).data, px, px, (_r, _g, _b, a) => a > 16);
        out.push({ face: f.id, size, dpr, dx: r?.dx ?? 9, dy: r?.dy ?? 9 });
        // the OLD way (textAlign center, baseline middle, a nudge up) for the before / after comparison
        const g2 = c.getContext('2d', { willReadFrequently: true })!;
        g2.setTransform(1, 0, 0, 1, 0, 0);
        g2.clearRect(0, 0, px, px);
        g2.scale(dpr, dpr);
        g2.fillStyle = '#000';
        g2.font = `900 ${size * 0.66}px ${f.css()}`;
        g2.textAlign = 'center';
        g2.textBaseline = 'middle';
        g2.fillText('8', size / 2, size / 2 - size * 0.02);
        const r2 = inkCentreOffset(g2.getImageData(0, 0, px, px).data, px, px, (_r, _g, _b, a) => a > 16);
        old.push(Math.max(Math.abs(r2?.dx ?? 9), Math.abs(r2?.dy ?? 9)));
      }
      (window as unknown as { __eightCheck?: unknown }).__eightCheck = { worst: Math.max(...out.map((r) => Math.max(Math.abs(r.dx), Math.abs(r.dy)))), oldWorst: Math.max(...old), rows: out };
      setRows(out);
    });
  }, []);
  return (
    <main style={{ padding: 12, fontFamily: 'sans-serif', fontSize: 12, background: '#eee' }} data-testid="eight-check">
      {rows ? `worst offset ${(Math.max(...rows.map((r) => Math.max(Math.abs(r.dx), Math.abs(r.dy)))) * 100).toFixed(2)} % of the coin (${rows.length} cases)` : 'running'}
      {rows && <Visual />}
    </main>
  );
}

/** before / after, zoomed: the coin (phone 30 px, iPad 60 px, dpr 2) with the centre cross; left old centring, right the ink-box centring */
function Visual() {
  const cases = [['jupiter', 30], ['jupiter', 60], ['mercury', 30], ['mercury', 60]] as const;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 300px)', gap: 10, marginTop: 10 }} data-testid="eight-visual">
      {cases.flatMap(([th, size]) => [false, true].map((neu) => (
        <canvas key={th + size + neu} width={300} height={300} ref={(c) => {
          if (!c) return;
          const g = c.getContext('2d')!, S = 300, k = S / size;
          g.clearRect(0, 0, S, S);
          const fam = titleFamily(th);
          g.fillStyle = '#fff6de'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 6, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#c8a06a'; g.lineWidth = 8; g.stroke();
          g.fillStyle = '#4a3220';
          g.font = `900 ${size * 0.66 * k}px ${fam}`;
          if (neu) fillInkCentred(g, '8', S / 2, S / 2);
          else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('8', S / 2, S / 2 - S * 0.02); }
          g.strokeStyle = 'rgba(220,40,40,.7)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke();
          g.fillStyle = '#222'; g.font = '14px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
          g.fillText(`${th} ${size}px ${neu ? 'after' : 'before'}`, 6, 4);
        }} />
      )))}
    </div>
  );
}
