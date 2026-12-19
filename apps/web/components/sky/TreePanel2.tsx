'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FRAME_CSS, WingedContainer } from '@/components/frame';
import { useFrameShape } from '@/lib/frame/shape';
import { playSe } from '@/lib/brushui/sound';
import type { PanelTree } from './IslandParts';
import { FONT, INK, PAPER, BOTTOM, TOP } from './ui';
import { planetTheme } from '@/lib/planet/current';

/**
 * The oshi-tree panel, round 2 (client 2026-12-18: the sheet with two wide buttons felt dull). No sheet and no wide buttons: the tree's posts glide in as
 * our winged round frames, the tree's word is big and painterly, and the only controls are gestures / icons:
 *   - 推す: one warm round heart (a = tap; b = press and hold, a ring fills, release early cancels)
 *   - a frame: tap = it zooms to a card; tap the card = take the tree home (card A rule: no undo); swipe the card away = close it
 *   - the little cross (top right) or a swipe down on the word = close
 * ?treepanel=a | b picks the variant (default: the old sheet, until the client chooses). Glanceable, not a viewer (collect / enjoy rule).
 */
export type TreePanelVariant = 'a' | 'b';
export const treePanelOf = (search: string): TreePanelVariant | null => {
  const v = new URLSearchParams(search).get('treepanel');
  return v === 'a' || v === 'b' ? v : null;
};

const CSS = `
@keyframes tp-in{0%{opacity:0;transform:translate(var(--fx),-150px) rotate(var(--fr)) scale(.35)}65%{opacity:1}100%{opacity:1;transform:translate(0,0) rotate(0) scale(1)}}
@keyframes tp-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes tp-word{0%{opacity:0;transform:translateY(14px) rotate(-3deg) scale(.86);clip-path:inset(0 100% 0 0)}60%{opacity:1}100%{opacity:1;transform:translateY(0) rotate(-3deg) scale(1);clip-path:inset(0 0 0 0)}}
@keyframes tp-pop{0%{transform:scale(1)}40%{transform:scale(1.28)}100%{transform:scale(1)}}
@keyframes tp-petal{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--px),var(--py)) scale(.4) rotate(160deg)}}
@keyframes tp-card{from{opacity:0;transform:translate(-50%,-50%) scale(.3)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes tp-hint{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}
@media (prefers-reduced-motion: reduce){.tp-a{animation:none!important}}
`;

const Heart = ({ size, on }: { size: number; on: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 20.6C5.2 15.6 3 12.2 3 9.2 3 6.6 5 4.8 7.4 4.8c1.9 0 3.5 1 4.6 2.7 1.1-1.7 2.7-2.7 4.6-2.7C19 4.8 21 6.6 21 9.2c0 3-2.2 6.4-9 11.4z" fill={on ? '#f08a73' : '#fff6de'} stroke={on ? '#c4573f' : INK} strokeWidth="1.6" strokeLinejoin="round" />
    {!on && <path d="M7 8.6c.5-1 1.4-1.5 2.4-1.4" fill="none" stroke="#f4a98a" strokeWidth="1.4" strokeLinecap="round" />}
  </svg>
);

export function TreePanel2({ t, variant, onFollow, onTake, onClose }: { t: PanelTree; variant: TreePanelVariant; onFollow: () => void; onTake: () => void; onClose: () => void }) {
  const shape = useFrameShape();
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const r = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  const [zoom, setZoom] = useState<number | null>(null);
  const [petals, setPetals] = useState(0);
  const [hold, setHold] = useState(0); // variant b: 0..1
  const holdRaf = useRef(0);
  const holdT0 = useRef(0);
  const tall = size.w >= 700;
  const base = Math.min(size.w * (tall ? 0.17 : 0.27), tall ? 170 : 118);
  const posts = t.posts.slice(0, 5);

  // frame slots (centre fractions of the screen, size factor): a = a smile-shaped arc under the word; b = a loose drifting scatter
  const slots = useMemo(() => {
    if (variant === 'a') {
      const n = posts.length;
      return posts.map((_, i) => {
        const k = n === 1 ? 0.5 : i / (n - 1);
        return { x: 0.15 + k * 0.7, y: 0.44 + (i % 2 ? 0.1 : 0) + Math.sin(k * Math.PI) * 0.03, s: (1 - Math.abs(k - 0.5) * 0.25) * (tall ? 1 : 0.92) };
      });
    }
    const S = [{ x: 0.24, y: 0.4, s: 1.05 }, { x: 0.74, y: 0.36, s: 0.9 }, { x: 0.5, y: 0.52, s: 1.25 }, { x: 0.22, y: 0.66, s: 0.85 }, { x: 0.78, y: 0.62, s: 1 }];
    return posts.map((_, i) => S[i % S.length]);
  }, [variant, posts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const doFollow = () => {
    onFollow();
    if (!t.followed) setPetals((n) => n + 1);
  };
  const holdStart = () => {
    holdT0.current = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - holdT0.current) / 650);
      setHold(k);
      if (k >= 1) return (holdRaf.current = 0), setHold(0), doFollow();
      holdRaf.current = requestAnimationFrame(tick);
    };
    holdRaf.current = requestAnimationFrame(tick);
  };
  const holdEnd = () => {
    if (holdRaf.current) cancelAnimationFrame(holdRaf.current);
    holdRaf.current = 0;
    setHold(0);
  };
  useEffect(() => () => cancelAnimationFrame(holdRaf.current), []);

  // the zoomed card: swipe away = close it, tap = take the tree home
  const cardDown = useRef<{ x: number; y: number } | null>(null);
  const [throwTo, setThrowTo] = useState<{ x: number; y: number } | null>(null);
  const zoomPost = zoom != null ? posts[zoom] : null;
  const dBig = Math.min(size.w * 0.78, tall ? 420 : 320);

  const wordSize = tall ? 78 : 52;
  const wordTop = Math.round(size.h * (variant === 'a' ? 0.17 : 0.2));
  const heartSize = tall ? 96 : 78;

  return (
    <div data-tree-panel={variant} style={{ position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'none', fontFamily: FONT, overflow: 'hidden' }}>
      <style>{FRAME_CSS + CSS}</style>
      {/* a soft paper wash so the frames and the word read over the island */}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(255,246,222,.0), rgba(255,246,222,.30) 40%, rgba(255,246,222,.0))', pointerEvents: 'none' }} />

      {/* the word: big, painterly, slightly tilted; a swipe down on it closes the panel */}
      <div
        onPointerDown={(e) => { e.stopPropagation(); cardDown.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => { const d = cardDown.current; cardDown.current = null; if (d && e.clientY - d.y > 40) onClose(); }}
        style={{ position: 'absolute', left: variant === 'a' ? 0 : 18, right: variant === 'a' ? 0 : 'auto', top: wordTop, textAlign: variant === 'a' ? 'center' : 'left', pointerEvents: 'auto', touchAction: 'none' }}
      >
        <div className="tp-a" style={{ display: 'inline-block', animation: 'tp-word .7s .05s cubic-bezier(.2,.9,.3,1) both' }}>
          <span style={{ fontSize: wordSize, fontWeight: 900, letterSpacing: 2, color: PAPER, WebkitTextStroke: `${tall ? 9 : 7}px ${INK}`, paintOrder: 'stroke fill', textShadow: '0 4px 0 rgba(107,74,46,.35)', lineHeight: 1.05 }}>{t.word}</span>
          <span style={{ fontSize: wordSize * 0.42, fontWeight: 900, color: PAPER, WebkitTextStroke: `${tall ? 6 : 5}px ${INK}`, paintOrder: 'stroke fill', marginLeft: 4 }}>の木</span>
          <svg viewBox="0 0 300 20" preserveAspectRatio="none" style={{ display: 'block', width: '86%', height: tall ? 18 : 12, margin: '2px auto 0' }} aria-hidden>
            <path d="M4 12C40 4 90 16 150 9s110 5 146 -1" fill="none" stroke="#f4a98a" strokeWidth="7" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      <button onClick={onClose} aria-label="close" style={{ position: 'absolute', top: TOP, right: 12, width: 42, height: 42, borderRadius: 999, background: PAPER, border: `2px solid ${INK}33`, boxShadow: '0 2px 0 #d9c49a', color: INK, fontSize: 18, fontWeight: 800, pointerEvents: 'auto', padding: 0 }}>×</button>

      {/* the posts: winged frames gliding in, one after another, then bobbing */}
      {t.sleep ? (
        <div className="tp-a" style={{ position: 'absolute', left: '50%', top: '48%', transform: 'translate(-50%,-50%)', animation: 'tp-hint 2.4s ease-in-out infinite', fontSize: 40, color: INK, fontWeight: 900 }}>zzz</div>
      ) : (
        posts.map((p, i) => {
          const sl = slots[i];
          const d = base * sl.s;
          const box = d * 1.6;
          return (
            <div key={p.id} style={{ position: 'absolute', left: size.w * sl.x - box / 2, top: size.h * sl.y - d * 0.5, width: box, height: d * 1.16, pointerEvents: 'none' }}>
              <div className="tp-a" style={{ ['--fx' as string]: `${(sl.x - 0.5) * 220}px`, ['--fr' as string]: `${(i % 2 ? 1 : -1) * 14}deg`, animation: `tp-in .8s ${0.25 + i * 0.13}s cubic-bezier(.2,1.1,.3,1) both` }}>
                <div className="tp-a" style={{ animation: `tp-bob ${2.6 + (i % 3) * 0.4}s ${i * 0.3}s ease-in-out infinite`, pointerEvents: 'auto', cursor: 'pointer' }} onPointerDown={(e) => e.stopPropagation()} onClick={() => (playSe('tap'), setZoom(i))}>
                  <WingedContainer d={d} src={p.src} title={p.name} shape={shape} theme={planetTheme()} small speed={0.7} delay={i * 0.15} bob={false} />
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* 推す: one warm round heart */}
      <div style={{ position: 'absolute', left: '50%', bottom: `calc(${BOTTOM} + 18px)`, transform: 'translateX(-50%)', pointerEvents: 'auto', touchAction: 'none' }}>
        <button
          aria-label="oshi"
          onPointerDown={(e) => { e.stopPropagation(); if (variant === 'b' && !t.followed) holdStart(); }}
          onPointerUp={() => variant === 'b' && holdEnd()}
          onPointerLeave={() => variant === 'b' && holdEnd()}
          onPointerCancel={() => variant === 'b' && holdEnd()}
          onClick={() => (variant === 'a' || t.followed) && doFollow()}
          style={{ position: 'relative', width: heartSize, height: heartSize, borderRadius: 999, background: t.followed ? '#fff0e8' : PAPER, border: `3px solid ${INK}44`, boxShadow: '0 4px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0, touchAction: 'none' }}
        >
          <span key={`${t.followed}`} className="tp-a" style={{ display: 'grid', placeItems: 'center', animation: t.followed ? 'tp-pop .45s cubic-bezier(.3,1.5,.5,1)' : undefined }}><Heart size={heartSize * 0.55} on={t.followed} /></span>
          {variant === 'b' && (
            <svg width={heartSize + 14} height={heartSize + 14} viewBox="0 0 100 100" style={{ position: 'absolute', left: -7, top: -7, pointerEvents: 'none', transform: 'rotate(-90deg)' }} aria-hidden>
              <circle cx="50" cy="50" r="46" fill="none" stroke={`${INK}22`} strokeWidth="4" strokeDasharray={t.followed || hold > 0 ? '0' : '6 8'} />
              <circle cx="50" cy="50" r="46" fill="none" stroke="#f08a73" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${hold * 289} 289`} />
            </svg>
          )}
        </button>
        {petals > 0 && [0, 1, 2, 3, 4, 5].map((k) => (
          <span key={`${petals}-${k}`} className="tp-a" style={{ position: 'absolute', left: heartSize / 2 - 6, top: heartSize / 2 - 6, width: 12, height: 12, borderRadius: '60% 40% 60% 40%', background: k % 2 ? '#f4a98a' : '#ffd6c4', ['--px' as string]: `${Math.cos(k * 1.05 - 1.5) * 90}px`, ['--py' as string]: `${Math.sin(k * 1.05 - 1.5) * 90 - 20}px`, animation: 'tp-petal .9s ease-out both', pointerEvents: 'none' }} />
        ))}
      </div>

      {/* the zoomed frame: tap = take the tree home; swipe it away = close it */}
      {zoomPost && (
        <div
          onPointerDown={(e) => { e.stopPropagation(); cardDown.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            const d0 = cardDown.current; cardDown.current = null;
            if (!d0) return;
            const dx = e.clientX - d0.x, dy = e.clientY - d0.y;
            if (Math.hypot(dx, dy) > 40) { const l = Math.hypot(dx, dy) || 1; setThrowTo({ x: (dx / l) * size.w * 1.3, y: (dy / l) * size.w * 1.3 }); window.setTimeout(() => (setZoom(null), setThrowTo(null)), 320); }
            else { playSe('reward'); onTake(); }
          }}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'auto', touchAction: 'none', background: 'rgba(255,246,222,.28)' }}
        >
          <div className="tp-a" style={{ position: 'absolute', left: '50%', top: '46%', animation: 'tp-card .38s cubic-bezier(.2,1.2,.3,1) both', transform: 'translate(-50%,-50%)' }}>
            <div style={{ transition: throwTo ? 'transform .32s ease-in, opacity .32s' : undefined, transform: throwTo ? `translate(${throwTo.x}px, ${throwTo.y}px) rotate(${throwTo.x / 14}deg) scale(.6)` : undefined, opacity: throwTo ? 0 : 1 }}>
              <WingedContainer d={dBig} src={zoomPost.src} title={zoomPost.name} shape={shape} theme={planetTheme()} speed={0.6} bob={false} />
            </div>
          </div>
          {/* the only hint: a plant-it-at-home glyph under the card */}
          <svg className="tp-a" width="46" height="46" viewBox="0 0 24 24" style={{ position: 'absolute', left: '50%', top: `calc(46% + ${dBig * 0.72}px)`, marginLeft: -23, animation: 'tp-hint 1.8s ease-in-out infinite' }} aria-hidden>
            <circle cx="12" cy="12" r="11" fill={PAPER} stroke={`${INK}55`} strokeWidth="1.2" />
            <path d="M12 18v-6M12 12c0-3-2-4.5-4.6-4.5C7.4 10 9 12 12 12zM12 13.5c0-2.4 1.8-4 4.2-4 0 2.4-1.6 4-4.2 4z" fill="#8fc46a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
  );
}
