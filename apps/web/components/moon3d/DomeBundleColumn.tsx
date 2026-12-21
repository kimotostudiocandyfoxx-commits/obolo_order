'use client';
import { useEffect } from 'react';
import type { BrowseFolder, BrowseItem } from '@/lib/moon3d/domeBrowse';
import { BundleColumn } from '@/components/bluena/BundleColumn';
import { PL, TYPES, type TypeSet } from '@/lib/bluena/planetariumTheme';
import { ShelfThumb } from '@/components/bluena/BluenaShelf';

/**
 * The seated dome's expanded bundle column (owner 2026-12-21): the compact sheet's own BundleColumn drawn over the canvas, anchored to the tapped bundle icon's projected circle
 * (rows do not move while it is open: any gesture that starts outside it closes it, and that same gesture goes on as the normal row / folder scroll; the tap is swallowed).
 * Tap a member = the big view as before; edit mode = 'とりだす' under a plain bundle's members (drag-out is the compact sheet's menu / the dome's old drag).
 */
export function DomeBundleColumn({ colUi, edit, reduced, canvas, onClose, onPick, onTakeOut, suppress, pl }: { pl?: TypeSet | null;
  colUi: { folder: BrowseFolder; item: BrowseItem; anchor: { x: number; y: number; size: number }; bounds: { x: number; y: number; w: number; h: number } };
  edit: boolean; reduced: boolean; canvas: HTMLCanvasElement | null; onClose: () => void; onPick: (m: BrowseItem) => void; onTakeOut: (m: BrowseItem) => void; suppress: () => void;
}) {
  const versions = colUi.item.bundleKind === 'versions';
  const members = (colUi.item.members ?? []).map((m) => (versions ? { ...m, vmark: m.version } : m));
  const size = Math.max(54, Math.min(72, colUi.anchor.size * 0.9));
  useEffect(() => {
    if (!canvas) return;
    // capture: runs BEFORE the dome's own pointer handler, which still gets this very event (the gesture is not lost); only the tap is swallowed
    const down = () => { suppress(); onClose(); };
    canvas.addEventListener('pointerdown', down, true);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { canvas.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key); };
  }, [canvas, onClose, suppress]);
  return (
    <div data-dome-column-host style={{ position: 'absolute', inset: 0, zIndex: 24, pointerEvents: 'none' }}>
      <BundleColumn planetarium={!!pl} bundleId={colUi.item.id} anchor={colUi.anchor} bounds={colUi.bounds} itemSize={size} items={members} reduced={reduced}
        renderItem={(m) => (
          <span style={{ position: 'relative', display: 'grid', justifyItems: 'center', gap: 2 }}>
            <button data-pick={m.id} data-in-column aria-label={m.title} onClick={() => { if (!edit) onPick(m); }} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'block', touchAction: 'pan-y', WebkitTapHighlightColor: 'transparent' }}>
              <ShelfThumb item={m} size={size} editing={edit} />
            </button>
            {edit && !versions && <button data-take-out onClick={() => onTakeOut(m)} style={pl ? { minHeight: 30, padding: '0 10px', border: 'none', borderBottom: `1px solid ${PL.champagne}`, background: 'rgba(5,5,15,0.6)', color: PL.ivory, fontFamily: pl.ja, fontWeight: pl.jaWeight, fontSize: 11, letterSpacing: '0.2em', cursor: 'pointer' } : { minHeight: 30, padding: '0 12px', borderRadius: 999, border: '2px solid #5b4630', background: '#f8efd8', color: '#5b4630', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>とりだす</button>}
          </span>
        )} />
    </div>
  );
}
