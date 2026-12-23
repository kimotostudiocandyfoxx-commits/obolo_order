'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ABSORB_MS, waitPhase } from '@/lib/profile/gen';
import { FAIL_TEXT, RETRY_TEXT } from '@/lib/profile/figureFlow';
import type { EarId } from '@/lib/profile/ears';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';
import { GLASS_EARS, GLASS_CLOUD, Glass } from './AnimalMirror';

/**
 * The waiting picture (Stage 2C): the photo mirror is drawn into the summon-pad shell (2D, drawn after the plaza pad: cream scalloped shell, pink quilted inside),
 * the shell closes and pulses softly while the figure is made (no progress text, no spinner), then opens once and the hologram rises (the children).
 * Driven ONLY by `state` (the photo.state values) and an elapsed clock (`startedAt`, else the stage's own). The loop is long and varied on purpose (30-100 s must not look stuck):
 * a slow breathing glow whose hue drifts, star sparkles drifting up at different speeds, an occasional gentle tilt of the shell, and after 40 s one more subtle change (a slow second ring).
 * Reduced motion: plain fades only (no flash, no shake, no travel).
 */
const CSS = `
.sh-wrap{position:absolute;inset:0;overflow:visible}
.sh-shell{position:absolute;left:50%;bottom:1%;transform:translateX(-50%);width:min(76%,300px);aspect-ratio:240/170;z-index:1}
.sh-shell[data-wide="1"]{width:min(60%,380px)}
.sh-glow{position:absolute;left:50%;bottom:-6%;width:150%;aspect-ratio:1;transform:translateX(-50%);border-radius:50%;pointer-events:none;opacity:0;transition:opacity 1.2s ease;background:radial-gradient(circle,var(--glow,#ffd9a8) 0%,rgba(255,217,168,.0) 62%)}
.sh-on .sh-glow{opacity:.5;animation:shbreath 5.2s ease-in-out infinite,shhue 21s ease-in-out infinite}
.sh-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.sh-body{transform-box:fill-box;transform-origin:50% 100%}
.sh-on .sh-svg{animation:shsway 6.4s ease-in-out infinite,shtilt 17s ease-in-out 5s infinite}
.sh-lid{transform-box:fill-box;transform-origin:50% 100%;transition:transform .9s cubic-bezier(.3,.8,.3,1)}
.sh-open .sh-lid{transform:translateY(-14%) scaleY(.2)}
.sh-in{display:none;opacity:0;transition:opacity .6s ease}.sh-open .sh-in{display:block;opacity:1}
.sh-gulp .sh-svg{animation:shgulp .7s ease-out 1.05s both}
.sh-spk{position:absolute;bottom:40%;width:19px;height:19px;opacity:0;pointer-events:none}
.sh-on .sh-spk{animation:shspk var(--d,9s) ease-in-out var(--l,0s) infinite}
.sh-ring{position:absolute;left:50%;bottom:20%;width:128%;aspect-ratio:2.6;transform:translateX(-50%);opacity:0;pointer-events:none}
.sh-deep .sh-ring{opacity:.75;transition:opacity 4s ease}
.sh-ring svg{width:100%;height:100%;overflow:visible;animation:shspin 38s linear infinite;transform-origin:50% 50%}
.sh-mirror{position:absolute;left:50%;top:46%;width:var(--ms,330px);height:var(--ms,330px);margin:0;transform:translate(-50%,-50%);z-index:3;pointer-events:none;animation:shabsorb 1.35s cubic-bezier(.55,0,.85,.45) both}
.sh-fail .sh-svg{animation:shshake .55s ease-in-out 3 both}
.sh-marks{position:absolute;inset:0;pointer-events:none;opacity:0}.sh-fail .sh-marks{opacity:1;transition:opacity .5s ease .1s}
.sh-failbox{position:absolute;left:50%;bottom:47%;transform:translateX(-50%);z-index:5;display:flex;flex-direction:column;align-items:center;gap:14px;width:min(92%,420px)}
.sh-failtext{margin:0;text-align:center;font:900 18px/1.45 inherit;font-family:inherit;color:#fff6de;text-shadow:0 1px 0 rgba(29,22,51,.9),0 0 3px rgba(29,22,51,.9)}
.sh-retry{position:static;z-index:5;min-width:44px;min-height:48px;padding:0 28px;border-radius:999px;border:3px solid #1d1633;background:#fff6de;color:#1d1633;font:900 16px/1 inherit;font-family:inherit;cursor:pointer}
.sh-holo{position:absolute;inset:0 0 6% 0;z-index:2;display:flex;flex-direction:column}
.sh-holo.rise{animation:shrise 1.15s cubic-bezier(.2,.8,.2,1) both}
.sh-holo.rise.lines{-webkit-mask-image:repeating-linear-gradient(to bottom,#000 0 2px,rgba(0,0,0,.35) 2px 4px);mask-image:repeating-linear-gradient(to bottom,#000 0 2px,rgba(0,0,0,.35) 2px 4px)}
.sh-holo.hov>*{animation:shhover 5.6s ease-in-out infinite}
.sh-ell{position:absolute;left:50%;bottom:30%;width:62%;aspect-ratio:7;transform:translateX(-50%);border:2px dashed rgba(255,246,222,.35);border-radius:50%;z-index:2;pointer-events:none;opacity:0;transition:opacity 1.2s ease .6s}.sh-open .sh-ell{opacity:1}
@keyframes shbreath{0%,100%{opacity:.28;transform:translateX(-50%) scale(.92)}50%{opacity:.62;transform:translateX(-50%) scale(1.06)}}
@keyframes shhue{0%,100%{filter:hue-rotate(0deg)}30%{filter:hue-rotate(28deg)}70%{filter:hue-rotate(-28deg)}}
@keyframes shsway{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-2%) scale(1.02)}}
@keyframes shtilt{0%,84%,100%{rotate:0deg}89%{rotate:4deg}94%{rotate:-3deg}97%{rotate:1deg}}
@keyframes shgulp{0%{transform:scale(1,1)}30%{transform:scale(1.05,.9)}65%{transform:scale(.98,1.04)}100%{transform:scale(1,1)}}
@keyframes shspk{0%{opacity:0;transform:translate(0,0) scale(.3) rotate(0)}15%{opacity:.95}60%{opacity:.7}100%{opacity:0;transform:translate(var(--x,10px),-190px) scale(1) rotate(80deg)}}
@keyframes shspin{to{transform:rotate(360deg)}}
@keyframes shabsorb{0%{top:46%;transform:translate(-50%,-50%) scale(1,1);opacity:1}16%{top:42%;transform:translate(-50%,-50%) scale(1.03,1.06)}78%{opacity:1}100%{top:66%;transform:translate(-50%,-50%) scale(.06,.1);opacity:0}}
@keyframes shshake{0%,100%{transform:translateX(0)}20%{transform:translateX(-2.2%)}40%{transform:translateX(2.2%)}60%{transform:translateX(-1.4%)}80%{transform:translateX(1.2%)}}
@keyframes shrise{0%{opacity:0;transform:translateY(22%) scale(.78);filter:brightness(2) saturate(.5)}35%{opacity:.85}48%{opacity:.4}62%{opacity:.95}100%{opacity:1;transform:none;filter:none}}
@keyframes shhover{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.4%)}}
@keyframes shfadein{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
  .sh-on .sh-glow{animation:none;opacity:.4}
  .sh-on .sh-svg,.sh-gulp .sh-svg,.sh-fail .sh-svg{animation:none}
  .sh-on .sh-spk{animation:none;opacity:0}
  .sh-ring svg{animation:none}
  .sh-mirror{animation:shfadeout .5s linear both}
  .sh-holo.rise{animation:shfadein .6s linear both}
  .sh-holo.rise.lines{-webkit-mask-image:none;mask-image:none}
  .sh-holo.hov>*{animation:none}
  .sh-lid{transition:none}
}
@keyframes shfadeout{from{opacity:1}to{opacity:0}}
`;

/** the 2D summon shell: cream scalloped body, a pink quilted inside, a lid that lifts (`open`) */
function ShellArt({ open, hole }: { open: boolean; hole?: boolean }) {
  void hole; void open;
  return (
    <svg className="sh-svg" viewBox="-120 -92 240 176" aria-hidden>
      <defs>
        <linearGradient id="shc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbe9cf" /><stop offset="1" stopColor="#f0c9a4" /></linearGradient>
        <linearGradient id="shl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fdeed6" /><stop offset=".55" stopColor="#f9dcc0" /><stop offset="1" stopColor="#f2bfa6" /></linearGradient>
        <linearGradient id="shp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f9c9d2" /><stop offset="1" stopColor="#ee9fb4" /></linearGradient>
      </defs>
      {/* the pink quilted inside (visible once the lid is lifted) */}
      <g className="sh-in">
        <ellipse cx="0" cy="8" rx="90" ry="26" fill="url(#shp)" stroke="#1d1633" strokeWidth="4" />
        <g fill="none" stroke="#fff3f6" strokeOpacity=".6" strokeWidth="2.6" strokeLinecap="round">
          <path d="M-62 4Q-30 -10 0 -10Q30 -10 62 4" /><path d="M-70 12Q-30 0 0 0Q30 0 70 12" /><path d="M-40 -6L-46 24M-14 -10L-16 30M14 -10L16 30M40 -6L46 24" strokeOpacity=".4" />
        </g>
      </g>
      {/* the base bowl */}
      <path className="sh-body" d="M-98 12C-98 60 -50 82 0 82C50 82 98 60 98 12C60 30 -60 30 -98 12Z" fill="url(#shc)" stroke="#1d1633" strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M-74 36L-66 66M-44 44L-38 74M-14 48L-12 78M14 48L12 78M44 44L38 74M74 36L66 66" stroke="#1d1633" strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />
      {/* the lid: a scalloped dome with ribs */}
      <g className="sh-lid">
        <path d="M-102 14C-102 -62 -60 -76 0 -76C60 -76 102 -62 102 14C70 34 -70 34 -102 14Z" fill="url(#shl)" stroke="#1d1633" strokeWidth="4.5" strokeLinejoin="round" />
        <path d="M-92 4C-70 -22 -50 -34 -24 -38M92 4C70 -22 50 -34 24 -38" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
        <path d="M-72 18L-56 -42M-42 24L-30 -58M0 26L0 -64M42 24L30 -58M72 18L56 -42" stroke="#1d1633" strokeOpacity=".3" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M-98 16Q0 40 98 16" fill="none" stroke="#1d1633" strokeWidth="4" />
        <path d="M-9 -80l-4 8 8 -1z M9 -80l4 8 -8 -1z" fill="#f4b6c0" stroke="#1d1633" strokeWidth="2" strokeLinejoin="round" opacity=".0" />
      </g>
    </svg>
  );
}

const SPARKS = [
  { left: '12%', d: '9s', l: '0s', x: '-14px' }, { left: '26%', d: '12s', l: '2.3s', x: '10px' }, { left: '40%', d: '8s', l: '5.1s', x: '-8px' }, { left: '54%', d: '13s', l: '1.2s', x: '16px' },
  { left: '66%', d: '10s', l: '6.4s', x: '-12px' }, { left: '78%', d: '11s', l: '3.4s', x: '12px' }, { left: '88%', d: '14s', l: '8.2s', x: '-6px' }, { left: '34%', d: '15s', l: '9.6s', x: '8px' }, { left: '72%', d: '9.5s', l: '11s', x: '-10px' },
];
const Star = () => <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden><path d="M12 1l2.8 8.2L23 12l-8.2 2.8L12 23l-2.8-8.2L1 12l8.2-2.8z" fill="#fff6de" /></svg>;

export type ShellStageProps = {
  state: 'generating' | 'ready' | 'failed';
  startedAt?: number | null;
  ears: EarId | null;
  photoUrl: string | null;
  colour: MemberColorId | null;
  wide?: boolean;
  /** the failed screen's sentence: 'photo' (the picture could not be read) or 'other' */
  failKind?: 'photo' | 'other';
  onRetry: () => void;
  /** the hologram (rises above the open shell once `ready`) */
  children?: ReactNode;
};

export function ShellStage({ state, startedAt, ears, photoUrl, colour, wide, failKind = 'other', onRetry, children }: ShellStageProps) {
  const mountAt = useRef(Date.now());
  const from = startedAt ?? mountAt.current;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (state !== 'generating') return; setNow(Date.now()); const h = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(h); }, [state]);
  const elapsed = Math.max(0, now - from);

  // absorb (the mirror is drawn in) only when this stage was MOUNTED while the wait was just starting
  const absorbRef = useRef(state === 'generating' && !!photoUrl && Date.now() - from < ABSORB_MS);
  const [absorbing, setAbsorbing] = useState(absorbRef.current);
  useEffect(() => { if (!absorbRef.current) return; const h = window.setTimeout(() => setAbsorbing(false), ABSORB_MS); return () => window.clearTimeout(h); }, []);
  const prev = useRef(state); // the rise is played only when this stage SAW the wait end
  // the lid: open while the mirror goes in, closed while waiting, open once the figure is there
  const [lidOpen, setLidOpen] = useState(state === 'ready' || absorbRef.current);
  useEffect(() => {
    if (state === 'ready') { const h = window.setTimeout(() => setLidOpen(true), absorbRef.current || prev.current === 'generating' ? 150 : 0); return () => window.clearTimeout(h); }
    if (absorbRef.current && absorbing) { const h = window.setTimeout(() => setLidOpen(false), 1150); return () => window.clearTimeout(h); }
    setLidOpen(false);
  }, [state, absorbing]);
  const [rise, setRise] = useState(false);
  const [lines, setLines] = useState(false);
  useEffect(() => {
    if (prev.current === 'generating' && state === 'ready') { setRise(true); setLines(true); const a = window.setTimeout(() => setLines(false), 1500), b = window.setTimeout(() => setRise(false), 2600); prev.current = state; return () => { window.clearTimeout(a); window.clearTimeout(b); }; }
    prev.current = state;
  }, [state]);

  const phase = waitPhase(elapsed);
  const waiting = state === 'generating' && !absorbing;
  const glow = colour ? MEMBER_COLORS[colour].hex : '#ffd9a8';
  const ms = wide ? 440 : 330;
  const cls = ['sh-wrap', waiting ? 'sh-on' : '', lidOpen ? 'sh-open' : '', state === 'failed' ? 'sh-fail' : '', waiting && phase === 'deep' ? 'sh-deep' : '', absorbRef.current ? 'sh-gulp' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} data-shell-stage={state} data-wait-phase={state === 'generating' ? (absorbing ? 'absorb' : phase) : state} data-lid={lidOpen ? 'open' : 'closed'} style={{ ['--glow' as string]: glow, ['--ms' as string]: `${ms}px` }}>
      <style>{CSS}</style>
      <div className="sh-shell" data-wide={wide ? '1' : '0'} data-shell>
        <div className="sh-glow" aria-hidden />
        <div className="sh-ring" aria-hidden><svg viewBox="0 0 260 100"><ellipse cx="130" cy="50" rx="124" ry="44" fill="none" stroke="#fff6de" strokeOpacity=".55" strokeWidth="2.4" strokeDasharray="3 13" strokeLinecap="round" /></svg></div>
        <ShellArt open={lidOpen} />
        {SPARKS.map((s, i) => <span key={i} className="sh-spk" aria-hidden style={{ left: s.left, ['--d' as string]: s.d, ['--l' as string]: s.l, ['--x' as string]: s.x }}><Star /></span>)}
        <svg className="sh-marks" viewBox="-120 -92 240 176" aria-hidden width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
          <g fill="none" stroke="#fff6de" strokeWidth="4" strokeLinecap="round" strokeOpacity=".8"><path d="M-112 -34l-14 -8M-116 -12h-16M-112 10l-14 8" /><path d="M112 -34l14 -8M116 -12h16M112 10l14 8" /></g>
        </svg>
      </div>
      {absorbRef.current && absorbing && (
        <div className="sh-mirror" aria-hidden data-absorbing>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ears ? `/lab/profile/mirror-ears/${ears}.webp` : '/lab/profile/mirror-cloud1.webp'} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
          <Glass glass={ears ? GLASS_EARS : GLASS_CLOUD} photoUrl={photoUrl} />
        </div>
      )}
      {state === 'ready' && <div className="sh-ell" aria-hidden />}
      {state === 'ready' && <div className={`sh-holo hov${rise ? ' rise' : ''}${lines ? ' lines' : ''}`} data-hologram={rise ? 'rising' : 'settled'}>{children}</div>}
      {state === 'failed' && (
        <div className="sh-failbox" role="alert" data-fail-box>
          <p className="sh-failtext" data-fail-text={failKind}>{FAIL_TEXT[failKind]}</p>
          <button type="button" className="sh-retry" onClick={onRetry} aria-label={RETRY_TEXT} data-retry>{RETRY_TEXT}</button>
        </div>
      )}
    </div>
  );
}
