'use client';

import { useEffect, useState } from 'react';
import { FRAME_CSS, WingedContainer } from '@/components/frame';
import { HAND_CSS, HandIcon } from '@/components/interior/Hand';
import { workSrcOf } from '@/lib/meadow/cutinWork';
import { Icon } from '@/components/sky/ui';
import { planetTheme } from '@/lib/planet/current';

/**
 * The meadow's one-time first-run hint (audit 2026-12-18): no words, a small painted hand that plays the four moves in turn, 2.4 s each, twice:
 *   1 hold to fly   (the hand presses and drags up, a dashed path ahead)
 *   2 tap a friend's frame (a small winged frame, the hand taps it)
 *   3 tap the card to keep it (the big card, the hand taps, the pouch)
 *   4 flick it to skip (the hand flicks the frame away)
 * Shown only the first time (localStorage 'meadow-hints-v1'; `?hint=1` forces it, `?hint=off` never), starts after ~2.8 s, and any touch dismisses it (the touch
 * still reaches the meadow: the listener is on the window and does not stop anything). Same hand and paper-cream style as the sky / interior hints.
 */
const KEY = 'meadow-hints-v1';
const STEP_MS = 2400;
const CSS = `
@keyframes mh-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes mh-press{0%,100%{transform:translate(0,0) scale(1)}12%{transform:translate(0,4px) scale(.9)}60%{transform:translate(0,-44px) scale(.94)}85%{transform:translate(0,-44px) scale(1)}}
@keyframes mh-tap{0%,100%{transform:translate(0,0) scale(1)}25%{transform:translate(0,5px) scale(.88)}45%{transform:translate(0,0) scale(1)}}
@keyframes mh-ripple{0%,100%{opacity:0;transform:scale(.4)}25%{opacity:.7;transform:scale(.6)}60%{opacity:0;transform:scale(1.4)}}
@keyframes mh-path{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-24}}
@keyframes mh-flick{0%,35%{transform:translate(0,0) rotate(0)}70%,100%{transform:translate(120px,-40px) rotate(24deg);opacity:0}}
@keyframes mh-flickhand{0%{transform:translate(-30px,6px)}40%{transform:translate(40px,-14px)}100%{transform:translate(40px,-14px);opacity:0}}
@keyframes mh-pouch{0%,45%{transform:scale(1)}60%{transform:scale(1.25)}80%,100%{transform:scale(1)}}
@keyframes mh-step{0%{opacity:0}8%,92%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.mh-a{animation:none!important}}
`;

const seen = (): boolean => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
const mark = () => {
  try { localStorage.setItem(KEY, '1'); } catch { /* shown again next time */ }
};

export function MeadowHint() {
  const [on, setOn] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('hint');
    if (q === 'off' || (q !== '1' && seen())) return;
    const t0 = window.setTimeout(() => setOn(true), 2800);
    return () => window.clearTimeout(t0);
  }, []);
  useEffect(() => {
    if (!on) return;
    mark();
    const done = () => setOn(false);
    window.addEventListener('pointerdown', done, { once: true, capture: true });
    const id = window.setInterval(() => setStep((s) => (s + 1 >= 8 ? (done(), 0) : s + 1)), STEP_MS);
    return () => (window.removeEventListener('pointerdown', done, true), window.clearInterval(id));
  }, [on]);
  if (!on) return null;
  const k = step % 4;
  return (
    // the 'hold to fly' step plays at the thumb (bottom); the frame steps play up where friends' frames fly, never right under the hero
    // (owner 12/19: the demo frame under the player read as a record following the hero)
    <div data-meadow-hint={k} aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: k === 0 ? 'calc(max(14px, env(safe-area-inset-bottom)) + 70px)' : '54%', display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none', zIndex: 15, animation: 'mh-in .5s both' }}>
      <style>{HAND_CSS + FRAME_CSS + CSS}</style>
      <div key={step} className="mh-a" style={{ position: 'relative', width: 180, height: 150, animation: `mh-step ${STEP_MS}ms both` }}>
        {k === 0 && (
          <>
            <svg width="180" height="150" viewBox="0 0 180 150" style={{ position: 'absolute', inset: 0 }}>
              <path d="M90 100 C 80 70, 100 50, 90 14" fill="none" stroke="#fff6de" strokeWidth="5" strokeLinecap="round" strokeDasharray="8 16" className="mh-a" style={{ animation: 'mh-path 1s linear infinite', filter: 'drop-shadow(0 1px 1px rgba(80,50,20,.5))' }} />
            </svg>
            <span className="mh-a" style={{ position: 'absolute', left: 90 - 26, top: 100 - 26, width: 52, height: 52, borderRadius: '50%', border: '4px solid #fff6de', animation: `mh-ripple ${STEP_MS / 1.5}ms ease-out infinite` }} />
            <div className="mh-a" style={{ position: 'absolute', left: 90 - 27, top: 96, animation: `mh-press ${STEP_MS}ms ease-in-out both` }}><HandIcon /></div>
          </>
        )}
        {k === 1 && (
          <>
            <div style={{ position: 'absolute', left: 90 - 56, top: 6, transform: 'scale(.7)', transformOrigin: 'top center' }}><WingedContainer d={70} src={workSrcOf(2)} theme={planetTheme()} small speed={0.7} bob={false} /></div>
            <div className="mh-a" style={{ position: 'absolute', left: 90 - 27, top: 66, animation: `mh-tap 1.2s ease-in-out infinite` }}><HandIcon /></div>
          </>
        )}
        {k === 2 && (
          <>
            <div style={{ position: 'absolute', left: 90 - 56, top: 0, transform: 'scale(.9)', transformOrigin: 'top center' }}><WingedContainer d={90} src={workSrcOf(2)} theme={planetTheme()} small speed={0.7} bob={false} /></div>
            <div className="mh-a" style={{ position: 'absolute', left: 90 - 27, top: 82, animation: `mh-tap 1.2s ease-in-out infinite` }}><HandIcon /></div>
            <div className="mh-a" style={{ position: 'absolute', right: -6, top: 4, animation: `mh-pouch 2.4s ease-in-out both` }}><span style={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: '50%', background: '#fff6de', border: '2px solid #6b4a2e33' }}><Icon k="pouch" size={22} /></span></div>
          </>
        )}
        {k === 3 && (
          <>
            <div className="mh-a" style={{ position: 'absolute', left: 90 - 56, top: 6, transform: 'scale(.7)', transformOrigin: 'top center', animation: `mh-flick 1.6s ease-in infinite` }}><WingedContainer d={70} src={workSrcOf(2)} theme={planetTheme()} small speed={0.7} bob={false} /></div>
            <div className="mh-a" style={{ position: 'absolute', left: 90 - 27, top: 66, animation: `mh-flickhand 1.6s ease-in infinite` }}><HandIcon /></div>
          </>
        )}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
        {[0, 1, 2, 3].map((i) => <span key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: i === k ? '#fff6de' : 'rgba(255,246,222,.4)', boxShadow: '0 1px 1px rgba(80,50,20,.4)' }} />)}
      </div>
    </div>
  );
}
