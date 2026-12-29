'use client';

import { useEffect, useState } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { jumpToast, pickerRow, planetById, type JumpMode, type SkyPlanet } from '@/lib/moon3d/planets';
import { destRow, type Destination } from '@/lib/moon3d/destinations';

/**
 * The planet-jump picker (opened by a tap on a planet in the plaza sky): the released planets' icons in a row, the tapped one centred and biggest,
 * a single "いく" button and a back. Flat cream card, no glow. Lab default (trial): "いく" emits `planetJump` and shows "ジュピターへ(ためし)" but does not leave;
 * ?jump=1 (real) navigates to the planet's route, and only from this button.
 */
export function PlanetJump({ id, mode, onClose, compact, rocket }: { id: string; mode: JumpMode; onClose: () => void; compact: boolean; /** the ROCKET journey (owner 2026-12-29): the destinations (lib/moon3d/destinations.ts: the released planets + the Earth) and a button 「のる」 that hands the choice to the rocket; absent = the old 「いく」 jump */ rocket?: { onGo: (d: Destination) => void; /** the planet the rocket leaves (never offered); default the Moon */ here?: string; /** the hero is already inside the rocket: the back button lets them out */ inside?: boolean } }) {
  const [sel, setSel] = useState(id);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => setSel(id), [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const dr = rocket ? destRow(sel, undefined, rocket.here ?? 'moon') : null;
  const row: { id: string; nameJa: string; icon: string | null }[] = dr ? dr.row : pickerRow(sel).row;
  const cur = rocket ? (dr!.row.find((d) => d.id === sel) ?? dr!.row[0]) : planetById(sel);
  if (!cur) return null;
  const go = () => {
    if (rocket) { rocket.onGo(cur as Destination); return; }
    try { window.dispatchEvent(new CustomEvent('planetJump', { detail: { id: cur.id, route: cur.route, mode } })); } catch { /* no window */ }
    if (mode === 'real') { window.location.assign(cur.route); return; }
    setToast(jumpToast(cur as SkyPlanet));
    window.setTimeout(() => { setToast(null); onClose(); }, 1800);
  };
  const big = compact ? 96 : 120, small = compact ? 56 : 68;
  return (
    <div data-planet-jump style={{ position: 'absolute', inset: 0, zIndex: 35, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: compact ? 24 : 40, fontFamily: FONT, color: INK, background: 'rgba(8,10,36,0.38)', touchAction: 'none' }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: CREAM, border: `2px solid ${INK}44`, borderRadius: 24, padding: '16px 22px 18px', boxShadow: `0 3px 0 ${INK}22`, minWidth: compact ? 260 : 340, textAlign: 'center' }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', justifyContent: 'center', minHeight: big }}>
          {row.map((p) => {
            const on = p.id === cur.id, s = on ? big : small;
            return (
              <button key={p.id} data-planet-icon={p.id} aria-label={p.nameJa} onClick={() => setSel(p.id)} style={{ width: s, height: s, padding: 0, border: 'none', background: 'none', cursor: 'pointer', opacity: on ? 1 : 0.6 }}>
                {p.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.icon} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block' }} />
                ) : (
                  // no painted icon (the Earth): a plain flat disc, no glow
                  <span aria-hidden style={{ display: 'block', width: '88%', height: '88%', margin: '6%', borderRadius: '50%', background: 'radial-gradient(circle at 38% 34%, #cfe6f7 0%, #9cc8e8 55%, #86b6a0 100%)', border: `2px solid ${INK}33` }} />
                )}
              </button>
            );
          })}
        </div>
        <div style={{ fontWeight: 800, fontSize: 18, margin: '8px 0 12px' }}>{cur.nameJa}</div>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button data-planet-back onClick={onClose} aria-label={rocket?.inside ? 'おりる' : 'もどる'} style={{ minWidth: 64, height: 56, display: 'grid', placeItems: 'center', borderRadius: 28, border: `2px solid ${INK}44`, background: CREAM, color: INK, fontFamily: FONT, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 18 18" style={{ verticalAlign: 'middle' }}><path d="M11 3 L5 9 L11 15" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button data-planet-go onClick={go} style={{ minWidth: 150, height: 56, borderRadius: 28, border: 'none', background: '#f4b24a', color: INK, fontFamily: FONT, fontSize: 20, fontWeight: 800, cursor: 'pointer', boxShadow: `0 3px 0 ${INK}33` }}>{rocket ? 'のる' : 'いく'}</button>
        </div>
      </div>
      {toast && <div data-planet-toast style={{ position: 'absolute', top: '16%', left: '50%', transform: 'translateX(-50%)', background: CREAM, border: `2px solid ${INK}44`, borderRadius: 18, padding: '10px 20px', fontSize: 18, fontWeight: 700 }}>{toast}</div>}
    </div>
  );
}
