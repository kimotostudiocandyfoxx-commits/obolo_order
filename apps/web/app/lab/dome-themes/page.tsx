'use client';
import { useEffect, useRef } from 'react';
import { DOME_STYLES, DOME_THEMES, angToPx, paintDomeBackground, type DomeStyleId } from '@/lib/bluena/domeThemes';

/** /lab/dome-themes: the five cosmic dome themes side by side (the background painting as the seated view sees it: +-30 deg across, the floor to 90 deg up); ?w=2048 painting width */
function Sheet({ id }: { id: DomeStyleId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const W = 2048, H = 1024, src = document.createElement('canvas'); src.width = W; src.height = H;
    paintDomeBackground(src.getContext('2d')!, id, W, H);
    const a = angToPx(-30, 90, W, H), b = angToPx(30, -4, W, H), c = ref.current!; c.width = b.x - a.x; c.height = b.y - a.y;
    c.getContext('2d')!.drawImage(src, a.x, a.y, c.width, c.height, 0, 0, c.width, c.height);
  }, [id]);
  const T = DOME_THEMES[id];
  return (<figure style={{ margin: 0, display: 'grid', gap: 6, width: 200 }}><canvas ref={ref} data-theme-sheet={id} style={{ width: 200, height: 'auto', borderRadius: 8, border: '2px solid #5b4630' }} /><figcaption style={{ font: '700 13px sans-serif', color: '#f6ecd2' }}>{id}. {T.nameJa}<br /><span style={{ fontWeight: 400, opacity: 0.8 }}>{T.name}</span></figcaption></figure>);
}
export default function DomeThemesLab() {
  return <main style={{ minHeight: '100vh', background: '#14122e', padding: 16, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start' }}>{DOME_STYLES.map((id) => <Sheet key={id} id={id} />)}</main>;
}
