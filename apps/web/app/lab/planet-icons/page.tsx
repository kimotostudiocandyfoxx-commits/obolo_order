'use client';

import { useEffect, useState } from 'react';
import { discIcon, iconColor, type IconStyle } from '@/components/planet/warp/discPaint';
import { WARP_ORDER } from '@/lib/planet/warp';

/**
 * /lab/planet-icons: the 8 planets + the Moon as the warp / sky / token icons draw them (member colours): each style ('old' = the first
 * painterly version, 'clean' = the default) large, then at 64 px on the cream HUD button, open and dimmed. For review.
 */
const STYLES: IconStyle[] = ['old', 'clean'];
export default function PlanetIconsLab() {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(true), []);
  if (!ok) return null;
  return (
    <div style={{ minHeight: '100vh', background: '#fff6de', color: '#6b4a2e', padding: 20, fontFamily: "'Kaisei Decol', serif" }}>
      {STYLES.map((st) => (
        <div key={st} data-style={st} style={{ marginBottom: 18 }}>
          <div style={{ fontWeight: 800, fontSize: 15, margin: '4px 0 8px' }}>{st === 'old' ? 'before (old)' : 'after (clean)'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
            {WARP_ORDER.map((id) => (
              <div key={id} style={{ textAlign: 'center', fontWeight: 700, fontSize: 12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={discIcon(id, 240, false, st)} alt="" style={{ width: 104, height: 104, display: 'block' }} />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 6 }}>
                  {[false, true].map((dim) => (
                    <span key={String(dim)} style={{ width: 64, height: 64, borderRadius: 999, background: '#fff6de', border: '2px solid #6b4a2e22', boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 5, boxSizing: 'border-box' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={discIcon(id, 108, dim, st)} alt="" style={{ width: '100%', height: '100%' }} />
                    </span>
                  ))}
                </div>
                {id} <span style={{ opacity: 0.6, fontSize: 10 }}>{iconColor(id)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
