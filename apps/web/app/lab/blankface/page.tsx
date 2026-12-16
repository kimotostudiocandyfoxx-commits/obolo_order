'use client';

/**
 * client 2026-12-16 — how a member's face sits on the shared poses: a spike comparing three methods on the same
 * members and poses (design/style-ac/rig/m43/blankface.md; pictures made offline by tools/blankface.py):
 *   now    today's face window (the member's whole face pasted into a window cut in the shared head)
 *   blank  a blank shared face (eyes, brows, nose, mouth painted out once per view) + the member's features as layers
 *   D      the member's own hood-down head (one painting with their hair) placed whole, the view's hood cloth on top
 *   /lab/blankface?m=p1|p2|p8   the member
 */
import { useEffect, useState } from 'react';

const VIEWS = ['front', 'q3', 'doya_armscross', 'doya_armscross@q3', 'doya_chinup', 'kime_peace', 're_shock'];
const METHODS = [
  { id: 'now', ja: 'いま（顔の窓）' },
  { id: 'blank', ja: '目鼻口を貼る' },
  { id: 'D', ja: '頭ごと＋フード' },
];

export default function Page() {
  const [m, setM] = useState('p1');
  useEffect(() => setM(new URLSearchParams(window.location.search).get('m') || 'p1'), []);
  return (
    <main style={{ minHeight: '100vh', background: '#efe7da', padding: 12, fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        {['p1', 'p2', 'p8'].map((id) => (
          <button key={id} onClick={() => setM(id)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: 0, background: id === m ? '#7a2a1f' : '#d8cbb7', color: id === m ? '#fff' : '#2b1d17' }}>
            {id}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        {METHODS.map((x) => (
          <div key={x.id} style={{ textAlign: 'center', fontSize: 13, color: '#2b1d17' }}>{x.ja}</div>
        ))}
        {VIEWS.flatMap((v) =>
          METHODS.map((x) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${v}-${x.id}`} alt={`${v} ${x.ja}`} src={`/rig/member-43/blankface/${m}-${v.replace('@', '_')}-${x.id}.webp`} style={{ width: '100%', borderRadius: 8 }} />
          )),
        )}
      </div>
    </main>
  );
}
