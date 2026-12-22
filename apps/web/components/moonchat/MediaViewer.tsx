'use client';

import { useEffect, useRef, useState } from 'react';
import { clampPan, clampZoom, shouldDismiss } from '@/lib/moonchat/attachMsg';
import type { CardItem } from '@/lib/moonchat/workCard';
import { BtnArt, crossGlyph } from './ButtonArt';
import { ATTACH_BTN_CSS } from './AttachBubble';
import { FONT } from './TypeLine';

/**
 * The simple full-screen viewer of an attachment (own or received): a picture (pinch to zoom, drag when zoomed, double-tap 1x / 2.5x), a video (the play control), a Bluena work (the picture and its title).
 * Closed by the back button or by pulling down from the unzoomed picture. NO download button (decision: nothing here lets a received picture leave the app by default; see ATTACHMENTS.md).
 */
const CREAM = '#fff6de';
export function MediaViewer({ item, onClose }: { item: CardItem | null; onClose: () => void }) {
  const [z, setZ] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dy, setDy] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ d: number; z: number } | null>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const last = useRef(0);
  useEffect(() => { setZ(1); setPan({ x: 0, y: 0 }); setDy(0); }, [item?.id]);
  useEffect(() => { if (!item) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [item, onClose]);
  if (!item) return null;
  const dist = () => { const a = [...pts.current.values()]; return a.length >= 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; };
  const W = () => box.current?.clientWidth ?? 400, H = () => box.current?.clientHeight ?? 700;
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) { start.current = { d: dist(), z }; drag.current = null; }
    else { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; const now = e.timeStamp; if (now - last.current < 300) { const nz = z > 1.05 ? 1 : 2.5; setZ(nz); setPan({ x: 0, y: 0 }); } last.current = now; }
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size >= 2 && start.current) { const nz = clampZoom(start.current.z * (dist() / Math.max(1, start.current.d))); setZ(nz); setPan((p) => ({ x: clampPan(p.x, nz, W()), y: clampPan(p.y, nz, H()) })); return; }
    const d = drag.current; if (!d) return;
    if (z > 1.01) setPan({ x: clampPan(d.px + e.clientX - d.x, z, W()), y: clampPan(d.py + e.clientY - d.y, z, H()) });
    else setDy(Math.max(0, e.clientY - d.y));
  };
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) start.current = null;
    if (pts.current.size === 0) { if (shouldDismiss(dy, z)) onClose(); setDy(0); drag.current = null; }
  };
  const video = !!item.videoUrl;
  return (
    <div ref={box} data-media-viewer onPointerDown={video ? undefined : down} onPointerMove={video ? undefined : move} onPointerUp={video ? undefined : up} onPointerCancel={video ? undefined : up} style={{ position: 'absolute', inset: 0, zIndex: 40, background: '#0b0a24f2', display: 'grid', placeItems: 'center', touchAction: 'none', fontFamily: FONT, color: CREAM, opacity: 1 - Math.min(0.5, dy / 400), userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}>
      <style>{ATTACH_BTN_CSS}</style>
      <button data-viewer-close aria-label="もどる" onPointerDown={(e) => e.stopPropagation()} onClick={onClose} style={{ position: 'absolute', left: 12, top: 12, width: 48, height: 48, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', zIndex: 2 }}><BtnArt kind="cancel" size={48} glyph={crossGlyph} /></button>
      {video ? (
        <video data-viewer-video src={item.videoUrl} controls playsInline autoPlay muted poster={item.imageUrl} style={{ maxWidth: '94%', maxHeight: '78%', borderRadius: 16, border: `4px solid ${CREAM}`, background: '#000' }} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img data-viewer-image src={item.imageUrl} alt="" draggable={false} style={{ maxWidth: '96%', maxHeight: '82%', objectFit: 'contain', borderRadius: 14, border: `4px solid ${CREAM}`, transform: `translate(${pan.x}px, ${pan.y + dy}px) scale(${z})`, transition: pts.current.size ? 'none' : 'transform .18s ease-out', pointerEvents: 'none', background: '#1d1633' }} />
      )}
      {!video && item.title && !item.media && <span style={{ position: 'absolute', bottom: 26, fontSize: 16, fontWeight: 700 }}>{item.title}</span>}
    </div>
  );
}
