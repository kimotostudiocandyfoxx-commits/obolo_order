'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ensureFontCss } from '@/components/frame/fonts';
import { useScreenClass } from '@/lib/screen/useScreenClass';
import { PLANETS, type PlanetId } from '@/lib/planet/planets';
import { WARP_ORDER, carouselAt, clampIndex, confirmCentre, destKind, dragIndex, preloadFor, snapAfterDrag, stepCarousel, tapItem, type Confirm } from '@/lib/planet/warp';
import { discIcon } from './discPaint';
import { playSe } from '@/lib/brushui/sound';

/**
 * The planet carousel (owner 2026-12-19; design/spec/planet-warp.md §2): a row of painted planet icons opened by tapping the planet in the sky.
 * Slide (swipe / drag / wheel / arrow keys) to move, it snaps one icon at a time; the centred icon is large, its neighbours smaller. Tap the
 * centred icon or flick it up (Enter) to go; a side icon tapped slides to the centre. Esc, a tap on the empty sky around, or a flick down closes.
 * No text buttons; only a tiny name under the centred planet (Kaisei Decol, the frame title face). Not-open planets are quiet dimmed discs.
 */
const INK = '#6b4a2e';
const PAPER = '#fff6de';
const TITLE = "'JupiterTitle', 'Kaisei Decol', 'M PLUS Rounded 1c', system-ui, sans-serif";

export function PlanetCarousel({ here, onConfirm, onClose, onCentre, leaving }: {
  here: PlanetId;
  onConfirm: (c: Confirm) => void;
  onClose: () => void;
  /** an open planet sits in the centre (settled): start preloading it */
  onCentre?: (id: PlanetId) => void;
  /** the chosen planet is being warped to: its icon swells toward the viewer, the others fade */
  leaving?: PlanetId | null;
}) {
  const tk = useScreenClass();
  const calm = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const [car, setCar] = useState(() => carouselAt(here));
  const [live, setLive] = useState<number | null>(null); // fractional index while the finger drags
  const [shown, setShown] = useState(false);
  const [nudge, setNudge] = useState(0); // a locked planet tapped: a small shake
  useEffect(() => (ensureFontCss(), void requestAnimationFrame(() => setShown(true))), []);
  // sizes from the screen tokens: the centred icon ~96 px on a phone (x uiScale, capped by the short side), the smallest side icon >= tapMin
  const short = Math.min(tk.w, tk.h);
  const big = Math.round(Math.max(tk.tapMin * 1.5, Math.min(96 * tk.uiScale, short * 0.21)));
  const pitch = Math.round(big * 0.92);
  const minSide = tk.cls === 'tv' ? 64 : 44;
  const sizeAt = (dist: number) => Math.max(minSide, Math.round(big * Math.max(0.55, 1 - 0.27 * Math.abs(dist))));
  // the strip: in the thumb zone on touch screens (lower middle), centred on far-view screens
  // (portrait: half way down, above the hero's head and still within the thumb's reach; landscape / far screens a touch lower)
  const stripY = Math.round(tk.h * (tk.aspect < 0.9 ? 0.48 : 0.55));
  const idx = live ?? car.index;
  // preload the centred planet once the carousel settles on it
  const cbs = useRef({ onCentre, onConfirm, onClose });
  cbs.current = { onCentre, onConfirm, onClose };
  useEffect(() => {
    const id = preloadFor(car, here);
    if (id) cbs.current.onCentre?.(id);
  }, [car, here]);
  const confirm = () => {
    const c = confirmCentre(car, here);
    if (c.kind === 'none') return (setNudge((n) => n + 1), playSe('error'));
    playSe(c.kind === 'warp' ? 'confirm' : 'tap');
    cbs.current.onConfirm(c);
  };
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const busy = !!leaving;
  // keys (input parity): left / right move, Enter / Space choose, Esc / Backspace close
  useEffect(() => {
    if (busy) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') (e.preventDefault(), e.stopPropagation(), setCar((c) => stepCarousel(c, e.key === 'ArrowLeft' ? -1 : 1)), playSe('swipe'));
      else if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), e.stopPropagation(), confirmRef.current());
      else if (e.key === 'Escape' || e.key === 'Backspace') (e.preventDefault(), e.stopPropagation(), cbs.current.onClose());
      // the hero's other steering keys (up / down, WASD) stay still under the open carousel
      else if (['ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(e.key)) e.stopPropagation();
    };
    // capture: the meadow's own Enter (sit on the sofa) must not see these
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [busy]);
  // the wheel (mouse / trackpad): one step per notch, horizontal or vertical
  const wheelAcc = useRef({ v: 0, t: 0 });
  const onWheel = (e: React.WheelEvent) => {
    if (busy) return;
    const a = wheelAcc.current, now = performance.now();
    if (now - a.t > 300) a.v = 0;
    a.t = now;
    a.v += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(a.v) >= 60) (setCar((c) => stepCarousel(c, a.v)), (a.v = 0), playSe('swipe'));
  };
  // the finger: drag to slide, a tap on an icon, a flick up on the centred icon chooses, a flick down anywhere closes
  const drag = useRef<{ id: number; x: number; y: number; t: number; start: number; lx: number; lt: number; vx: number; item: number | null; moved: boolean } | null>(null);
  const itemAt = (x: number, y: number): number | null => {
    if (Math.abs(y - stripY) > big * 0.75) return null;
    // walk the laid-out icons (sizes differ): nearest centre within its radius
    let best: number | null = null, bd = Infinity;
    WARP_ORDER.forEach((_, i) => {
      const cx = tk.w / 2 + (i - idx) * pitch, r = sizeAt(i - idx) / 2 + 6, d = Math.abs(x - cx);
      if (d < r && d < bd) (bd = d), (best = i);
    });
    return best;
  };
  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (busy || drag.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), start: car.index, lx: e.clientX, lt: performance.now(), vx: 0, item: itemAt(e.clientX, e.clientY), moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now(), dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 10) d.moved = true;
    if (d.moved && Math.abs(dx) >= Math.abs(dy) * 0.8) setLive(dragIndex(d.start, dx, pitch));
    const dt = Math.max(1, now - d.lt);
    d.vx = d.vx * 0.5 + ((e.clientX - d.lx) / dt) * 0.5;
    d.lx = e.clientX;
    d.lt = now;
  };
  const onUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = performance.now() - d.t;
    setLive(null);
    if (e.type === 'pointercancel') return;
    if (!d.moved && dt < 500) {
      // a tap
      if (d.item == null) return cbs.current.onClose();
      if (d.item === car.index) return confirmRef.current();
      setCar((c) => tapItem(c, d.item!));
      return playSe('swipe');
    }
    // a vertical flick: up on the centred icon = go, down = close
    if (Math.abs(dy) > Math.abs(dx) * 1.3 && Math.abs(dy) > 40) {
      if (dy < 0 && d.item === car.index) return confirmRef.current();
      if (dy > 0) return cbs.current.onClose();
      return;
    }
    const next = snapAfterDrag(d.start, dx, pitch, d.vx);
    if (next !== car.index) playSe('swipe');
    setCar({ index: next });
  };
  const centreId = WARP_ORDER[clampIndex(idx)];
  const label = centreId === 'moon' ? '月' : PLANETS[centreId].nameJa;
  const iconPx = Math.min(256, Math.round(big * Math.min(2, window.devicePixelRatio || 1)));
  const ease = calm ? 'none' : 'transform 260ms cubic-bezier(.3,.7,.3,1), width 260ms, height 260ms, opacity 260ms';
  return (
    <div
      data-planet-carousel={car.index}
      data-centre={centreId}
      role="listbox"
      aria-label="惑星"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      style={{ position: 'absolute', inset: 0, zIndex: 40, touchAction: 'none', background: `rgba(70,52,96,${shown && !leaving ? 0.3 : 0})`, transition: calm ? 'none' : 'background 220ms' }}
    >
      <style>{`@keyframes pc-nudge{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}`}</style>
      {WARP_ORDER.map((id, i) => {
        const dist = i - idx, s = sizeAt(dist), kind = destKind(id, here), centre = i === car.index && live == null;
        const go = leaving === id;
        const x = tk.w / 2 + dist * pitch - s / 2, y = stripY - s / 2;
        const far = Math.abs(dist) > 3.2;
        return (
          <div
            key={id}
            role="option"
            aria-selected={centre}
            aria-label={id === 'moon' ? '月' : PLANETS[id].nameJa}
            data-warp-item={id}
            data-kind={kind}
            style={{
              position: 'absolute', left: 0, top: 0, width: s, height: s,
              transform: `translate(${x}px, ${y - (shown ? 0 : 24)}px) scale(${go ? 2.6 : 1})`,
              opacity: leaving ? (go ? 1 : 0) : shown ? (far ? 0 : 1) : 0,
              transition: live != null ? 'none' : go ? (calm ? 'opacity 200ms' : 'transform 420ms cubic-bezier(.5,0,.6,1)') : ease,
              pointerEvents: 'none',
            }}
          >
            <div key={centre ? nudge : 0} style={{ width: '100%', height: '100%', animation: centre && nudge && !calm ? 'pc-nudge 260ms' : undefined }}>
              {/* the selected one: a soft cream ring painted round it (flat, no glow) */}
              {centre && <div style={{ position: 'absolute', inset: -7, borderRadius: '50%', border: `4px solid ${PAPER}`, boxShadow: `0 0 0 1.5px ${INK}33, 0 3px 0 #d9c49a` }} />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={discIcon(id, iconPx, kind === 'locked')} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block', filter: kind === 'locked' ? 'saturate(.5)' : undefined, opacity: kind === 'locked' ? 0.82 : 1 }} />
            </div>
          </div>
        );
      })}
      {!leaving && (
        <div data-warp-label style={{ position: 'absolute', left: 0, right: 0, top: stripY + big / 2 + 14, textAlign: 'center', pointerEvents: 'none', opacity: shown ? 1 : 0, transition: calm ? 'none' : 'opacity 200ms' }}>
          <span style={{ display: 'inline-block', fontFamily: TITLE, fontWeight: 700, fontSize: Math.round(13 * Math.min(1.6, tk.uiScale)), color: INK, background: PAPER, borderRadius: 999, padding: '3px 12px 4px', boxShadow: '0 2px 0 #d9c49a', opacity: destKind(centreId, here) === 'locked' ? 0.7 : 1 }}>{label}</span>
        </div>
      )}
    </div>
  );
}
