'use client';

import { useEffect, useState } from 'react';
import { coreActive } from '@/lib/core/flag';
import { expiryLine, expiryNote, getAvatarPrice, getMana, manaText, settleLines, type ManaInfo, type SettleLine } from '@/lib/core/mana';
import { ManaHistory } from './ManaHistory';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { FONT, type Tokens } from './theme';

/**
 * The balance chip (stage 6A): a small brush plate with the spendable mana. Tap it for the detail: the mana put aside while an avatar is being made, and the settle lines
 * (what the avatar really cost and what went back). Renders nothing unless the core is on and the member has (or had) mana: a member of a core without mana sees no chip.
 * No ranking, no totals of others. Mount it anywhere with the screen's tokens.
 */
export function ManaChip({ t }: { t: Tokens }) {
  const [m, setM] = useState<ManaInfo | null>(null);
  const [max, setMax] = useState({ figure: 0, head: 0 });
  const [open, setOpen] = useState(false);
  const [hist, setHist] = useState(false);
  useEffect(() => {
    if (!coreActive()) return;
    let live = true;
    void getMana().then((r) => { if (live && r.ok) setM(r.value); });
    void getAvatarPrice().then((r) => { if (live && r.ok && r.value.open) setMax({ figure: r.value.figureMaxTenths, head: r.value.head3dMaxTenths }); });
    return () => { live = false; };
  }, []);
  if (!m || (m.totalTenths <= 0 && m.heldTenths <= 0 && m.history.length === 0)) return null;
  const lines: SettleLine[] = settleLines(m.history, max);
  const line = { margin: 0, fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.6, color: t.plateInk } as const;
  return (
    <div data-mana style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <BrushPlate as="button" seed={64} fill={t.plate} line={t.plateLine} r={16} data-mana-chip aria-expanded={open} onClick={() => setOpen((o) => !o)} style={{ display: 'inline-block', padding: '4px 12px', background: 'none', border: 0, cursor: 'pointer', minHeight: 36 }}>
        <span style={{ fontFamily: FONT, fontWeight: 900, fontSize: 14, color: t.plateInk }}>マナ {manaText(m.totalTenths)}</span>
        {m.expiry?.warn != null && <span data-mana-attn role="img" aria-label="なくなる マナが あるよ" style={{ display: 'inline-block', width: 8, height: 8, marginLeft: 6, borderRadius: 8, background: t.ring, border: `1.5px solid ${t.plateLine}`, verticalAlign: 'middle' }} />}
      </BrushPlate>
      {open && (
        <div data-mana-scrim onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(5,5,20,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22 }}>
          <BrushPlate seed={67} fill={t.plate} line={t.plateLine} r={20} data-mana-detail style={{ padding: '14px 18px', width: '100%', maxWidth: 360 }}>
            <p style={{ ...line, fontWeight: 900, fontSize: 15 }}>マナ {manaText(m.totalTenths)}</p>
            {m.heldTenths > 0 && <p data-mana-held style={line}>つくっている あいだ {manaText(m.heldTenths)} とっておくよ</p>}
            {lines.map((l) => (
              <div key={l.key} data-mana-settle style={{ marginTop: 8 }}>
                <p style={{ ...line, fontWeight: 700 }}>{l.label}　−{manaText(l.chargedTenths)}</p>
                <p style={{ ...line, fontSize: 13 }}>{l.backTenths !== null ? `もどった ${manaText(l.backTenths)}　` : ''}のこり {manaText(l.balanceAfterTenths)}</p>
              </div>
            ))}
            {m.expiry && m.expiry.soon.length > 0 && (
              <div data-mana-expiry style={{ marginTop: 8 }}>
                {m.expiry.soon.map((e) => <p key={e.at} data-mana-expiry-line={e.warn ?? ''} style={{ ...line, fontSize: 13 }}>{expiryLine(e)}</p>)}
              </div>
            )}
            {m.heldTenths <= 0 && lines.length === 0 && <p style={line}>まだ つかっていないよ</p>}
            {m.expiry && <p data-mana-note style={{ ...line, fontSize: 12, marginTop: 8 }}>{expiryNote(m.expiry.months)}</p>}
            <button type="button" data-cta="mana-history" onClick={() => { setOpen(false); setHist(true); }} style={{ marginTop: 8, minHeight: 44, width: '100%', border: 0, background: 'none', fontFamily: FONT, fontWeight: 900, fontSize: 15, color: t.plateInk, cursor: 'pointer', textDecoration: 'underline' }}>きろくを みる</button>
            <button type="button" data-mana-close onClick={() => setOpen(false)} style={{ marginTop: 12, minHeight: 44, width: '100%', border: 0, background: 'none', fontFamily: FONT, fontWeight: 900, fontSize: 15, color: t.plateInk, cursor: 'pointer' }}>とじる</button>
          </BrushPlate>
        </div>
      )}
      {hist && <ManaHistory t={t} onClose={() => setHist(false)} />}
    </div>
  );
}
