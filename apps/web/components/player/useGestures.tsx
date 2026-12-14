'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { buzz } from '@/lib/player/haptics';
import { ScaledStroke, useUiTokens } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { CHEER_HEARTS, cheerHeart, DOUBLE_TAP_MS, DoubleTap, strokeOf } from '@/lib/player/gestures';
import { PinchTracker, type Pinch } from '@/lib/planetTemplate/pinch';

/**
 * The gestures every planet shares (lib/player/gestures.ts): spread `bind` on the screen's outer element and draw
 * `hearts` anywhere in it. Each handler is optional — a screen without "next" simply ignores a sideways swipe.
 *
 * - A tap on a button, a link or a field inside (or anything marked data-gesture-skip) is that element's own: it never
 *   counts as a tap, a swipe or a double tap of the screen.
 * - With `onCheer`, a single tap waits a moment (DOUBLE_TAP_MS) to see whether a second follows; a double tap cheers
 *   (hearts fly where it was tapped) and the single tap's own action does not run.
 * - Two fingers: a pinch (apart: 'out', together: 'in') once per gesture; nothing else counts while they are down.
 */
export interface GestureHandlers {
  /** a swipe down: close what is open on top */
  onClose?: () => void;
  /** a swipe to the left */
  onNext?: () => void;
  /** a swipe to the right */
  onPrev?: () => void;
  /** a swipe up (the profile's sheet to the full screen) */
  onUp?: () => void;
  /** a double tap: hearts fly (and this runs, e.g. a light buzz or a count) */
  onCheer?: () => void;
  /** two fingers apart ('out': bigger / the picture alone) or together ('in': smaller / the bands back) */
  onZoom?: (p: Pinch) => void;
  /** a single tap on the screen itself */
  onTap?: () => void;
  /** the Space key on a computer: play / pause (client 2026-12-06, マウスとキーボードでも) */
  onToggle?: () => void;
}

const SKIP = 'button, a, input, textarea, select, label, [role="button"], [data-gesture-skip]';

/**
 * client 2026-12-06 (マウスとキーボードでも): on a computer the keys do what the fingers do — ← → next / previous, Esc
 * closes (a swipe down), Space plays / pauses, the wheel zooms (a pinch); a double click cheers (the pointer's own double
 * tap). Only the screen on top answers: the gesture screens open now, the newest last.
 */
const keyStack: number[] = [];
let keySeq = 0;
const isTop = (id: number) => keyStack[keyStack.length - 1] === id;
const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};
/** what a key does on a gesture screen (null: nothing) */
export function keyAction(key: string, h: GestureHandlers): (() => void) | null {
  if (key === 'ArrowRight') return h.onNext ?? null;
  if (key === 'ArrowLeft') return h.onPrev ?? null;
  if (key === 'Escape') return h.onClose ?? null;
  if (key === ' ' || key === 'Spacebar') return h.onToggle ?? null;
  return null;
}
const WHEEL_GAP_MS = 380;

export function useGestures(h: GestureHandlers, opts: { off?: boolean } = {}) {
  const hand = useRef(h);
  hand.current = h;
  const [keyId] = useState(() => ++keySeq);
  const [top, setTop] = useState(false);
  useEffect(() => {
    if (opts.off || typeof window === 'undefined') return;
    keyStack.push(keyId);
    const sync = () => setTop(isTop(keyId));
    window.dispatchEvent(new Event('obolo-gesture-stack'));
    window.addEventListener('obolo-gesture-stack', sync);
    sync();
    const onKey = (e: KeyboardEvent) => {
      if (!isTop(keyId) || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      const run = keyAction(e.key, hand.current);
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('obolo-gesture-stack', sync);
      const i = keyStack.lastIndexOf(keyId);
      if (i >= 0) keyStack.splice(i, 1);
      window.dispatchEvent(new Event('obolo-gesture-stack'));
    };
  }, [opts.off, keyId]);
  const lastWheel = useRef(0);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const pinch = useRef(new PinchTracker());
  const pinched = useRef(false);
  const taps = useRef(new DoubleTap());
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const seq = useRef(0);
  useEffect(() => () => void (single.current && clearTimeout(single.current)), []);

  const cheer = useCallback((x?: number, y?: number) => {
    const id = ++seq.current;
    const px = x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 195);
    const py = y ?? (typeof window !== 'undefined' ? window.innerHeight / 2 : 422);
    setBursts((b) => [...b.slice(-3), { id, x: px, y: py }]);
    setTimeout(() => setBursts((b) => b.filter((q) => q.id !== id)), 1300);
    buzz('cheer');
    hand.current.onCheer?.();
  }, []);

  const skip = (e: ReactPointerEvent) => {
    const t = e.target as Element | null;
    const hit = t?.closest?.(SKIP);
    return !!hit && hit !== e.currentTarget && (e.currentTarget as Element).contains(hit);
  };

  const bind = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (opts.off) return;
      pinch.current.down(e.pointerId, e.clientX, e.clientY);
      if (pinch.current.count >= 2) {
        pinched.current = true;
        start.current = null;
        return;
      }
      pinched.current = false;
      start.current = skip(e) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (opts.off || pinch.current.count < 2) return;
      const p = pinch.current.move(e.pointerId, e.clientX, e.clientY);
      if (p) hand.current.onZoom?.(p);
    },
    onPointerUp: (e: ReactPointerEvent) => {
      pinch.current.up(e.pointerId);
      const s = start.current;
      start.current = null;
      if (opts.off || pinched.current || !s || s.id !== e.pointerId) return;
      const st = strokeOf(e.clientX - s.x, e.clientY - s.y, typeof window !== 'undefined' ? window.innerHeight : 844);
      const H = hand.current;
      if (st === 'down') return H.onClose?.();
      if (st === 'up') return H.onUp?.();
      if (st === 'next') return H.onNext?.();
      if (st === 'prev') return H.onPrev?.();
      if (st !== 'tap') return;
      if (!H.onCheer) return H.onTap?.();
      if (taps.current.tap(performance.now(), e.clientX, e.clientY)) {
        if (single.current) clearTimeout(single.current);
        single.current = null;
        return cheer(e.clientX, e.clientY);
      }
      if (single.current) clearTimeout(single.current);
      single.current = setTimeout(() => {
        single.current = null;
        hand.current.onTap?.();
      }, DOUBLE_TAP_MS);
    },
    onPointerCancel: (e: ReactPointerEvent) => {
      pinch.current.up(e.pointerId);
      start.current = null;
    },
    // the wheel (or a trackpad's pinch, which arrives as ctrl + wheel) zooms like two fingers — once per turn
    onWheel: (e: ReactWheelEvent) => {
      const z = hand.current.onZoom;
      if (opts.off || !z || Math.abs(e.deltaY) < 4) return;
      const now = performance.now();
      if (now - lastWheel.current < WHEEL_GAP_MS) return;
      lastWheel.current = now;
      z(e.deltaY < 0 ? 'out' : 'in');
    },
  };

  const H = hand.current;
  const edges: ReactNode =
    top && !opts.off && (H.onNext || H.onPrev) ? <EdgeArrows onPrev={H.onPrev} onNext={H.onNext} /> : null;
  const hearts: ReactNode = bursts.length || edges ? <>{bursts.length ? <CheerHearts bursts={bursts} /> : null}{edges}</> : null;
  return { bind, hearts, cheer };
}

/**
 * client 2026-12-06 (マウスとキーボードでも): ‹ › at the screen's edges for the previous / next — only with a mouse
 * (hover), never on a touch screen, where the swipe does it. Drawn over the page (or over the fullscreen element).
 */
function EdgeArrows({ onPrev, onNext }: { onPrev?: () => void; onNext?: () => void }) {
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    const pick = () => setHost(document.fullscreenElement ?? document.body);
    pick();
    document.addEventListener('fullscreenchange', pick);
    return () => document.removeEventListener('fullscreenchange', pick);
  }, []);
  if (!host) return null;
  const btn = (side: 'l' | 'r', run: () => void, label: string) => (
    <button
      type="button"
      className={`obolo-edge obolo-edge-${side}`}
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
      aria-label={label}
      data-testid={`edge-${side === 'l' ? 'prev' : 'next'}`}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden>
        <path d={side === 'l' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
  return createPortal(
    <>
      <style>{EDGE_CSS}</style>
      {onPrev && btn('l', onPrev, 'まえへ')}
      {onNext && btn('r', onNext, 'つぎへ')}
    </>,
    host,
  );
}

const EDGE_CSS = `.obolo-edge{display:none}
@media (hover:hover) and (pointer:fine){
.obolo-edge{display:grid;place-items:center;position:fixed;top:50%;z-index:1500;width:52px;height:52px;margin-top:-26px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(10,8,24,.42);color:#fff;backdrop-filter:blur(8px);cursor:pointer;opacity:.35;transition:opacity .18s,transform .18s,background .18s}
.obolo-edge-l{left:16px}.obolo-edge-r{right:16px}
.obolo-edge:hover{opacity:1;background:rgba(10,8,24,.7);transform:scale(1.08)}
.obolo-edge:focus-visible{opacity:1;outline:2px solid #fff;outline-offset:3px}
body:hover .obolo-edge{opacity:.7}}`;

/** the hearts of a cheer: they burst from where it was tapped and float up (drawn over the whole page) */
function CheerHearts({ bursts }: { bursts: { id: number; x: number; y: number }[] }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[2000]" aria-hidden data-testid="cheer-hearts">
      <style href="gesture-cheer" precedence="default">
        {CHEER_CSS}
      </style>
      {bursts.map((b) =>
        Array.from({ length: CHEER_HEARTS }, (_, k) => {
          const c = cheerHeart(k);
          return (
            <i
              key={`${b.id}-${k}`}
              className="absolute block"
              style={{ left: b.x, top: b.y, width: c.size, height: c.size, ['--dx' as string]: `${c.dx}px`, ['--dy' as string]: `${c.dy}px`, animation: `cheerUp 1.1s cubic-bezier(.2,.7,.3,1) ${c.delay}s both` }}
            >
              <svg viewBox="0 0 24 24" width="100%" height="100%">
                <path d="M12 20.3s-7.6-4.6-7.6-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.6 2.7c0 5.6-7.6 10.2-7.6 10.2z" fill="#ff7fb4" stroke="#fff" strokeWidth="1.2" style={{ filter: 'drop-shadow(0 0 6px #ff7fb4)' }} />
              </svg>
            </i>
          );
        }),
      )}
    </div>,
    document.body,
  );
}

const CHEER_CSS = `@keyframes cheerUp{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}15%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.8);opacity:0}}
@keyframes gestureHint{0%{opacity:0;transform:translate(-50%,8px)}12%,82%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-4px)}}`;

const HINT_MS = 3400;

/**
 * 「はじめての人への教え方」: the first time a screen opens (per `id`, on this device), one short line about its gestures,
 * then never again. Nothing is shown when the device cannot remember (private window): better none than every time.
 */
/**
 * client 2026-12-06 (M1): one shared place for the first-time hint — the band just under the top bar (under ← and the
 * title, over the top of the content for 3 s; never over the middle of the art or the controls at the bottom). A screen
 * with a row of people there gives its own `top` / `bottom`.
 */
export const HINT_TOP_SLOT = 'calc(env(safe-area-inset-top, 0px) + 56px)';
/**
 * audit M5: a computer (a mouse: hover and a fine pointer) reads the hint in its own words — the keys and the mouse,
 * not the fingers (「下にスワイプで閉じる・ダブルタップで応援」 → 「Esc で閉じる・ダブルクリックで応援」)
 */
export function hintForPointer(text: string): string {
  return text
    .replace(/上のバーを下にスワイプ(して|で)?/g, 'Esc で')
    .replace(/下にスワイプ(して|で)?/g, 'Esc で')
    .replace(/左右にスワイプして/g, '← → で')
    .replace(/左右にスワイプ(で)?/g, '← → で')
    .replace(/左右で/g, '← → で')
    .replace(/ダブルタップ/g, 'ダブルクリック')
    .replace(/2本の指でつまむと/g, 'ホイールで')
    .replace(/2本の指で/g, 'ホイールで')
    .replace(/2本指で/g, 'ホイールで')
    .replace(/タップ/g, 'クリック')
    .replace(/Esc でで/g, 'Esc で')
    .replace(/← → でで/g, '← → で');
}
const pointerFine = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export function GestureHint({ id, text, bottom, top = bottom ? undefined : HINT_TOP_SLOT, left, times = 1, delayMs = 0, compact = false }: { id: string; text: string; bottom?: string; top?: string; /** the hint's centre (default: the middle of the screen) */ left?: string; times?: number; delayMs?: number; /** smaller letters (a busy screen: the Mercury ship) */ compact?: boolean }) {
  const [on, setOn] = useState(false);
  const tk = useUiTokens();
  useEffect(() => {
    const key = `obolo.hint.${id}`;
    try {
      // `times`: how many visits show it (client 2026-12-06, 水星の島: the first one or two)
      const seen = Number(window.localStorage.getItem(key) || 0) || 0;
      if (seen >= times) return;
      window.localStorage.setItem(key, String(seen + 1));
    } catch {
      return;
    }
    if (delayMs > 0) {
      let off: ReturnType<typeof setTimeout> | null = null;
      const t0 = setTimeout(() => {
        setOn(true);
        off = setTimeout(() => setOn(false), HINT_MS);
      }, delayMs);
      return () => {
        clearTimeout(t0);
        if (off) clearTimeout(off);
      };
    }
    setOn(true);
    const t = setTimeout(() => setOn(false), HINT_MS);
    return () => clearTimeout(t);
  }, [id]);
  if (!on) return null;
  // stage 1 of the polish (client 2026-12-14): a stroke of the planet's night ink with the words in the brush face (not a
  // dark rounded pill), and never more than two short phrases (C10: the long 「タップで…・左右で…・下に…」 lines)
  const t = shortHint(pointerFine() ? hintForPointer(text) : text);
  const h = compact ? 40 : 46;
  return (
    <div
      className="pointer-events-none absolute left-1/2 z-[60] whitespace-nowrap"
      style={{ ...(top ? { top } : { bottom }), ...(left ? { left } : {}), padding: `calc(${compact ? 8 : 10}px * var(--bu, 1)) calc(26px * var(--bu, 1))`, color: 'var(--bu-text, #fff8ea)', fontFamily: BRUSH_FACE, fontSize: `calc(${compact ? 14 : 15}px * var(--bu, 1))`, letterSpacing: '0.06em', WebkitTextStroke: '0.025em var(--bu-text, #fff8ea)', animation: `gestureHint ${HINT_MS}ms ease-out both` }}
      data-testid="gesture-hint"
    >
      <style href="gesture-cheer" precedence="default">
        {CHEER_CSS}
      </style>
      <span aria-hidden style={{ position: 'absolute', left: '-2%', right: '-2%', top: '50%', height: `calc(${h}px * var(--bu, 1))`, transform: 'translateY(-50%) rotate(-0.8deg)' }}>
        <ScaledStroke sprite={pick('band', t)} colour={tk.ink} h={h} opacity={0.88} />
      </span>
      <span style={{ position: 'relative' }}>{t}</span>
    </div>
  );
}


/**
 * A hint kept short (stage 1, C10): at most two phrases of 「A・B・C」, no bracketed aside (「（長くおすと走る）」).
 */
export function shortHint(text: string): string {
  const plain = text.replace(/[（(][^）)]*[）)]/g, '').trim();
  return plain
    .split('・')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join('・');
}
