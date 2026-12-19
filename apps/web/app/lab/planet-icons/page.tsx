'use client';

import { useEffect, useState } from 'react';
import { discIcon, iconColor, type IconStyle, type MercuryVariant } from '@/components/planet/warp/discPaint';
import { WARP_ORDER } from '@/lib/planet/warp';

/**
 * /lab/planet-icons: the 8 planets + the Moon as the warp / sky / token icons draw them (member colours, clean style), without and with the
 * content motif, large and at 64 px on the cream HUD button, open and dimmed; and Mercury's A / B / C. For review (?planeticon=old for the first style).
 */
const ROWS: { st: IconStyle; motif: boolean; label: string }[] = [{ st: 'water', motif: true, label: 'watercolour (default, owner 12/19)' }, { st: 'clean', motif: false, label: 'procedural, motif off' }, { st: 'clean', motif: true, label: 'procedural, motif on (?planeticon=proc)' }];
export default function PlanetIconsLab() {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(true), []);
  if (!ok) return null;
  return (
    <div style={{ minHeight: '100vh', background: '#fff6de', color: '#6b4a2e', padding: 20, fontFamily: "'Kaisei Decol', serif" }}>
      <div data-mercury-variants style={{ marginBottom: 22 }}>
        <div style={{ fontWeight: 800, fontSize: 15, margin: '4px 0 8px' }}>水星 A / B / C (?mercuryicon=a|b|c, default a)</div>
        <div style={{ display: 'flex', gap: 34, alignItems: 'flex-end' }}>
          {(['a', 'b', 'c'] as MercuryVariant[]).map((mv) => (
            <div key={mv} style={{ textAlign: 'center', fontWeight: 700 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={discIcon('mercury', 256, false, 'clean', mv)} alt="" style={{ width: 150, height: 150, display: 'block' }} />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 6 }}>
                {[false, true].map((dim) => (
                  <span key={String(dim)} style={{ width: 64, height: 64, borderRadius: 999, background: '#fff6de', border: '2px solid #6b4a2e22', boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 5, boxSizing: 'border-box' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={discIcon('mercury', 108, dim, 'clean', mv)} alt="" style={{ width: '100%', height: '100%' }} />
                  </span>
                ))}
              </div>
              {mv.toUpperCase()}
            </div>
          ))}
        </div>
      </div>
      {ROWS.map(({ st, motif, label }) => (
        <div key={label} data-row={label} style={{ marginBottom: 18 }}>
          <div style={{ fontWeight: 800, fontSize: 15, margin: '4px 0 8px' }}>{label}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
            {WARP_ORDER.map((id) => (
              <div key={id} style={{ textAlign: 'center', fontWeight: 700, fontSize: 12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={discIcon(id, 240, false, st, undefined, motif)} alt="" style={{ width: 104, height: 104, display: 'block' }} />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 6 }}>
                  {[false, true].map((dim) => (
                    <span key={String(dim)} style={{ width: 64, height: 64, borderRadius: 999, background: '#fff6de', border: '2px solid #6b4a2e22', boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 5, boxSizing: 'border-box' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={discIcon(id, 108, dim, st, undefined, motif)} alt="" style={{ width: '100%', height: '100%' }} />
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
