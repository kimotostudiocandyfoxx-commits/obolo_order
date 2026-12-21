'use client';

import { useMemo, useState } from 'react';
import { mockCollection, viewOf, collageOf, type BrowseItem } from '@/lib/moon3d/collectionModel';
import { toggleSelect, WORKCARD_MAX, type CardItem } from '@/lib/moonchat/workCard';
import { FONT } from './TypeLine';
import { Round } from './WorkCardView';
import { BluenaIcon } from './BluenaButton';

/**
 * The Bluena picker (owner 12/21): a sheet that slides up from the bottom (<= 55% of the height, a soft dry-brush edge, no glow). Folder rows (a vertical
 * list; each row slides sideways with ROUND thumbnails; a bundle is a round collage), tap = select (a flat painted ring), 'おくる' sends, 'やめる' closes.
 * Up to 4 items per send (a bundle counts as one). Data + rows: lib/moon3d/collectionModel.ts (mock here). Adult / blocked items are never offered.
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
export const toCard = (b: BrowseItem): CardItem => (b.kind === 'bundle'
  ? { id: b.id, title: b.title, kind: 'bundle', collage: collageOf(b).map((m) => m.imageUrl!).filter(Boolean), count: b.members?.length ?? 0 }
  : { id: b.id, title: b.title, kind: b.kind, imageUrl: b.imageUrl });

export function BluenaSheet({ open, w, onSend, onClose, initialSel }: { open: boolean; w: number; onSend: (items: CardItem[]) => void; onClose: () => void; initialSel?: string[] }) {
  const rows = useMemo(() => viewOf(mockCollection(5)).map((f) => ({ ...f, items: f.items.slice(0, 30) })), []);
  const byId = useMemo(() => new Map(rows.flatMap((r) => r.items).map((i) => [i.id, i])), [rows]);
  const [sel, setSel] = useState<string[]>(initialSel ?? []);
  const size = w >= 700 ? 84 : 68;
  const send = () => { const items = sel.map((id) => byId.get(id)).filter((x): x is BrowseItem => !!x).map(toCard); if (items.length) { onSend(items); setSel([]); } };
  const close = () => { setSel([]); onClose(); };
  return (
    <div data-bluena-sheet data-open={open ? 1 : 0} aria-hidden={!open} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', zIndex: 20, transform: open ? 'translateY(0)' : 'translateY(104%)', transition: 'transform 260ms cubic-bezier(.2,.9,.3,1)', pointerEvents: open ? 'auto' : 'none', fontFamily: FONT, color: CREAM, display: 'flex', flexDirection: 'column' }}>
      {/* the soft dry-brush top edge (flat, uneven) */}
      <svg width="100%" height="16" viewBox="0 0 400 16" preserveAspectRatio="none" style={{ display: 'block', flex: 'none', marginBottom: -1 }} aria-hidden><path d="M0 16V9C20 4 40 10 70 6S130 3 170 8 240 10 290 5 360 4 400 8V16Z" fill="#232a63" /><path d="M0 9C20 4 40 10 70 6S130 3 170 8 240 10 290 5 360 4 400 8" stroke={CREAM} strokeOpacity=".55" strokeWidth="2" strokeDasharray="26 9 6 12" fill="none" vectorEffect="non-scaling-stroke" /></svg>
      <div style={{ flex: 1, minHeight: 0, background: '#232a63', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '4px 16px 2px' }}>
          <BluenaIcon size={26} /><b style={{ fontSize: 16 }}>ブルーナ</b>
          <span data-sel-count style={{ marginLeft: 'auto', fontSize: 13, opacity: 0.85 }}>{sel.length} / {WORKCARD_MAX}</span>
        </div>
        <div data-sheet-rows style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 0 6px', overscrollBehavior: 'contain' }}>
          {rows.map((r) => (
            <div key={r.id} style={{ padding: '6px 0 4px' }}>
              <div style={{ fontSize: 13, padding: '0 16px 4px', opacity: 0.9 }}>{r.title}</div>
              <div style={{ display: 'flex', gap: 14, overflowX: 'auto', padding: '6px 16px 6px', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}>
                {r.items.map((b) => { const c = toCard(b); const on = sel.includes(b.id); return (
                  <button key={b.id} data-pick={b.id} onClick={() => setSel((s) => toggleSelect(s, b.id))} aria-pressed={on} aria-label={b.title} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'grid', flex: 'none', touchAction: 'pan-x pan-y' }}><Round item={c} size={size} selected={on} /></button>
                ); })}
              </div>
            </div>
          ))}
        </div>
        <div style={{ flex: 'none', display: 'flex', gap: 10, justifyContent: 'flex-end', padding: '8px 16px max(10px, env(safe-area-inset-bottom))', borderTop: `1px solid ${CREAM}33` }}>
          <button data-sheet-cancel onClick={close} style={{ minHeight: 48, minWidth: 96, borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: FONT, fontSize: 16, cursor: 'pointer' }}>やめる</button>
          <button data-sheet-send onClick={send} disabled={!sel.length} style={{ minHeight: 48, minWidth: 120, borderRadius: 999, border: `2px solid ${NIGHT}`, background: sel.length ? CREAM : '#fff6de55', color: NIGHT, fontFamily: FONT, fontSize: 16, cursor: sel.length ? 'pointer' : 'default' }}>おくる{sel.length ? ` (${sel.length})` : ''}</button>
        </div>
      </div>
    </div>
  );
}
