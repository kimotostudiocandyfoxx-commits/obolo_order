'use client';

import { useKeyNav } from '@/lib/input/parity';
import { cardFrameForm, isForSale, onPurchase } from '@/lib/work/sale';
import { useEffect, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { SWIPE_PX, cardRect } from '@/lib/meadow/cutinLayout';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import { FRAME_CSS, FRAME_GEO, WingedContainer, frameBox } from '@/components/frame';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { FONT, INK, PAPER, Glyph } from './ui';
import { planetTheme } from '@/lib/planet/current';

/**
 * The big card of a room work, pattern A, drawn with the shared winged frame kit (components/frame WingedContainer: wooden ring, name plate,
 * small flapping wings; round or square from the shared setting). It zooms out of the room frame:
 *   visitor: tap the card = keep to Bluena (it flies into the pouch, +1 at once; no undo, client 2026-12-18); swipe = dismiss (it flies off in
 *     the swipe's direction)
 *   owner: no keep. Swipe UP = pin / unpin (a pin stamps on the card); long-press = two icon-only buttons fade in (pin, Moon = 月へもどす);
 *     any other swipe or a tap outside = close
 * shape: 'round' (default, the brush ring) or 'square' (the whole picture on a rounded-square mat), the viewer's setting.
 * Text is kept to the work's own title and author.
 */
export type CardWork = { id: string; title: string; image: string; pinned: boolean; /** 8 = for sale (a visitor sees the wrapped teaser; the first tap unwraps it: the mock purchase) */ price?: number | null };
type Phase = 'settle' | 'keep' | 'dismiss';

export function InteriorCard({ work, from, owner, author, shape = 'round', onClose, onKeep, onPin, onRecall }: {
  work: CardWork;
  shape?: 'round' | 'square';
  from: { x: number; y: number };
  owner: boolean;
  author: string;
  onClose: () => void;
  onKeep: (id: string) => void;
  onPin: (id: string) => void;
  onRecall: (id: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>('settle');
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [fling, setFling] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [pouch, setPouch] = useState({ x: 34, y: 34 });
  const downAt = useRef<{ x: number; y: number; t: number } | null>(null);
  const [tools, setTools] = useState(false);
  const [stamp, setStamp] = useState(0);
  const press = useRef<number | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    setSize({ w: window.innerWidth, h: window.innerHeight });
    const r = document.querySelector('[data-interior-pouch]')?.getBoundingClientRect();
    if (r && r.width) setPouch({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return () => timers.current.forEach(clearTimeout);
  }, []);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));

  const { cx, cy, d: d0 } = cardRect(size);
  // the kit's wings reach out beside the ring: keep the whole frame inside the width
  const d = Math.min(d0, (size.w - 16) / 1.6);
  const box = frameBox(d);
  const [unwrapped, setUnwrapped] = useState(false);
  const saleForm = !owner && isForSale(work.price) && !unwrapped;
  const keep = () => {
    if (phase !== 'settle') return;
    // a FOR-SALE work: the first tap unwraps it (mock purchase, hook onPurchase); the next tap keeps it
    if (saleForm) {
      playSe('reward');
      void onPurchase({ id: work.id, price: work.price });
      setUnwrapped(true);
      return;
    }
    playSe('confirm');
    onKeep(work.id);
    setPhase('keep');
    later(700, onClose);
  };
  const dismiss = (dx: number, dy: number) => {
    if (phase !== 'settle') return;
    playSe('swipe');
    // fly off the way it was swiped, far past the screen edge
    const l = Math.max(1, Math.hypot(dx, dy));
    setFling({ x: (dx / l) * size.w * 1.3, y: (dy / l) * size.h * 0.9 });
    setPhase('dismiss');
    later(420, onClose);
  };
  // keyboard / remote (input parity): Enter or Space = tap (visitor: unwrap / keep), Esc = throw it away down, arrows = flick that way
  useKeyNav({
    onEnter: () => (owner ? undefined : keep()),
    onEsc: () => dismiss(0, 90),
    onDir: (d) => dismiss(d === 'left' ? -90 : d === 'right' ? 90 : 0, d === 'up' ? -90 : d === 'down' ? 90 : 0),
  }, phase === 'settle');
  const kept = phase === 'keep';
  let tf = 'none';
  if (drag && phase === 'settle') tf = `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 30}deg)`;
  if (kept) tf = `translate(${pouch.x - cx}px, ${pouch.y - cy}px) scale(.08) rotate(-20deg)`;
  if (phase === 'dismiss' && fling) tf = `translate(${(drag?.dx ?? 0) + fling.x}px, ${(drag?.dy ?? 0) + fling.y}px) rotate(${fling.x / 18}deg) scale(.9)`;
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 8, overflow: 'hidden' }} data-testid="interior-card" data-phase={phase} onPointerDown={(e) => (stop(e), phase === 'settle' && dismiss(0, 1))}>
      <style>{THUMB_CSS + FRAME_CSS + '@keyframes ic-undo{from{transform:scaleX(1)}to{transform:scaleX(0)}}@keyframes ic-dim{from{opacity:0}to{opacity:1}}@keyframes ic-stamp{0%{transform:scale(2.2) rotate(-30deg);opacity:0}100%{transform:none;opacity:1}}@keyframes ic-zoom{0%{transform:translate(var(--fx),var(--fy)) scale(.18);opacity:0}30%{opacity:1}75%{transform:scale(1.05)}100%{transform:none;opacity:1}}@keyframes ic-sq{0%{transform:translate(calc(-50% + var(--fx)),calc(-50% + var(--fy))) scale(.2);opacity:0}35%{opacity:1}75%{transform:translate(-50%,-50%) scale(1.06)}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}'}</style>
      {/* a soft umber veil so the card reads (no blur, no glow) */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 48%, rgba(60,34,14,.34), rgba(60,34,14,.62))', opacity: kept || phase === 'dismiss' ? 0 : 1, transition: 'opacity .35s', animation: 'ic-dim .3s both', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: tf, transition: drag && phase === 'settle' ? 'none' : phase === 'dismiss' ? 'transform .42s cubic-bezier(.5,0,.9,.6)' : 'transform .55s cubic-bezier(.4,.1,.3,1)', pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', left: cx - box.w / 2, top: cy - d * FRAME_GEO.ring.cy, animation: 'ic-zoom .55s .03s cubic-bezier(.2,1.2,.4,1) both', ['--fx' as string]: `${from.x - cx}px`, ['--fy' as string]: `${from.y - cy}px` } as React.CSSProperties} data-testid="cutin-thumb">
          <WingedContainer d={d} src={work.image} title={work.title} theme={planetTheme()} shape={shape} speed={0.95} bob={false} sale={((f) => (f === 'plain' ? false : f))(cardFrameForm(work.price, window.location.search, owner))} unwrap={unwrapped} titleSize={[...work.title].length <= 8 ? Math.min(d * 0.088, (d * 0.7 * 0.64) / (Math.max(3, [...work.title].length) * 1.06)) : undefined} />
        </div>
        {work.pinned && (
          <div key={stamp} style={{ position: 'absolute', left: cx + d * 0.3, top: cy - d * 0.46, width: 40, height: 40, borderRadius: 99, background: PAPER, border: '2px solid #d9a94b', display: 'grid', placeItems: 'center', animation: stamp ? 'ic-stamp .45s cubic-bezier(.2,1.6,.4,1) both' : 'none' }} data-testid="interior-card-pin">
            <Glyph k="pin" size={24} />
          </div>
        )}
        <BrushDabs cx={cx} cy={cy} r={d / 2 + 12} n={30} seed={work.id.length * 7 + 3} />
        <div style={{ position: 'absolute', left: cx - 52, top: cy - d / 2 - 16, width: 104, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `${titleWeight(planetTheme())} 14px ${titleFamily(planetTheme())}`, border: '2px solid #d9a94b' }} data-testid="interior-card-author">
          {author}
        </div>
        <div
          style={{ position: 'absolute', left: cx - d / 2 - 7, top: cy - d / 2 - 7, width: d + 14, height: d + 14 + 40, pointerEvents: phase === 'settle' ? 'auto' : 'none', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => {
            stop(e);
            downAt.current = { x: e.clientX, y: e.clientY, t: performance.now() };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            // owner: a long-press shows the two icon tools
            if (owner) press.current = window.setTimeout(() => ((press.current = null), (downAt.current = null), setDrag(null), playSe('appear'), setTools(true)), 480);
          }}
          onPointerMove={(e) => {
            stop(e);
            const a = downAt.current;
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (press.current && Math.hypot(dx, dy) > 8) (clearTimeout(press.current), (press.current = null));
            setDrag({ dx, dy });
          }}
          onPointerUp={(e) => {
            stop(e);
            if (press.current) (clearTimeout(press.current), (press.current = null));
            const a = downAt.current;
            downAt.current = null;
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (owner && dy < -SWIPE_PX && Math.abs(dy) > Math.abs(dx) * 1.3) {
              // swipe up = pin / unpin: the card springs back, the pin stamps
              setDrag(null);
              setStamp((x) => x + 1);
              onPin(work.id);
            } else if (Math.hypot(dx, dy) > SWIPE_PX) dismiss(dx, dy);
            else if (!owner) (setDrag(null), keep());
            else setDrag(null);
          }}
          onPointerCancel={(e) => { stop(e); downAt.current = null; setDrag(null); if (press.current) (clearTimeout(press.current), (press.current = null)); }}
          data-testid="interior-card-hit"
        />
      </div>
      {owner && tools && phase === 'settle' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: cy + d / 2 + 48, display: 'flex', justifyContent: 'center', gap: 18, animation: 'ic-dim .3s both' }} onPointerDown={stop} data-testid="interior-card-tools">
          <IconTool onClick={() => (setStamp((x) => x + 1), onPin(work.id))} k="pin" label={work.pinned ? 'ピンをはずす' : 'ピンでとめる'} testid="card-pin" />
          <IconTool onClick={() => onRecall(work.id)} k="moon" label="月へもどす" testid="card-recall" />
        </div>
      )}
      {phase === 'keep' && (
        <svg width={size.w} height={size.h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
          <path d={`M${cx} ${cy} Q${(cx + pouch.x) / 2 - 60} ${(cy + pouch.y) / 2 - 60} ${pouch.x} ${pouch.y}`} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>
      )}
      {kept && <BrushDabs cx={pouch.x} cy={pouch.y} r={30} n={16} seed={11} />}
    </div>
  );
}

function IconTool({ k, onClick, label, testid }: { k: 'pin' | 'moon'; onClick: () => void; label: string; testid: string }) {
  return (
    <button aria-label={label} onClick={onClick} data-testid={testid} style={{ width: 56, height: 56, borderRadius: 99, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0 }}>
      <Glyph k={k} size={28} />
    </button>
  );
}
