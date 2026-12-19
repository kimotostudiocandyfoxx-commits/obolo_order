'use client';

import { useEffect, useState } from 'react';
import { TREATMENTS, OPEN_MIN, SHOWN_K, ensureWords, paintWord, pickTreatment, scoreTreatment, wordFontSpec, type Treatment } from './wordPaint';

/**
 * ?mode=kanji in /lab/cutin-gallery: the legibility test for DENSE kanji at the real on-screen glyph sizes (near ~60 px, mid ~30 px). For every word it scores each
 * treatment (counter openness, lib/text/counters.ts) and the one the painter picks; `window.__kanjiCheck` = { rows, worstPicked } is asserted by scripts/screens/kanji.mjs.
 */
export const DENSE = ['激辛', '味噌', '二郎系', '画', '麺', '醤油', '豚骨', '塩', 'ペン画', 'スケボー', 'ラーメン', '濃厚', '魚介', '鶏白湯'];
export const SIZES = [30, 60];
type Row = { word: string; px: number; scores: number[]; picked: number; openness: number; defaultOpenness: number };
const idOf = (t: Treatment) => `${t.font}/${t.fx}${t.track ? '+' + t.track : ''}`;

export function KanjiCheck() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    void ensureWords(DENSE).then(() => {
      const out: Row[] = [];
      for (const word of DENSE) for (const px of SIZES) {
        const lines = [word], scores = TREATMENTS.map((t) => scoreTreatment(lines, px, t));
        const t = pickTreatment(lines, Math.round(px / SHOWN_K)), picked = TREATMENTS.findIndex((x) => x === t);
        out.push({ word, px, scores, picked, openness: scores[picked], defaultOpenness: scores[0] });
      }
      (window as unknown as { __kanjiCheck?: unknown }).__kanjiCheck = { rows: out, min: OPEN_MIN, worstPicked: Math.min(...out.map((r) => r.openness)), worstDefault: Math.min(...out.map((r) => r.defaultOpenness)), treatments: TREATMENTS.map(idOf) };
      setRows(out);
    });
  }, []);
  return (
    <main style={{ padding: 12, fontFamily: 'sans-serif', fontSize: 12, background: '#eee' }} data-testid="kanji-check">
      {rows && <Faces />}
      {rows ? rows.map((r) => <div key={r.word + r.px}>{r.word} {r.px}px: {r.scores.map((x) => x.toFixed(2)).join(' / ')} - picked {idOf(TREATMENTS[r.picked])}</div>) : 'running'}
    </main>
  );
}

const CELL = 512;
/** a fan face as the atlas draws it (512 px cell), the word fitted the way the sprites do, painted with `pick` (the picked treatment) or the old look (Yusei + thin line) */
function face(word: string, neu: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = CELL;
  const g = c.getContext('2d')!;
  g.translate(CELL / 2, CELL / 2);
  const r = CELL * 0.44;
  g.fillStyle = '#f7ecd2'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = CELL * 0.03; g.strokeStyle = '#c98b42'; g.stroke();
  const rx = r * 0.78;
  let fs = Math.round(r * 0.78 * 0.85);
  g.font = wordFontSpec(fs, 'yusei');
  const w = g.measureText(word).width;
  if (w > rx * 2) fs = Math.max(14, Math.floor((fs * rx * 2) / w));
  if (neu) paintWord(g, [word], fs, () => fs * 0.04, { adapt: true, seed: 3 });
  else paintWord(g, [word], fs, () => fs * 0.04, { fx: 'd', font: 'yusei', adapt: false, seed: 3 });
  return c;
}
function Faces() {
  const sizes = [118, 64];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `60px repeat(${DENSE.length - 4}, 126px)`, gap: 4, margin: '8px 0', background: '#d9c49a', padding: 6, width: 'max-content' }} data-testid="kanji-faces">
      {[['before', false], ['after', true]].flatMap(([lab, neu]) => sizes.map((sz) => (
        <div key={String(lab) + sz} style={{ display: 'contents' }}>
          <div>{lab as string}<br />{sz}px</div>
          {DENSE.slice(0, DENSE.length - 4).map((wd) => (
            <canvas key={wd} width={sz} height={sz} ref={(cv) => { if (!cv) return; const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, sz, sz); g.drawImage(face(wd, !!neu), 0, 0, sz, sz); }} />
          ))}
        </div>
      )))}
    </div>
  );
}
