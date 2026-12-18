'use client';

import { useEffect, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { SWIPE_PX, UNDO_MS, cardRect } from '@/lib/meadow/cutinLayout';
import { CutinTitle } from '@/components/meadow/cutin/CutinBand';
import { BrushDabs, THUMB_CSS, ThumbRing } from '@/components/meadow/cutin/ThumbRing';
import { BrushChip, FONT, INK, PAPER, Glyph } from './ui';

/**
 * The big round card of a room work, pattern A (the meadow tap card's look: ThumbRing + BrushDabs + CutinTitle, reused):
 *   visitor: tap the card = keep to Bluena (it flies into the pouch, +1 at once, a 2 s 「もどす」 chip); swipe = dismiss (it flies off in
 *     the swipe's direction)
 *   owner: the card shows ピン / 月へもどす chips instead of keep; swipe or tap outside = close
 */
export type CardWork = { id: string; title: string; image: string; pinned: boolean };
type Phase = 'settle' | 'keep' | 'undo' | 'dismiss';

export function InteriorCard({ work, from, owner, author, onClose, onKeep, onUnkeep, onPin, onRecall }: {
  work: CardWork;
  from: { x: number; y: number };
  owner: boolean;
  author: string;
  onClose: () => void;
  onKeep: (id: string) => void;
  onUnkeep: (id: string) => void;
  onPin: (id: string) => void;
  onRecall: (id: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>('settle');
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [fling, setFling] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [pouch, setPouch] = useState({ x: 34, y: 34 });
  const downAt = useRef<{ x: number; y: number; t: number } | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    setSize({ w: window.innerWidth, h: window.innerHeight });
    const r = document.querySelector('[data-interior-pouch]')?.getBoundingClientRect();
    if (r && r.width) setPouch({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return () => timers.current.forEach(clearTimeout);
  }, []);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));

  const { cx, cy, d } = cardRect(size);
  const keep = () => {
    if (phase !== 'settle') return;
    playSe('confirm');
    onKeep(work.id);
    setPhase('keep');
    later(650, () => setPhase('undo'));
    later(650 + UNDO_MS, onClose);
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
  const undo = () => {
    playSe('cancel');
    timers.current.forEach(clearTimeout);
    timers.current = [];
    onUnkeep(work.id);
    setPhase('settle');
  };

  const kept = phase === 'keep' || phase === 'undo';
  let tf = 'none';
  if (drag && phase === 'settle') tf = `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 30}deg)`;
  if (kept) tf = `translate(${pouch.x - cx}px, ${pouch.y - cy}px) scale(.08) rotate(-20deg)`;
  if (phase === 'dismiss' && fling) tf = `translate(${(drag?.dx ?? 0) + fling.x}px, ${(drag?.dy ?? 0) + fling.y}px) rotate(${fling.x / 18}deg) scale(.9)`;
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 8, overflow: 'hidden' }} data-testid="interior-card" data-phase={phase} onPointerDown={(e) => (stop(e), phase === 'settle' && dismiss(0, 1))}>
      <style>{THUMB_CSS + '@keyframes ic-undo{from{transform:scaleX(1)}to{transform:scaleX(0)}}@keyframes ic-dim{from{opacity:0}to{opacity:1}}'}</style>
      {/* a soft umber veil so the card reads (no blur, no glow) */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 48%, rgba(60,34,14,.18), rgba(60,34,14,.46))', opacity: kept || phase === 'dismiss' ? 0 : 1, transition: 'opacity .35s', animation: 'ic-dim .3s both', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: tf, transition: drag && phase === 'settle' ? 'none' : phase === 'dismiss' ? 'transform .42s cubic-bezier(.5,0,.9,.6)' : 'transform .55s cubic-bezier(.4,.1,.3,1)', pointerEvents: 'none' }}>
        <ThumbRing cx={cx} cy={cy} d={d} src={work.image} from={from} />
        <BrushDabs cx={cx} cy={cy} r={d / 2 + 12} n={30} seed={work.id.length * 7 + 3} />
        <CutinTitle cx={cx} top={cy + d / 2 - 36} title={work.title} shown={99} out={false} seed={work.id.length + 1} />
        <div style={{ position: 'absolute', left: cx - 52, top: cy - d / 2 - 16, width: 104, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `800 14px ${FONT}`, border: '2px solid #d9a94b' }} data-testid="interior-card-author">
          {author}
        </div>
        <div
          style={{ position: 'absolute', left: cx - d / 2 - 7, top: cy - d / 2 - 7, width: d + 14, height: d + 14 + 40, pointerEvents: phase === 'settle' ? 'auto' : 'none', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => { stop(e); downAt.current = { x: e.clientX, y: e.clientY, t: performance.now() }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { stop(e); const a = downAt.current; if (a) setDrag({ dx: e.clientX - a.x, dy: e.clientY - a.y }); }}
          onPointerUp={(e) => {
            stop(e);
            const a = downAt.current;
            downAt.current = null;
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (Math.hypot(dx, dy) > SWIPE_PX) dismiss(dx, dy);
            else if (!owner) (setDrag(null), keep());
            else setDrag(null);
          }}
          onPointerCancel={(e) => { stop(e); downAt.current = null; setDrag(null); }}
          data-testid="interior-card-hit"
        />
      </div>
      {!owner && phase === 'settle' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: cy + d / 2 + 46, textAlign: 'center', color: PAPER, font: `700 13px ${FONT}`, textShadow: `0 1px 0 ${INK}`, pointerEvents: 'none', animation: 'ic-dim .4s .3s both' }}>
          タップでブルーナにしまう ／ スワイプでとじる
        </div>
      )}
      {owner && phase === 'settle' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: cy + d / 2 + 44, display: 'flex', justifyContent: 'center', gap: 12, animation: 'ic-dim .35s .25s both' }} onPointerDown={stop}>
          <BrushChip onClick={() => onPin(work.id)} testid="card-pin" active={work.pinned}>
            <Glyph k="pin" />
            {work.pinned ? 'ピンをはずす' : 'ピンでとめる'}
          </BrushChip>
          <BrushChip onClick={() => onRecall(work.id)} testid="card-recall">
            <Glyph k="moon" />
            月へもどす
          </BrushChip>
        </div>
      )}
      {phase === 'keep' && (
        <svg width={size.w} height={size.h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
          <path d={`M${cx} ${cy} Q${(cx + pouch.x) / 2 - 60} ${(cy + pouch.y) / 2 - 60} ${pouch.x} ${pouch.y}`} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>
      )}
      {kept && <BrushDabs cx={pouch.x} cy={pouch.y} r={30} n={16} seed={11} />}
      {phase === 'undo' && (
        <button
          onPointerDown={stop}
          onClick={undo}
          style={{ position: 'absolute', left: cx - 64, top: cy - 22, width: 128, height: 46, borderRadius: 23, background: PAPER, border: `2px solid ${INK}44`, boxShadow: '0 2px 0 #d9c49a', color: INK, font: `800 16px ${FONT}`, overflow: 'hidden' }}
          data-testid="interior-card-undo"
        >
          もどす
          <span style={{ position: 'absolute', left: 10, right: 10, bottom: 5, height: 3, borderRadius: 2, background: '#d9a94b', transformOrigin: 'left', animation: `ic-undo ${UNDO_MS}ms linear both` }} />
        </button>
      )}
    </div>
  );
}
