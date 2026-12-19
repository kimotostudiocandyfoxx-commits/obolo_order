'use client';

import { useEffect, useState } from 'react';
import { discIcon, iconColor } from '@/components/planet/warp/discPaint';
import { WARP_ORDER } from '@/lib/planet/warp';

/** /lab/planet-icons: the 8 planets + the Moon as the warp / sky icons draw them (member colours), open and dimmed, for review */
export default function PlanetIconsLab() {
  const [items, setItems] = useState<{ id: string; on: string; dim: string; col: string }[]>([]);
  useEffect(() => setItems(WARP_ORDER.map((id) => ({ id, on: discIcon(id, 240), dim: discIcon(id, 240, true), col: iconColor(id) }))), []);
  return (
    <div style={{ minHeight: '100vh', background: '#fff6de', color: '#6b4a2e', padding: 24, fontFamily: "'Kaisei Decol', serif" }}>
      {[false, true].map((dim) => (
        <div key={String(dim)} style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginBottom: 20 }}>
          {items.map((i) => (
            <div key={i.id} style={{ textAlign: 'center', fontWeight: 700, fontSize: 14 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dim ? i.dim : i.on} alt="" style={{ width: 120, height: 120, display: 'block' }} />
              {i.id} <span style={{ fontSize: 11, opacity: 0.7 }}>{i.col}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
