'use client';
/**
 * 火星の「映画みたい」ためし (client 2026-12-12) — the pieces of the film look the Mars show uses behind its switch
 * (lib/player/marsFilm): one painted key-art stage with a slow camera push and a depth sway, the cinemagraph loop on
 * it, light passes (god rays, bloom, vignette, grain), the film's cuts in and out (a letterbox with a title card, a
 * light wipe), quiet glass-and-gold controls with drawn icons, and code-made cinematic sound cues on the effects bus
 * (so they follow mute and the 効果音 setting). Reduced motion: no push, no sway, no wipe; the cuts are plain fades.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sfxOut } from '@/lib/planetTemplate/sfx';
import { MAGIC_SERIF, tint } from './controls';
import { marsLoopMove, MARS_LOOP_LEVELS, MARS_LOOP_RATE, MARS_MOVE_RATE } from '@/lib/player/marsFilm';

export const FILM_GOLD = '#e9c98a';

/** the viewer asked for less motion */
export function lessMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// ─── sound ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a soft noise buffer, made once per context */
const noiseOf = new WeakMap<AudioContext, AudioBuffer>();
function noise(c: AudioContext): AudioBuffer {
  let b = noiseOf.get(c);
  if (b) return b;
  b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    // brown-ish: warm air, not hiss
    last = (last + (Math.random() * 2 - 1) * 0.06) * 0.985;
    d[i] = last * 3.2;
  }
  noiseOf.set(c, b);
  return b;
}

/**
 * The film's cues, made in code: `enter` a slow orchestral-like swell (a low open fifth rising out of warm air),
 * `climax` a bright shimmer when a film comes on big, `leave` a breath of air sweeping away. Silent when muted.
 */
export function filmCue(kind: 'enter' | 'climax' | 'leave'): void {
  const o = sfxOut();
  if (!o) return;
  const { c, bus } = o;
  const t = c.currentTime + 0.02;
  const out = c.createGain();
  out.gain.value = 0;
  out.connect(bus);
  const dur = kind === 'enter' ? 3.2 : kind === 'climax' ? 1.8 : 1.1;
  const peak = kind === 'enter' ? 0.55 : kind === 'climax' ? 0.32 : 0.45;
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(peak, t + (kind === 'leave' ? 0.18 : dur * 0.55));
  out.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const stop = t + dur + 0.05;
  // air: filtered noise, its filter sweeping (up into the scene, away out of it)
  const air = c.createBufferSource();
  air.buffer = noise(c);
  air.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.8;
  const f0 = kind === 'leave' ? 2400 : 260;
  const f1 = kind === 'leave' ? 220 : kind === 'climax' ? 3800 : 1500;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
  const ag = c.createGain();
  ag.gain.value = kind === 'climax' ? 0.25 : 0.7;
  air.connect(bp).connect(ag).connect(out);
  air.start(t);
  air.stop(stop);
  if (kind === 'leave') return;
  // the chord: an open fifth and its octave (enter, low and warm) / a high shimmer (climax)
  const notes = kind === 'enter' ? [73.42, 110, 146.83, 220] : [880, 1318.5, 1760];
  for (const [i, hz] of notes.entries()) {
    const osc = c.createOscillator();
    osc.type = kind === 'enter' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(hz * (kind === 'enter' ? 0.985 : 1), t);
    osc.frequency.linearRampToValueAtTime(hz, t + dur * 0.6);
    osc.detune.value = (i % 2 ? 1 : -1) * 6;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(kind === 'enter' ? 180 : 6000, t);
    lp.frequency.linearRampToValueAtTime(kind === 'enter' ? 1400 : 6000, t + dur * 0.7);
    const g = c.createGain();
    g.gain.value = kind === 'enter' ? 0.09 : 0.05 / (i + 1);
    osc.connect(lp).connect(g).connect(out);
    osc.start(t + (kind === 'climax' ? i * 0.07 : 0));
    osc.stop(stop);
  }
}

// ─── the stage ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The painted key art covering the screen (as `object-fit: cover`), with its children placed on the picture in
 * percent of it — the floating screen's video sits on the painted screen at any size. A slow push in and a small depth
 * sway with the finger / the mouse / the tilt (layers given `data-depth` move more). The loop video, when there,
 * plays over the still in the same frame (it fades in once it runs, so a slow network shows the still).
 */
export function FilmStage({ src, loop, mask, size, pos = [0.5, 0.5], children, testId }: { src: string; loop?: string | null; /** the cinemagraph's mask (white = the crisp still stays over the moving video) */ mask?: string | null; size: readonly [number, number]; pos?: readonly [number, number]; children?: ReactNode; testId?: string }) {
  const root = useRef<HTMLDivElement | null>(null);
  const [looping, setLooping] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (!el || lessMotion()) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const move = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      tx = Math.max(-1, Math.min(1, e.gamma / 25));
      ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      x += (tx - x) * 0.04;
      y += (ty - y) * 0.04;
      el.style.setProperty('--px', x.toFixed(4));
      el.style.setProperty('--py', y.toFixed(4));
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('deviceorientation', tilt);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('deviceorientation', tilt);
    };
  }, []);
  const ar = size[0] / size[1];
  const plate: CSSProperties = {
    position: 'absolute',
    width: `max(100vw, calc(100dvh * ${ar.toFixed(5)}))`,
    height: `max(100dvh, calc(100vw / ${ar.toFixed(5)}))`,
    left: `calc((100vw - max(100vw, calc(100dvh * ${ar.toFixed(5)}))) * ${pos[0]})`,
    top: `calc((100dvh - max(100dvh, calc(100vw / ${ar.toFixed(5)}))) * ${pos[1]})`,
  };
  return (
    <div ref={root} className="mfStage pointer-events-none absolute inset-0 overflow-hidden" data-testid={testId}>
      <div className="mfPush absolute inset-0">
        <div style={plate} className="mfSway">
          <img src={src} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full" />
          {loop && (
            <video
              src={loop}
              muted
              loop
              autoPlay
              playsInline
              preload="auto"
              aria-hidden
              className="absolute inset-0 h-full w-full transition-opacity duration-1000"
              style={{ opacity: looping ? 1 : 0, objectFit: 'fill' }}
              onPlaying={() => setLooping(true)}
              data-testid="film-loop"
            />
          )}
          {/* the cinemagraph: the still stays crisp over the video wherever nothing should move */}
          {loop && mask && looping && <img src={src} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full" style={{ maskImage: `url(${mask})`, WebkitMaskImage: `url(${mask})`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%' }} />}
          <div className="pointer-events-auto absolute inset-0">{children}</div>
        </div>
      </div>
      <style>{STAGE_CSS}</style>
    </div>
  );
}

const STAGE_CSS = `
.mfPush{animation:mfPush 38s ease-in-out infinite alternate;transform-origin:50% 38%;will-change:transform}
@keyframes mfPush{from{transform:scale(1.02)}to{transform:scale(1.085)}}
.mfSway{transform:translate3d(calc(var(--px,0) * -10px),calc(var(--py,0) * -6px),0)}
@media (prefers-reduced-motion: reduce){.mfPush{animation:none;transform:scale(1.02)}.mfSway{transform:none}}
`;

// ─── light ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The light passes over the whole frame: god rays from the light (`from`, in % of the screen) breathing slowly, a
 * bloom in the scene's colour, the vignette, a film grain. All pointer-transparent.
 */
export function FilmLight({ colour, from = [50, 22], rays = true, pulseVar }: { colour: string; from?: readonly [number, number]; rays?: boolean; pulseVar?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden data-testid="film-light">
      {rays && (
        <div
          className="mfRays absolute inset-0"
          style={{
            background: `repeating-conic-gradient(from 180deg at ${from[0]}% ${from[1]}%, rgba(255,228,180,0) 0deg, rgba(255,228,180,.08) 3deg, rgba(255,228,180,0) 7deg, rgba(255,228,180,0) 13deg)`,
            maskImage: `radial-gradient(circle at ${from[0]}% ${from[1]}%, #000 0%, rgba(0,0,0,.45) 35%, transparent 75%)`,
            WebkitMaskImage: `radial-gradient(circle at ${from[0]}% ${from[1]}%, #000 0%, rgba(0,0,0,.45) 35%, transparent 75%)`,
            mixBlendMode: 'screen',
          }}
        />
      )}
      <div className="absolute inset-0 transition-[background] duration-1000" style={{ background: `radial-gradient(ellipse 70% 45% at ${from[0]}% ${from[1] + 8}%, ${tint(colour, 0.22)} 0%, transparent 70%)`, mixBlendMode: 'screen', opacity: pulseVar ? 'calc(0.75 + var(--mp, 0) * 0.35)' : 0.85 }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 120% 95% at 50% 45%, transparent 52%, rgba(6,2,12,.62) 100%)' }} />
      <div className="mfGrain absolute -inset-[50%]" />
      <style>{LIGHT_CSS}</style>
    </div>
  );
}

const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;
const LIGHT_CSS = `
.mfRays{animation:mfRays 14s ease-in-out infinite alternate;opacity:.8}
@keyframes mfRays{from{opacity:.55;filter:blur(1px)}to{opacity:1;filter:blur(2px)}}
.mfGrain{background-image:${GRAIN};opacity:.09;mix-blend-mode:overlay;animation:mfGrain .9s steps(4) infinite}
@keyframes mfGrain{0%{transform:translate(0,0)}25%{transform:translate(-3%,2%)}50%{transform:translate(2%,-3%)}75%{transform:translate(-2%,-1%)}100%{transform:translate(1%,3%)}}
@media (prefers-reduced-motion: reduce){.mfRays,.mfGrain{animation:none}}
`;

// ─── the cuts ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * In: black, the letterbox opens from the middle like a lens, the title card (a thin gold rule, the place in serif)
 * holds and fades; the bars settle to a thin cinema frame. Out (`leaving`): a warm light wipe sweeps across and the
 * bars close. Pointer-transparent once open.
 */
export function FilmCurtain({ title, sub, leaving, bars = true }: { title: string; sub?: string; leaving?: boolean; bars?: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-0 ${leaving ? 'mfOut' : 'mfIn'}`} style={{ zIndex: 20 }} aria-hidden data-testid="film-curtain" data-leaving={leaving ? '1' : '0'}>
      <div className="mfBlack absolute inset-0 bg-black" />
      {bars && (
        <>
          <div className="mfBarT absolute inset-x-0 top-0 bg-black" />
          <div className="mfBarB absolute inset-x-0 bottom-0 bg-black" />
        </>
      )}
      <div className="mfCard absolute inset-0 flex flex-col items-center justify-center gap-3 text-center" style={{ fontFamily: MAGIC_SERIF }}>
        <div className="flex items-center gap-3" style={{ color: FILM_GOLD }}>
          <i className="mfRule block h-px w-[min(18vw,120px)]" style={{ background: `linear-gradient(to right, transparent, ${FILM_GOLD})` }} />
          <span className="text-[11px] tracking-[0.5em]">火星</span>
          <i className="mfRule block h-px w-[min(18vw,120px)]" style={{ background: `linear-gradient(to left, transparent, ${FILM_GOLD})` }} />
        </div>
        <div className="text-[clamp(22px,5.6vw,40px)] tracking-[0.18em] text-white" style={{ textShadow: '0 0 24px rgba(233,201,138,.45)' }}>
          {title}
        </div>
        {sub && <div className="text-[12px] tracking-[0.3em] text-white/60">{sub}</div>}
      </div>
      <div className="mfWipe absolute inset-y-0 -left-[60%] w-[60%]" style={{ background: 'linear-gradient(100deg, transparent 0%, rgba(255,226,170,.0) 10%, rgba(255,232,190,.85) 50%, rgba(255,226,170,0) 90%, transparent 100%)', filter: 'blur(6px)' }} />
      <style>{CURTAIN_CSS}</style>
    </div>
  );
}

const CURTAIN_CSS = `
.mfIn .mfBlack{animation:mfBlackIn 2.6s ease-in-out both}
@keyframes mfBlackIn{0%,35%{opacity:1}100%{opacity:0}}
.mfIn .mfBarT,.mfIn .mfBarB{animation:mfBars 3.2s cubic-bezier(.6,0,.2,1) both}
@keyframes mfBars{0%{height:50%}40%{height:50%}100%{height:min(3.2vh,26px)}}
.mfIn .mfCard{animation:mfCard 3.4s ease-in-out both}
@keyframes mfCard{0%{opacity:0;transform:scale(.985);letter-spacing:.02em}22%{opacity:1}68%{opacity:1}100%{opacity:0;transform:scale(1.02)}}
.mfIn .mfRule{animation:mfRule 1.6s cubic-bezier(.3,.9,.3,1) .2s both}
@keyframes mfRule{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.mfIn .mfWipe{display:none}
.mfOut .mfBlack{animation:mfBlackOut .6s ease-in .2s both}
@keyframes mfBlackOut{from{opacity:0}to{opacity:1}}
.mfOut .mfBarT,.mfOut .mfBarB{animation:mfBarsOut .55s cubic-bezier(.6,0,.4,1) both}
@keyframes mfBarsOut{from{height:min(3.2vh,26px)}to{height:50%}}
.mfOut .mfCard{display:none}
.mfOut .mfWipe{animation:mfWipe .6s cubic-bezier(.5,0,.3,1) both}
@keyframes mfWipe{from{transform:translateX(0)}to{transform:translateX(300%)}}
@media (prefers-reduced-motion: reduce){
.mfIn .mfBarT,.mfIn .mfBarB{animation:none;height:min(3.2vh,26px)}
.mfIn .mfBlack{animation:mfBlackIn 1.2s linear both}
.mfIn .mfCard{animation:mfCardFade 2.4s linear both}
@keyframes mfCardFade{0%{opacity:0}20%,70%{opacity:1}100%{opacity:0}}
.mfOut .mfBarT,.mfOut .mfBarB{animation:none;height:min(3.2vh,26px)}
.mfOut .mfWipe{display:none}
}
`;

// ─── the controls ──────────────────────────────────────────────────────────────────────────────────────────────────

/** the drawn icons (no glyphs, no emoji) */
export function FilmIcon({ name, size = 18 }: { name: 'back' | 'prev' | 'next' | 'play' | 'up' | 'down'; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {name === 'back' && <path d="M15 5 8 12l7 7" {...p} />}
      {name === 'prev' && (
        <>
          <path d="M7 6v12" {...p} />
          <path d="M18 6l-8 6 8 6" {...p} />
        </>
      )}
      {name === 'next' && (
        <>
          <path d="M17 6v12" {...p} />
          <path d="M6 6l8 6-8 6" {...p} />
        </>
      )}
      {name === 'play' && <path d="M8 5.5v13l10.5-6.5z" {...p} />}
      {name === 'up' && <path d="M5 15l7-7 7 7" {...p} />}
      {name === 'down' && <path d="M5 9l7 7 7-7" {...p} />}
    </svg>
  );
}

/**
 * a quiet control (client 2026-12-12: the glass-and-gold buttons read cheap over the loops): no glass, no ring — a thin
 * line icon in warm white with a soft dark halo behind it, so it melts into the edge of the picture and still reads on
 * bright clouds. The hit area stays ≥ 44 px (the caller's size).
 */
export const filmGlass: CSSProperties = {
  background: 'radial-gradient(circle, rgba(12,6,4,.34) 0%, rgba(12,6,4,.16) 45%, rgba(12,6,4,0) 72%)',
  borderWidth: 0,
  color: 'rgba(255,246,232,.9)',
  filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.55))',
};

/** a quiet text button (シアターで観る, 飛びつづける, the hint): a hairline, a faint dark veil, no blur */
export const filmPill: CSSProperties = {
  background: 'linear-gradient(180deg, rgba(10,6,4,.34), rgba(10,6,4,.22))',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'rgba(255,240,220,.32)',
  color: 'rgba(255,246,232,.94)',
  textShadow: '0 1px 3px rgba(0,0,0,.6)',
};

/** the title in the top bar: the place in small serif between two gold hairlines */
export function FilmTitle({ text }: { text: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5" style={{ color: '#f3e6cc', fontFamily: MAGIC_SERIF }} data-testid="film-title">
      <i className="block h-px w-5 shrink-0 sm:w-10" style={{ background: `linear-gradient(to right, transparent, ${FILM_GOLD})` }} />
      <span className="truncate whitespace-nowrap text-[12px] tracking-[0.32em] sm:text-[13px]">{text}</span>
      <i className="block h-px w-5 shrink-0 sm:w-10" style={{ background: `linear-gradient(to left, transparent, ${FILM_GOLD})` }} />
    </div>
  );
}

/** a credit, as in a film's lower third: the title in serif over a gold rule, the maker below */
export function FilmCredit({ title, name, colour, out, testId, style }: { title: string; name: string; colour: string; out?: boolean; testId?: string; style?: CSSProperties }) {
  return (
    <div className="pointer-events-none flex flex-col items-center text-center transition-opacity duration-700" style={{ fontFamily: MAGIC_SERIF, opacity: out ? 0 : 1, ...style }} data-testid={testId}>
      <div className="mfCredit max-w-[86vw] truncate text-[clamp(16px,4.4vw,26px)] tracking-[0.12em] text-white" style={{ textShadow: `0 0 22px ${tint(colour, 0.55)}, 0 2px 8px rgba(0,0,0,.6)` }}>
        {title || '　'}
      </div>
      <i className="mfCreditRule my-1.5 block h-px w-[min(46vw,260px)]" style={{ background: `linear-gradient(to right, transparent, ${FILM_GOLD}, transparent)` }} />
      <div className="max-w-[86vw] truncate text-[11px] tracking-[0.36em]" style={{ color: tint(FILM_GOLD, 0.95), textShadow: '0 1px 2px rgba(0,0,0,.9), 0 0 10px rgba(0,0,0,.75)' }}>
        {name}
      </div>
      <style>{`.mfCredit{animation:mfCreditIn 1.1s cubic-bezier(.2,.8,.2,1) both}.mfCreditRule{animation:mfRule 1.2s cubic-bezier(.3,.9,.3,1) .15s both}@keyframes mfCreditIn{from{opacity:0;letter-spacing:.32em;filter:blur(4px)}to{opacity:1;letter-spacing:.12em;filter:blur(0)}}@keyframes mfRule{from{transform:scaleX(0)}to{transform:scaleX(1)}}@media (prefers-reduced-motion: reduce){.mfCredit,.mfCreditRule{animation:none}}`}</style>
    </div>
  );
}

// ─── the chase as height loops ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The UFO chase's world (client 2026-12-12): one fast painted fly-through loop per height, full screen. `want` is the
 * height asked for; it is reached one height at a time — the climb (or the reversed climb, a dive) fades in over the
 * running loop, plays fast, and its last frame IS the next loop's first frame, so the next loop takes over without a
 * seam. The loops on standby wait on their first frame; the moves next to the height are fetched ahead. Reduced
 * motion: the still paintings, a plain cut between them. `onAt` tells which height is on screen.
 */
export function LoopSky({ want, onAt }: { want: number; onAt?: (at: number) => void }) {
  const still = lessMotion();
  const [at, setAt] = useState(Math.max(0, Math.min(MARS_LOOP_LEVELS.length - 1, want)));
  const [move, setMove] = useState<{ src: string; next: number } | null>(null);
  const [moveOn, setMoveOn] = useState(false);
  // the move ended and the next loop is starting: the move's last frame (= the loop's first) stays on top until the
  // loop really paints, so there is never a dark frame between them
  const [handing, setHanding] = useState(false);
  const loops = useRef<(HTMLVideoElement | null)[]>([]);
  const handRef = useRef(false);
  handRef.current = handing;
  const done = () => {
    if (!handRef.current) return;
    handRef.current = false;
    // the move fades off over the loop (a decoder's first frame can be dark for an instant: it stays under the fade)
    setMoveOn(false);
    window.setTimeout(() => {
      setMove(null);
      setHanding(false);
    }, 260);
  };
  // the loop on screen runs; the others rest on their first frame (the frame a move ends on)
  useEffect(() => {
    loops.current.forEach((v, i) => {
      if (!v) return;
      if (i === at && !still) {
        v.playbackRate = MARS_LOOP_RATE;
        void v.play().catch(() => {});
      } else {
        v.pause();
        try {
          v.currentTime = 0;
        } catch {
          // not loaded yet: it starts at 0 anyway
        }
      }
    });
    onAt?.(at);
  }, [at, still, onAt]);
  useEffect(() => {
    if (move) return;
    const m = marsLoopMove(at, want);
    if (!m) return;
    if (still) setAt(m.next);
    else setMove(m);
  }, [want, at, move, still]);
  const ahead = [marsLoopMove(at, at + 1), marsLoopMove(at, at - 1)].filter((m): m is { src: string; next: number } => !!m && m.src !== move?.src);
  const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  return (
    <div className="pointer-events-none absolute inset-0 isolate overflow-hidden bg-[#1a0d10]" aria-hidden data-testid="loop-sky" data-at={MARS_LOOP_LEVELS[at].id} data-moving={move ? '1' : undefined}>
      {MARS_LOOP_LEVELS.map((l, i) => (
        <video
          key={l.id}
          ref={(v) => {
            loops.current[i] = v;
          }}
          src={l.loop}
          poster={l.poster}
          muted
          loop
          playsInline
          preload={Math.abs(i - at) <= 1 ? 'auto' : 'metadata'}
          onPlaying={(e) => {
            if (i !== at || !handing) return;
            // once the loop has really presented a couple of frames (not just "playing"), the move lets go
            const v = e.currentTarget as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
            if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => v.requestVideoFrameCallback!(() => v.requestVideoFrameCallback!(done)));
            else window.setTimeout(done, 120);
          }}
          // every loop stays drawn (stacked, the one on screen on top): a video layer shown from hidden can flash a
          // dark frame before its first picture, so the next loop is always already on screen underneath
          style={{ ...fill, zIndex: i === at ? 2 : 1 }}
          data-testid={`loop-${l.id}`}
        />
      ))}
      {move && (
        <video
          key={move.src}
          src={move.src}
          muted
          autoPlay
          playsInline
          preload="auto"
          ref={(v) => {
            if (v) v.playbackRate = MARS_MOVE_RATE;
          }}
          onPlaying={(e) => {
            e.currentTarget.playbackRate = MARS_MOVE_RATE;
            setMoveOn(true);
          }}
          onEnded={() => {
            handRef.current = true;
            setHanding(true);
            setAt(move.next);
            // a loop that never says it plays (a blocked autoplay): let go anyway
            window.setTimeout(done, 1200);
          }}
          onError={() => {
            handRef.current = true;
            setAt(move.next);
            done();
          }}
          style={{ ...fill, zIndex: 3, opacity: moveOn ? 1 : 0, transition: moveOn ? 'opacity .32s ease-out' : 'opacity .24s ease-in' }}
          data-testid="loop-move"
        />
      )}
      {/* the climbs next to this height, fetched ahead so a tap starts at once */}
      {ahead.map((m) => (
        <video key={`pre-${m.src}`} src={m.src} muted playsInline preload="auto" style={{ display: 'none' }} />
      ))}
    </div>
  );
}
