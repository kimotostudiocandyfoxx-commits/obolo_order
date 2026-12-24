'use client';

import { useCallback, useEffect, useState } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { expiryLine, expiryNote, getMana, getManaExpiry, getManaHistory, manaText, rowView, type ExpiryInfo, type ExpiryItem, type ManaHistoryItem } from '@/lib/core/mana';
import { Backdrop, PlateButton } from './ui';
import { FONT, TOKENS, type Tokens } from './theme';

/**
 * 「マナの きろく」 (stage 6A-2): the member's own mana, newest first. Each row: when (Japan time), what for (simple words), the amount, and the TOTAL after it.
 * While an avatar is being made, the mana set aside shows on its own line. The dates mana ends on come from the core (months, days, dates); nothing is counted here.
 * Only the member's own rows; no other member is ever named. Works from 88 at the start up to many rows ('もっと みる').
 */
const PAGE = 30;
export function ManaHistory({ t = TOKENS.night, onClose }: { t?: Tokens; onClose: () => void }) {
  const [rows, setRows] = useState<ManaHistoryItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [held, setHeld] = useState(0);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ex, setEx] = useState<ExpiryInfo | null>(null);
  const [all, setAll] = useState<ExpiryItem[] | null>(null);
  const load = useCallback(async (offset: number) => {
    setBusy(true);
    const r = await getManaHistory({ limit: PAGE, offset });
    setBusy(false);
    if (!r.ok) { setBad(true); return; }
    setRows((o) => (offset === 0 ? r.value.items : [...(o ?? []), ...r.value.items]));
    setMore(r.value.hasMore);
    setHeld(r.value.heldTenths);
    setTotal(r.value.totalTenths);
  }, []);
  useEffect(() => {
    let live = true;
    void load(0);
    void getMana().then((r) => { if (live && r.ok && r.value.expiry) setEx(r.value.expiry); });
    return () => { live = false; };
  }, [load]);
  const soon = all ?? ex?.soon ?? [];
  const line = { margin: 0, fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.6, color: t.plateInk } as const;
  return (
    <div data-mana-history role="dialog" aria-label="マナの きろく" style={{ position: 'fixed', inset: 0, zIndex: 70, display: 'flex', flexDirection: 'column', background: t.bg, color: t.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={t} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(14px,env(safe-area-inset-top)) 16px max(14px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box' }}>
        <h1 style={{ margin: '6px 4px 0', fontWeight: 900, fontSize: 26, lineHeight: 1.3, overflowWrap: 'anywhere' }}>マナの きろく</h1>
        <BrushPlate seed={81} fill={t.plate} line={t.plateLine} r={18} data-mana-top style={{ padding: '10px 14px' }}>
          <p style={{ ...line, fontWeight: 900, fontSize: 18 }} data-mana-now>いまの マナ　{manaText(total)}</p>
          {held > 0 && <p data-mana-held style={line}>つくっている あいだ {manaText(held)} とっておくよ</p>}
          {soon.length > 0 && (
            <div data-mana-expiry style={{ marginTop: 6 }}>
              {soon.map((e) => <p key={e.at} data-mana-expiry-line={e.warn ?? ''} style={{ ...line, fontSize: 14, overflowWrap: 'anywhere' }}>{expiryLine(e)}</p>)}
              {ex && ex.dates > soon.length && !all && (
                <button type="button" data-cta="expiry-all" onClick={() => void getManaExpiry().then((r) => { if (r.ok) setAll(r.value.items); })} style={{ minHeight: 44, minWidth: 44, border: 0, background: 'none', padding: '0 4px', fontFamily: FONT, fontWeight: 900, fontSize: 14, color: t.plateInk, cursor: 'pointer', textDecoration: 'underline' }}>ぜんぶ みる</button>
              )}
            </div>
          )}
        </BrushPlate>
        <div data-mana-list style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch' }}>
          {bad && <p data-mana-error style={{ margin: '8px 4px', fontWeight: 700 }}>つながらないよ</p>}
          {rows === null && !bad && <p style={{ margin: '8px 4px', opacity: 0.8 }}>…</p>}
          {rows && rows.length === 0 && <p data-mana-empty style={{ margin: '8px 4px', fontWeight: 700 }}>まだ きろくは ないよ</p>}
          {rows && rows.map((h, i) => {
            const v = rowView(h);
            return (
              <div key={`${h.at}:${i}`} data-mana-row={h.reason} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between', padding: '10px 6px', minHeight: 56, borderBottom: `1px solid ${t.dotOff}`, boxSizing: 'border-box' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div data-row-title style={{ fontWeight: 900, fontSize: 16, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{v.title}</div>
                  <div style={{ fontSize: 13, color: t.sub, lineHeight: 1.5 }}>{v.when}</div>
                  {v.note && <div data-row-note style={{ fontSize: 13, color: t.sub, lineHeight: 1.5, overflowWrap: 'anywhere' }}>{v.note}</div>}
                </div>
                <div style={{ textAlign: 'right', flex: 'none' }}>
                  <div data-row-amount style={{ fontWeight: 900, fontSize: 18, lineHeight: 1.3 }}>{v.amount}</div>
                  <div data-row-balance style={{ fontSize: 13, color: t.sub, lineHeight: 1.5 }}>{v.balance}</div>
                </div>
              </div>
            );
          })}
          {more && <div style={{ padding: '10px 0' }}><PlateButton t={t} seed={82} primary={false} disabled={busy} onClick={() => void load(rows?.length ?? 0)} data-cta="mana-more">もっと みる</PlateButton></div>}
          <p data-mana-footer style={{ margin: '12px 4px 6px', fontSize: 13, lineHeight: 1.6, color: t.sub, overflowWrap: 'anywhere' }}>{ex ? expiryNote(ex.months) : ''}</p>
        </div>
        <PlateButton t={t} seed={83} onClick={onClose} data-cta="mana-close">もどる</PlateButton>
      </div>
    </div>
  );
}
