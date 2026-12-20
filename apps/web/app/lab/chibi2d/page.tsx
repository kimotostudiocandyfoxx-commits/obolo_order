'use client';

import { useEffect, useState } from 'react';
import { labChibi2dRecord, pickChibi2d, type Chibi2dPick } from '@/lib/user/chibi2d';

/**
 * /lab/chibi2d: the per-user 2D chibi (≈4.3 heads, design/spec/chibi2d.md) of the FICTIONAL test people, at the plaza tap-card
 * friend size on a phone and on an iPad, next to the fallback (the 3D head's own front render). Material only: nothing in
 * production reads it (CHIBI2D_ENABLED is off); the lab forces it on. ?w=phone|ipad picks the frame width.
 */
const IDS = ['e01', 'e02', 'e03', 'e04', 'e05', 'e07', 'e09', 'e10', 'e11', 'e12', 'd03', 'd05'];
const FRAMES = { phone: { w: 390, card: 120 }, ipad: { w: 820, card: 180 } } as const;

function Figure({ pick, h }: { pick: Chibi2dPick; h: number }) {
  if (pick.kind === 'chibi2d') {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={pick.url} alt="" style={{ height: h, width: (h * pick.w) / pick.h, display: 'block', filter: 'drop-shadow(0 2px 2px #6b4a2e33)' }} />;
  }
  if (pick.kind === 'cards') {
    const s = h / pick.frame.h;
    return <div style={{ height: h, width: pick.frame.w * s, backgroundImage: `url(${pick.url})`, backgroundSize: `${pick.sheet.w * s}px ${pick.sheet.h * s}px`, backgroundPosition: `${-pick.frame.x * s}px 0` }} />;
  }
  return <div style={{ height: h, width: h * 0.66, borderRadius: 12, background: '#6b4a2e14' }} />;
}

export default function Chibi2dLab() {
  const [ok, setOk] = useState(false);
  const [frame, setFrame] = useState<keyof typeof FRAMES>('phone');
  const [has, setHas] = useState<Record<string, boolean>>({});
  const [big, setBig] = useState<string | null>(null);
  useEffect(() => {
    setOk(true);
    const w = new URLSearchParams(location.search).get('w');
    if (w === 'ipad' || w === 'phone') setFrame(w);
    // which test people have a 2D chibi yet (a missing file falls back to the 3D render)
    for (const id of IDS) {
      const im = new Image();
      im.onload = () => setHas((m) => ({ ...m, [id]: true }));
      im.onerror = () => setHas((m) => ({ ...m, [id]: false }));
      im.src = `/lab/chibi2d/${id}-t.webp`;
    }
  }, []);
  if (!ok) return null;
  const F = FRAMES[frame];
  return (
    <div style={{ minHeight: '100vh', background: '#fff6de', color: '#6b4a2e', padding: 16, fontFamily: "'Kaisei Decol', serif" }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 16 }}>2D chibi (material, not in production)</b>
        {(Object.keys(FRAMES) as (keyof typeof FRAMES)[]).map((k) => (
          <button key={k} onClick={() => setFrame(k)} style={{ padding: '4px 12px', borderRadius: 999, border: '2px solid #6b4a2e', background: k === frame ? '#6b4a2e' : 'transparent', color: k === frame ? '#fff6de' : '#6b4a2e', fontWeight: 700 }}>
            {k === 'phone' ? 'phone 390' : 'iPad 820'}
          </button>
        ))}
      </div>
      <div data-frame={frame} style={{ width: F.w, maxWidth: '100%', margin: '0 auto', background: '#f3e4c2', borderRadius: 18, padding: 12, boxSizing: 'border-box' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${F.card * 0.75}px, 1fr))`, gap: 10 }}>
          {IDS.map((id) => {
            const rec = labChibi2dRecord(id, !!has[id]);
            return (
              <button key={id} data-id={id} onClick={() => setBig(id)} style={{ border: 'none', background: '#fffaf0', borderRadius: 14, padding: '8px 4px 4px', display: 'grid', placeItems: 'center', boxShadow: '0 2px 0 #d9c49a', cursor: 'pointer' }}>
                <Figure pick={pickChibi2d(rec, F.card, { force: true })} h={F.card} />
                <span style={{ fontSize: 11, fontWeight: 700, marginTop: 2 }}>{id}{has[id] === false ? ' (3D)' : ''}</span>
              </button>
            );
          })}
        </div>
      </div>
      {big && (
        <div onClick={() => setBig(null)} style={{ position: 'fixed', inset: 0, background: '#00000066', display: 'grid', placeItems: 'center' }}>
          <div style={{ display: 'flex', gap: 24, background: '#fff6de', padding: 20, borderRadius: 20, alignItems: 'flex-end' }}>
            <div style={{ textAlign: 'center' }}>
              <Figure pick={pickChibi2d(labChibi2dRecord(big, !!has[big]), 384, { force: true })} h={384} />
              2D
            </div>
            <div style={{ textAlign: 'center' }}>
              <Figure pick={pickChibi2d(labChibi2dRecord(big, false), 384)} h={384} />
              3D render (fallback)
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
