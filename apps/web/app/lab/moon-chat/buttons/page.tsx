'use client';

import { BtnArt, CREAM, crossGlyph, kbGlyph, micGlyph, type BtnState, type BtnVariant } from '@/components/moonchat/ButtonArt';

/** LAB contact sheet of the painted composer buttons: 3 variants x states. /lab/moon-chat/buttons?calm=1 for the static (reduced-effects) rings. */
const ROWS: { name: string; kind: 'mic' | 'kb' | 'cancel'; state: BtnState; latched?: boolean }[] = [
  { name: 'mic idle', kind: 'mic', state: 'idle' },
  { name: 'mic pressed', kind: 'mic', state: 'pressed' },
  { name: 'mic listening (hold)', kind: 'mic', state: 'listening' },
  { name: 'mic listening (tap, latched)', kind: 'mic', state: 'listening', latched: true },
  { name: 'mic disabled', kind: 'mic', state: 'disabled' },
  { name: 'keyboard idle', kind: 'kb', state: 'idle' },
  { name: 'keyboard pressed', kind: 'kb', state: 'pressed' },
  { name: 'とりけし', kind: 'cancel', state: 'idle' },
];

export default function ButtonsSheet() {
  const calm = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('calm') === '1';
  return (
    <div style={{ minHeight: '100vh', background: '#3b2f63', color: CREAM, fontFamily: 'sans-serif', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto repeat(3, 1fr)', gap: '10px 14px', alignItems: 'center', maxWidth: 900, margin: '0 auto' }}>
        <span />
        {[1, 2, 3].map((v) => <b key={v} style={{ textAlign: 'center', fontSize: 15 }}>?btn={v}</b>)}
        {ROWS.map((r) => (
          <div key={r.name} style={{ display: 'contents' }}>
            <span style={{ fontSize: 12, maxWidth: 90 }}>{r.name}</span>
            {([1, 2, 3] as BtnVariant[]).map((v) => (
              <div key={v} style={{ display: 'grid', placeItems: 'center', padding: 4 }}>
                <BtnArt variant={v} kind={r.kind} state={r.state} size={r.kind === 'mic' ? 88 : r.kind === 'kb' ? 64 : 60} calm={calm} glyph={r.kind === 'mic' ? micGlyph(!!r.latched) : r.kind === 'kb' ? kbGlyph : crossGlyph} label={r.kind === 'cancel' ? 'とりけし' : undefined} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p style={{ textAlign: 'center', fontSize: 11, color: '#d8cdf5' }}>flat, no glow; ring pulses (static with ?calm=1)</p>
    </div>
  );
}
