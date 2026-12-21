'use client';

import { useMemo, type ReactNode } from 'react';
import type { BrowseItem } from '@/lib/moon3d/collectionModel';
import { columnLayout, COLUMN, type Anchor, type Rect } from '@/lib/bluena/bundleColumn';
import { LETTER_FONT, TAG, tagOutline, smoothPath, shelfHash } from '@/lib/bluena/shelfStyle';

/**
 * The expanded bundle column (owner 2026-12-21): the bundle's items unfold as a VERTICAL column beside the bundle's round icon, on a hand-painted plate (flat, slightly darker than the
 * sky, a cream dry-brush edge) joined to the icon by a small painted notch. 0.2 s unfold (items slide out from the icon and fade in by scale; `reduced` = instant). Scrolls inside
 * when long (<= 60 % of the area, faded top / bottom edges). It overlays the rows (never pushes them). Used by the compact sheet and, over the canvas, by the seated dome browser.
 * Pure layout: lib/bluena/bundleColumn.ts. The items are drawn by `renderItem` (the host owns selection / edit).
 */
export function BundleColumn({ anchor, items, bounds, itemSize, renderItem, onWhole, whole, reduced = false, bundleId, onGestureInside, planetarium = false }: { /** the seated planetarium: a dark matte plate with one champagne hairline (no brush) */ planetarium?: boolean;
  anchor: Anchor; items: readonly BrowseItem[]; bounds: Rect; itemSize: number; renderItem: (it: BrowseItem, i: number) => ReactNode;
  /** send mode: the 'まるごと えらぶ' button (selects the bundle as ONE) */
  onWhole?: () => void; whole?: boolean; reduced?: boolean; bundleId: string; onGestureInside?: () => void;
}) {
  const L = useMemo(() => columnLayout({ anchor, count: items.length, itemSize, bounds, headerH: onWhole ? 46 : 0 }), [anchor, items.length, itemSize, bounds, onWhole]);
  const d = useMemo(() => smoothPath(tagOutline(shelfHash(bundleId), L.w, L.h, 26, 1.8, 10)), [bundleId, L.w, L.h]);
  const ox = L.notchEdge === 'left' ? 0 : L.w;
  const nd = L.notchEdge === 'left' ? `M1 ${L.notchY - 11}L${-COLUMN.notch} ${L.notchY}L1 ${L.notchY + 11}Z` : `M${L.w - 1} ${L.notchY - 11}L${L.w + COLUMN.notch} ${L.notchY}L${L.w - 1} ${L.notchY + 11}Z`;
  const fade = L.scrollable ? 'linear-gradient(transparent 0, #000 16px, #000 calc(100% - 16px), transparent 100%)' : undefined;
  return (
    <div data-column={bundleId} data-side={L.side} data-dir={L.dir} data-scrollable={L.scrollable ? 1 : 0} onPointerDown={onGestureInside} style={{ position: 'absolute', left: L.x, top: L.y, width: L.w, height: L.h, zIndex: 6, pointerEvents: 'auto', transformOrigin: `${ox}px ${L.notchY}px`, animation: reduced ? undefined : `colUnfold ${COLUMN.unfoldMs}ms ease-out both` }}>
      <style>{'@keyframes colUnfold{from{opacity:0;transform:scale(.5,.35)}to{opacity:1;transform:none}}@keyframes colItem{from{opacity:0;transform:translateY(-14px) scale(.6)}to{opacity:1;transform:none}}'}</style>
      {planetarium ? (
        <svg aria-hidden width={L.w} height={L.h} viewBox={`0 0 ${L.w} ${L.h}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}>
          <rect x="0.5" y="0.5" width={L.w - 1} height={L.h - 1} fill="rgba(6,6,20,0.88)" stroke="#d8bf8a" strokeWidth="1" />
          <path d={L.notchEdge === 'left' ? `M0.5 ${L.notchY - 8}L${-8} ${L.notchY}L0.5 ${L.notchY + 8}` : `M${L.w - 0.5} ${L.notchY - 8}L${L.w + 8} ${L.notchY}L${L.w - 0.5} ${L.notchY + 8}`} fill="none" stroke="#d8bf8a" strokeWidth="1" />
        </svg>
      ) : (
      <svg aria-hidden width={L.w} height={L.h} viewBox={`0 0 ${L.w} ${L.h}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}>
        <path d={d} transform="translate(2 4)" fill="rgba(8,8,40,.45)" />
        <path d={nd} fill="#171c58" stroke="#f6ecd2" strokeWidth="2.4" strokeLinejoin="round" strokeOpacity=".8" />
        <path d={d} fill="#171c58" stroke="#f6ecd2" strokeWidth="2.6" strokeLinejoin="round" strokeOpacity=".85" />
        <path d={nd} fill="#171c58" />
        <path d={d} fill="none" stroke="#f6ecd2" strokeOpacity=".35" strokeWidth="1.4" strokeDasharray="14 6 4 8" transform={`translate(${L.w / 2} ${L.h / 2}) scale(${(L.w - 12) / L.w} ${(L.h - 12) / L.h}) translate(${-L.w / 2} ${-L.h / 2})`} />
      </svg>
      )}
      <div data-column-scroll style={{ position: 'absolute', inset: COLUMN.pad - 2, overflowY: L.scrollable ? 'auto' : 'hidden', overflowX: 'hidden', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', scrollbarWidth: 'none', maskImage: fade, WebkitMaskImage: fade, display: 'flex', flexDirection: 'column', gap: COLUMN.gap, alignItems: 'center', padding: '2px 0' }}>
        {onWhole && (
          <button data-column-whole aria-pressed={whole} onClick={onWhole} style={{ flex: 'none', minHeight: 44, padding: '0 12px', borderRadius: 999, border: `2px solid ${TAG.outline}`, background: whole ? '#ffd67a' : TAG.paper, color: TAG.outline, fontFamily: LETTER_FONT, fontWeight: 700, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', touchAction: 'manipulation' }}>{whole ? 'まるごと えらんだ' : 'まるごと えらぶ'}</button>
        )}
        {items.map((m, i) => (
          <div key={m.id} data-column-item={m.id} style={{ flex: 'none', animation: reduced ? undefined : `colItem ${COLUMN.unfoldMs}ms ease-out ${Math.min(i, 8) * 16}ms both` }}>{renderItem(m, i)}</div>
        ))}
      </div>
    </div>
  );
}
