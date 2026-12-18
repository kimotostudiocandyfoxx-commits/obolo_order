'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { SWIPE_PX, UNDO_MS, cardRect } from '@/lib/meadow/cutinLayout';
import { friendNameOf, workNo, workSrcOf, workTitleOf } from '@/lib/meadow/cutinWork';
import { keepFriend, type MeadowState } from '@/lib/meadow/world';
import type { MeadowTapAnchor } from '../MeadowCanvas';
import { CutinTitle } from './CutinBand';
import { BrushDabs, THUMB_CSS, ThumbRing } from './ThumbRing';

/**
 * Tap feedback of the meadow, pattern A (client 2026-12-18): tap a friend -> it flies over (the meadow draws the brush pop from its magic circle)
 * -> a BIG round brush-ring card of its work (~64 % of the width, centred ~52 % down, the hero stays visible and steerable), the title across its
 * bottom edge on a dark ink brush line, a small name chip, tiny silver paint dabs. No bust-up, no face.
 *   tap the card (or the friend again) = keep to Bluena: the card flies into the pouch with a brush trail, the count shows +1 at once, and a 2 s
 *     「もどす」 chip can take it back (the keep is committed to the meadow only when the 2 s are over, so 「もどす」 loses nothing)
 *   swipe the card (> 40 px, any direction) = dismiss without keeping; tap another friend = the card swaps; taps while a keep is pending commit it first
 * `?cutin=gold` plays the gold brush cut-in first (the card waits); `?cutin=off` shows the old small preview card instead (nothing of this).
 * The card follows the friend's meadow:friendTap events: when the player leaves before the card is acted on ('end'), it goes away.
 */
type Phase = 'settle' | 'keep' | 'undo' | 'dismiss';
type Card = { id: number; who: number; key: string; from: { x: number; y: number }; phase: Phase };

const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif";

export function MeadowTapCard({ st, hidden = false, onPending, workOf }: { st: MeadowState; hidden?: boolean; onPending?: (n: number) => void; /** sky exploration: the butterfly's real post (an island's tagged posts); default the meadow's mock work */ workOf?: (friendId: number, who: number) => { src: string; title: string; name: string } | null }) {
  const [card, setCard] = useState<Card | null>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [pouch, setPouch] = useState({ x: 34, y: 34 });
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const cardRef = useRef<Card | null>(null);
  cardRef.current = card;
  const timers = useRef<number[]>([]);
  const pendingKeep = useRef<number | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const cb = useRef(onPending);
  cb.current = onPending;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  /** the keep reaches the meadow (and Bluena) for real */
  const commit = useCallback(() => {
    const id = pendingKeep.current;
    if (id == null) return;
    pendingKeep.current = null;
    keepFriend(st, id);
    cb.current?.(0);
  }, [st]);

  useEffect(() => {
    const measure = () => {
      setSize({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector('[data-meadow-pouch]');
      const r = el?.getBoundingClientRect();
      if (r && r.width) setPouch({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const startKeep = useCallback(() => {
    const c = cardRef.current;
    if (!c || c.phase !== 'settle') return;
    playSe('confirm');
    pendingKeep.current = c.id;
    cb.current?.(1);
    setCard({ ...c, phase: 'keep' });
    clearTimers();
    timers.current = [window.setTimeout(() => setCard((x) => (x ? { ...x, phase: 'undo' } : x)), 650), window.setTimeout(() => (commit(), setCard(null)), 650 + UNDO_MS)];
  }, [commit]);

  const dismiss = useCallback(() => {
    const c = cardRef.current;
    if (!c || c.phase !== 'settle') return;
    playSe('swipe');
    // the friend stays; the preview is dropped so tapping it again opens the card again (not a keep)
    if (st.preview === c.id) st.preview = null;
    setCard({ ...c, phase: 'dismiss' });
    clearTimers();
    timers.current = [window.setTimeout(() => setCard(null), 450)];
  }, [st]);

  const undo = useCallback(() => {
    const c = cardRef.current;
    if (!c || c.phase !== 'undo') return;
    playSe('cancel');
    clearTimers();
    pendingKeep.current = null;
    cb.current?.(0);
    setCard({ ...c, key: `${c.key}u`, phase: 'settle' });
  }, []);

  useEffect(() => {
    const onTap = (e: Event) => {
      const a = (e as CustomEvent<MeadowTapAnchor>).detail;
      if (!a) return;
      const cur = cardRef.current;
      if (a.phase === 'end') {
        // the player left before choosing: the card goes (a keep / dismiss in progress finishes by itself)
        if (cur && cur.id === a.friendId && cur.phase === 'settle') setCard(null);
        return;
      }
      if (a.phase !== 'start') return;
      if (cur && cur.id === a.friendId) return;
      // another friend: a pending keep is committed first, then the card swaps
      if (pendingKeep.current != null) {
        clearTimers();
        commit();
      }
      playSe('appear');
      setCard({ id: a.friendId, who: a.who, key: `t${Date.now()}`, from: { x: a.screenX, y: a.screenY }, phase: 'settle' });
    };
    const onKeepReq = (e: Event) => {
      const id = (e as CustomEvent<{ id: number }>).detail?.id;
      const cur = cardRef.current;
      if (cur && cur.id === id) startKeep();
      else if (id != null) keepFriend(st, id);
    };
    window.addEventListener('meadow:friendTap', onTap);
    window.addEventListener('meadow:keepRequest', onKeepReq);
    return () => {
      window.removeEventListener('meadow:friendTap', onTap);
      window.removeEventListener('meadow:keepRequest', onKeepReq);
    };
  }, [commit, startKeep, st]);
  useEffect(() => () => (clearTimers(), commit()), [commit]);

  if (!card) return null;
  const { cx, cy, d } = cardRect(size);
  const n = workNo(card.id, card.who);
  const kept = card.phase === 'keep' || card.phase === 'undo';
  const gone = kept || card.phase === 'dismiss';
  let tf = 'none';
  if (drag && card.phase === 'settle') tf = `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 40}deg)`;
  if (kept) tf = `translate(${pouch.x - cx}px, ${pouch.y - cy}px) scale(.1)`;
  if (card.phase === 'dismiss') tf = `translate(${drag?.dx ?? 0}px, ${(drag?.dy ?? 0) + size.h * 0.5}px) rotate(${(drag?.dx ?? 0) / 20 + 10}deg) scale(.85)`;
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const wk = workOf?.(card.id, card.who) ?? null;
  return (
    <div aria-hidden={false} style={{ position: 'absolute', inset: 0, zIndex: 7, pointerEvents: 'none', overflow: 'hidden', visibility: hidden ? 'hidden' : 'visible' }} data-testid="meadow-tapcard" data-phase={card.phase}>
      <style>{THUMB_CSS + '@keyframes mc-undo{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: tf, opacity: gone ? 0.9 : 1, transition: drag && card.phase === 'settle' ? 'none' : 'transform .55s cubic-bezier(.4,.1,.3,1), opacity .5s' }}>
        <ThumbRing key={card.key} cx={cx} cy={cy} d={d} src={wk?.src ?? workSrcOf(n)} from={card.from} />
        <BrushDabs key={`d${card.key}`} cx={cx} cy={cy} r={d / 2 + 12} n={36} seed={card.id + 3} />
        <CutinTitle cx={cx} top={cy + d / 2 - 36} title={wk?.title ?? workTitleOf(n)} shown={99} out={false} seed={card.id + 1} />
        <div style={{ position: 'absolute', left: cx - 44, top: cy - d / 2 - 14, width: 88, textAlign: 'center', padding: '3px 0', borderRadius: 12, background: '#fff6e6', color: '#4a3a2a', font: `800 14px ${FONT}`, border: '2px solid #d9a94b', pointerEvents: 'none' }} data-testid="tapcard-name">{wk?.name ?? friendNameOf(card.who)}</div>
        {/* the touch area: the round card and its title */}
        <div
          style={{ position: 'absolute', left: cx - d / 2 - 7, top: cy - d / 2 - 7, width: d + 14, height: d + 14 + 40, pointerEvents: card.phase === 'settle' ? 'auto' : 'none', touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => { stop(e); downAt.current = { x: e.clientX, y: e.clientY }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { stop(e); const a = downAt.current; if (a) setDrag({ dx: e.clientX - a.x, dy: e.clientY - a.y }); }}
          onPointerUp={(e) => {
            stop(e);
            const a = downAt.current;
            downAt.current = null;
            if (!a) return;
            const dx = e.clientX - a.x, dy = e.clientY - a.y;
            if (Math.hypot(dx, dy) > SWIPE_PX) dismiss();
            else (setDrag(null), startKeep());
          }}
          onPointerCancel={(e) => { stop(e); downAt.current = null; setDrag(null); }}
          data-testid="tapcard-hit"
        />
      </div>
      {card.phase === 'keep' && (
        <svg width={size.w} height={size.h} style={{ position: 'absolute', inset: 0 }} aria-hidden>
          <path d={`M${cx} ${cy} Q${(cx + pouch.x) / 2 - 60} ${(cy + pouch.y) / 2 - 60} ${pouch.x} ${pouch.y}`} fill="none" stroke="#fff6e6" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 12" />
        </svg>
      )}
      {kept && <BrushDabs key={`k${card.key}`} cx={pouch.x} cy={pouch.y} r={30} n={16} seed={card.id + 11} />}
      {card.phase === 'undo' && (
        <button
          onPointerDown={stop}
          onClick={undo}
          style={{ position: 'absolute', left: cx - 64, top: cy - 22, width: 128, height: 46, borderRadius: 23, background: '#fff6de', border: '2px solid #6b4a2e44', boxShadow: '0 2px 0 #d9c49a', color: '#6b4a2e', font: `800 16px ${FONT}`, pointerEvents: 'auto', overflow: 'hidden' }}
          data-testid="tapcard-undo"
        >
          もどす
          <span style={{ position: 'absolute', left: 10, right: 10, bottom: 5, height: 3, borderRadius: 2, background: '#d9a94b', transformOrigin: 'left', animation: `mc-undo ${UNDO_MS}ms linear both` }} />
        </button>
      )}
    </div>
  );
}
