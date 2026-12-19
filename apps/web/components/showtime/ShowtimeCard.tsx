'use client';

import { useKeyNav } from '@/lib/input/parity';
import { isForSale, onPurchase, saleVariantOf } from '@/lib/work/sale';
import { titleFamily, titleWeight } from '@/components/frame/fonts';
import { useEffect, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { SWIPE_PX } from '@/lib/meadow/cutinLayout';
import { CARD_BEATS, TITLE_DELAY, cardMixOf, pickCardStyle, type AnyStyle } from '@/lib/meadow/cardStyle';
import { BAND_CSS, CutinTitle } from '@/components/meadow/cutin/CutinBand';
import { GILD_CSS } from '@/components/meadow/cutin/GildedThumb';
import { CardReveal, FX_CSS } from '@/components/meadow/cutin/CardReveal';
import { MAGIC_CSS, MagicReveal } from '@/components/meadow/cutin/MagicReveal';
import { BrushDabs, THUMB_CSS } from '@/components/meadow/cutin/ThumbRing';
import type { ShowItem } from '@/lib/showtime/types';
import { FRAME_CSS, FRAME_GEO, WingedContainer, frameBox } from '@/components/frame';
import { useFrameShape } from '@/lib/frame/shape';
import { planetTheme } from '@/lib/planet/current';

/**
 * Card A in Showtime (the meadow's tap card flow, reused): tap the round picture -> by default the shared winged wooden frame pops up a
 * little over it (the meadow's default 'frame' card; the old magic-circle reveals stay behind ?card=1..6|random). Tap the card = keep it in Bluena (it flies to the top-left with brush dabs and a +1; kept at once, NO undo (client 2026-12-18);
 * after); swipe the card = skip (it is thrown the way the finger went, and the show moves on). Already kept: a tap just closes it.
 */
type Phase = 'settle' | 'keep' | 'dismiss';
const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif";
let lastFx: AnyStyle | 'frame' | null = null;

export function ShowtimeCard({ item, cx, cy, d, kept, onKeep, onClose, onSkip }: { item: ShowItem; cx: number; cy: number; d: number; kept: boolean; onKeep: (id: string) => void; onClose: () => void; onSkip: () => void }) {
  const [phase, setPhase] = useState<Phase>('settle');
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [throwTo, setThrowTo] = useState<{ x: number; y: number; rot: number } | null>(null);
  const shape = useFrameShape();
  const [fx] = useState<AnyStyle | 'frame'>(() => (lastFx = pickCardStyle(cardMixOf(window.location.search), lastFx)));
  const timers = useRef<number[]>([]);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const cb = useRef({ onKeep, onClose, onSkip });
  cb.current = { onKeep, onClose, onSkip };
  useEffect(() => {
    for (const [ms, id] of CARD_BEATS[fx]) timers.current.push(window.setTimeout(() => playSe(id), ms));
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, [fx]);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
  const [unwrapped, setUnwrapped] = useState(false);
  const saleForm = isForSale(item.price) && !unwrapped;
  const keep = () => {
    if (phase !== 'settle') return;
    // a FOR-SALE work: the first tap unwraps it (mock purchase, hook onPurchase); then it is a normal card
    if (saleForm) {
      playSe('reward');
      void onPurchase({ id: item.id, price: item.price });
      setUnwrapped(true);
      return;
    }
    if (kept) return cb.current.onClose();
    playSe('confirm');
    setPhase('keep');
    cb.current.onKeep(item.id);
    later(900, () => cb.current.onClose());
  };
  const skip = (dx: number, dy: number) => {
    playSe('swipe');
    const l = Math.hypot(dx, dy) || 1, far = Math.max(window.innerWidth, window.innerHeight) * 1.2;
    setThrowTo({ x: (dx / l) * far, y: (dy / l) * far, rot: Math.max(-24, Math.min(24, dx / 8)) });
    setPhase('dismiss');
    later(480, () => cb.current.onSkip());
  };
  // keyboard / remote: Enter or Space = tap (unwrap / keep), Esc = skip down, arrows = flick that way
  useKeyNav({ onEnter: () => keep(), onEsc: () => phase === 'settle' && skip(0, 80), onDir: (d) => phase === 'settle' && skip(d === 'left' ? -80 : d === 'right' ? 80 : 0, d === 'up' ? -80 : d === 'down' ? 80 : 0) }, phase === 'settle');
  const pouch = { x: 34, y: 40 };
  let tf = 'none', tr = 'transform .55s cubic-bezier(.4,.1,.3,1), opacity .5s';
  if (drag && phase === 'settle') (tf = `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 30}deg)`), (tr = 'none');
  if (phase === 'keep') tf = `translate(${pouch.x - cx}px, ${pouch.y - cy}px) scale(.1)`;
  if (phase === 'dismiss' && throwTo) (tf = `translate(${throwTo.x}px, ${throwTo.y}px) rotate(${throwTo.rot}deg) scale(.6)`), (tr = 'transform .45s cubic-bezier(.35,.05,.7,.75), opacity .45s');
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 8, overflow: 'hidden' }} data-testid="show-card" data-phase={phase} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => { e.stopPropagation(); if (phase === 'settle' && e.target === e.currentTarget) cb.current.onClose(); }}>
      <style>{THUMB_CSS + GILD_CSS + FX_CSS + MAGIC_CSS + BAND_CSS + FRAME_CSS + '@keyframes st-pop{0%{transform:scale(.94)}60%{transform:scale(1.06)}100%{transform:none}}@keyframes st-plus{0%{opacity:0;transform:translateY(6px) scale(.8)}30%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-10px)}}@keyframes st-dim{from{opacity:0}to{opacity:1}}'}</style>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(40,30,60,.28)', animation: 'st-dim .3s both', pointerEvents: 'none', opacity: phase === 'settle' ? 1 : 0, transition: 'opacity .4s' }} />
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: tf, transition: tr, opacity: phase === 'dismiss' ? 0 : 1, pointerEvents: 'none' }}>
        {fx === 'frame' ? (
          <div style={{ position: 'absolute', left: cx - frameBox(d).w / 2, top: cy - d * FRAME_GEO.ring.cy, width: frameBox(d).w, height: frameBox(d).h, transformOrigin: `${frameBox(d).w / 2}px ${d * FRAME_GEO.ring.cy}px`, animation: 'st-pop .5s cubic-bezier(.22,1.12,.3,1) both' }}>
            <WingedContainer d={d} src={item.image} title={item.title} shape={shape} theme={planetTheme()} speed={0.55} bob={false} sale={isForSale(item.price) ? saleVariantOf(window.location.search) : false} unwrap={unwrapped} />
          </div>
        ) : typeof fx === 'number' ? (
          <MagicReveal fx={fx} cx={cx} cy={cy} d={d} src={item.image} from={{ x: cx, y: cy }} seed={item.id.length + 3} />
        ) : (
          <CardReveal fx={Number(fx.slice(3)) as 1 | 2 | 3 | 4 | 5 | 6} cx={cx} cy={cy} d={d} src={item.image} from={{ x: cx, y: cy }} seed={3} />
        )}
        {fx !== 'frame' && <CutinTitle cx={cx} top={cy + d / 2 - 36} title={item.title} shown={99} out={false} seed={item.id.length + 1} unroll delay={TITLE_DELAY[fx]} />}
        <div style={{ position: 'absolute', left: cx - 60, top: cy - d / 2 - 24, width: 120, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `${titleWeight(planetTheme())} 15px ${titleFamily(planetTheme())}`, border: '2px solid #b77f24', animation: 'cb-fade .3s .45s both' }}>{item.authorName}</div>
      </div>
      {phase === 'settle' && (
        <div
          data-testid="show-card-hit"
          style={{ position: 'absolute', left: cx - d / 2, top: cy - d / 2, width: d, height: d, borderRadius: '50%', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => { e.stopPropagation(); down.current = { x: e.clientX, y: e.clientY, t: performance.now() }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { const a = down.current; if (a) setDrag({ dx: e.clientX - a.x, dy: e.clientY - a.y }); }}
          onPointerUp={(e) => {
            e.stopPropagation();
            const a = down.current;
            down.current = null;
            setDrag(null);
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (Math.hypot(dx, dy) > SWIPE_PX) skip(dx, dy);
            else keep();
          }}
        />
      )}
      {phase === 'keep' && <BrushDabs cx={pouch.x} cy={pouch.y} r={26} n={14} seed={item.id.length + 11} />}
      {phase === 'keep' && (
        <span data-testid="show-card-plus" style={{ position: 'absolute', left: pouch.x + 18, top: pouch.y - 6, padding: '2px 8px', borderRadius: 99, background: '#f4a98a', color: '#fff', font: `900 14px ${FONT}`, border: '2px solid #fff6e6', animation: 'st-plus .9s ease-out both', pointerEvents: 'none' }}>+1</span>
      )}
    </div>
  );
}
