'use client';

import { onSkyGate, skyGate, storyPlay } from '@/lib/onboarding/storyPlay';
import { activeQualities, adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { HomePlanet, HomeWork } from '@obolo/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MAGIC_ROUND } from '@/components/player/controls';
import { InkSprite, ScaledStroke, playSe, useUiTokens } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { audioCtx } from '@/lib/onboarding/audio';
import { isShowHeld, useShowBati } from '@/lib/bati/showBati';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { SKY_PLACE, type SkySource } from '@/lib/planetTemplate/sky';
import { sfxGain } from '@/lib/sfxVolume';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import {
  LIFT,
  SKY_JUMP_ART,
  WORLD,
  clamp,
  findPlaces,
  hash01,
  landedPeople,
  layoutPlaces,
  markHandoff,
  runSavers,
  newFlight,
  phaseLength,
  placeUnder,
  placeWords,
  stepFlight,
  type Flight,
  type LiftSpec,
  type SkyJumpPhase,
  type SkyPlace,
} from '@/lib/player/skyJump';

/**
 * 上空ジャンプ (client 2026-12-08), shared by the eight 動かして遊ぶ rides: the cloud button (the same shape and place on
 * every ride: the right edge, a little above the middle), the planet's own lift-off drawn over the paused ride, the sky
 * map where your shadow moves over the planet's places, and the coming down onto the one chosen — then the ride carries
 * on there (`useSkyJump`'s people: that place's people first; the ride is mounted again under the landing).
 */

interface SkyJumpEnv {
  planet: HomePlanet;
  source: SkySource | null;
  /** your figure on this planet (Uranus: hanging under the balloons) */
  me?: string | null;
}

const SkyJumpContext = createContext<SkyJumpEnv | null>(null);

/** the home gives the shows its sky (the places and landing on one) */
export function SkyJumpProvider({ planet, source, me, children }: SkyJumpEnv & { children: ReactNode }) {
  const v = useMemo(() => ({ planet, source, me }), [planet, source, me]);
  return <SkyJumpContext.Provider value={v}>{children}</SkyJumpContext.Provider>;
}

export interface SkyJumpLanded {
  key: string;
  name: string;
  found: number;
}

export interface SkyJumpState<P = HomePerson> {
  /** the ride waits (lift-off, the sky, the coming down) */
  busy: boolean;
  /** the ride is taken away for a moment (between the old place and the new) */
  away: boolean;
  /** who the ride meets: after a landing, that place's people first */
  people: P[];
  /** changes on every landing: the ride is mounted again with it */
  rideKey: number;
  /** kept across landings (what a ride has collected: balloons, stars …) */
  carry: { current: Record<string, unknown> };
  /** the last place landed on */
  landed: SkyJumpLanded | null;
  /** the button and the jump (portalled over the show) */
  node: ReactNode;
}

const calmQuery = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * a ride's sky jump: `active` while the ride is running (its button shows), `people` the ride's own people (yours
 * included). A show without a sky (the story's homes with none, a preview without a provider) gets no button.
 */
export function useSkyJump<P extends { id: string } = HomePerson>(o: {
  planet: HomePlanet;
  active: boolean;
  people: P[];
  /**
   * client 2026-12-08 (着地したら旅の続き): the ride carries on after landing — it is mounted again at once (no gap), the
   * hand-off is marked in `carry` (isHandoff: its clean-up leaves the beat playing) and it reads back what it saved there
   */
  continues?: boolean;
  /** the ride's tilt steering is on: the sky steers by tilt too (and offers its own toggle either way) */
  tilt?: boolean;
  /** client 2026-12-12 (火星の映画モード): the button drawn quiet — a thin line cloud, no white disc (SkyButton `quiet`) */
  quiet?: boolean;
}): SkyJumpState<P> {
  const env = useContext(SkyJumpContext);
  const [phase, setPhase] = useState<SkyJumpPhase>('idle');
  const [people, setPeople] = useState<P[] | null>(null);
  const [rideKey, setRideKey] = useState(0);
  const [away, setAway] = useState(false);
  const [landed, setLanded] = useState<SkyJumpLanded | null>(null);
  const carry = useRef<Record<string, unknown>>({});
  const base = people ?? o.people;
  const can = !!env?.source && env.planet === o.planet;
  // the jump's pictures and places get ready while the ride runs (after its own start has settled)
  useEffect(() => {
    if (!can || !o.active || !env?.source) return;
    const tm = window.setTimeout(() => void prepareSkyJump(o.planet, env.source!, env.me ?? null), 2500);
    return () => window.clearTimeout(tm);
  }, [can, o.active, o.planet, env]);
  const start = useCallback(() => {
    if (phase !== 'idle') return;
    storyPlay('sky'); // M-R421: the first Saturn's story waits for this (nobody listens outside it)
    setPhase('lift');
  }, [phase]);
  // M-R421: while the story plays the ride, the cloud button waits for its count, then glows (lib/onboarding/storyPlay)
  const gate = useSyncExternalStore(onSkyGate, skyGate, () => null);
  const onLand = useCallback(
    (place: SkyPlace, works: HomeWork[]) => {
      storyPlay('land');
      const r = landedPeople(o.planet, works, base);
      setLanded({ key: place.key, name: place.name, found: r.found });
      if (o.continues) {
        // carries on: swapped in one go under the landing — the beat keeps playing, the ride reads its carry back
        runSavers(carry.current);
        markHandoff(carry.current);
        setPeople(r.people);
        setRideKey((k) => k + 1);
        return;
      }
      // the old ride goes first (its beat fades and stops), the new one comes in under the landing
      setAway(true);
      window.setTimeout(() => {
        setPeople(r.people);
        setRideKey((k) => k + 1);
        setAway(false);
      }, 850);
    },
    [o.planet, o.continues, base],
  );
  const node =
    can && (o.active || phase !== 'idle') && typeof document !== 'undefined'
      ? createPortal(
          <>
            {phase === 'idle' && o.active && gate !== 'hidden' && <SkyButton planet={o.planet} onPress={start} beckon={gate === 'beckon'} quiet={!!o.quiet} />}
            {phase !== 'idle' && env && (
              <SkyJumpLayer
                planet={o.planet}
                source={env.source!}
                me={env.me ?? null}
                phase={phase}
                setPhase={setPhase}
                onLand={onLand}
                tilt={!!o.tilt}
              />
            )}
          </>,
          document.body,
        )
      : null;
  return { busy: phase !== 'idle', away, people: base, rideKey, carry, landed, node };
}

/**
 * The sky button: the same on every ride (right edge, above the middle — clear of the top chips, the PiP and Bati).
 * Stage 1 of the polish (client 2026-12-14, C6: the cloud with ↑ read as 「雲にアップロード」): a brush stroke rising out
 * of a band of cloud towards two small stars — "up into the sky" — on a blot of the planet's night ink (the brush kit),
 * 「上空へ」 in the brush face under it on its own stroke of ink. `quiet` (Mars's film mode) is the same, lighter.
 */
export function SkyButton({ planet: _planet, onPress, beckon = false, quiet = false }: { planet: HomePlanet; onPress: () => void; /** M-R421: the story's spotlight — the screen dimmed but for the button, two rings, a finger, 「タップ！」 */ beckon?: boolean; /** lighter: the blot see-through, melting into the picture (the story's spotlight keeps the full one) */ quiet?: boolean }) {
  const t = useUiTokens();
  const soft = quiet && !beckon;
  return (
    <>
    {beckon && <SkySpotlight />}
    <button
      type="button"
      data-show-over=""
      data-testid="sky-jump-button"
      data-quiet={soft ? '1' : undefined}
      aria-label="上空へ"
      className="bu-press"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.dataset.down = '1';
      }}
      onPointerUp={(e) => delete e.currentTarget.dataset.down}
      onPointerLeave={(e) => delete e.currentTarget.dataset.down}
      onClick={(e) => {
        e.stopPropagation();
        playSe('swipe');
        onPress();
      }}
      style={{ position: 'fixed', right: 'calc(env(safe-area-inset-right) + 6px)', top: '38%', zIndex: 1005, width: 'calc(68px * var(--bu, 1))', minHeight: 'calc(76px * var(--bu, 1))', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: 0, padding: 0, background: 'transparent', touchAction: 'manipulation', color: t.text, cursor: 'pointer' }}
    >
      <span aria-hidden style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 'calc(54px * var(--bu, 1))', height: 'calc(54px * var(--bu, 1))', animation: soft ? undefined : 'skyjump-bob 2.6s ease-in-out infinite' }} className="bu-anim">
        <span style={{ position: 'absolute', left: '50%', top: '50%', width: '124%', transform: 'translate(-50%, -50%) rotate(-8deg)' }}>
          <InkSprite sprite={pick('bloom', 'sky-jump')} w={0} colour={t.ink} opacity={soft ? 0.55 : 0.9} style={{ width: '100%', height: 'auto', aspectRatio: '1.25 / 1' }} />
        </span>
        <SkyGlyph colour={t.text} glint={t.light} />
      </span>
      <span style={{ position: 'relative', marginTop: 'calc(2px * var(--bu, 1))', padding: '0 calc(10px * var(--bu, 1))', fontFamily: BRUSH_FACE, fontSize: 'calc(13px * var(--bu, 1))', letterSpacing: '0.1em', WebkitTextStroke: `0.03em ${t.text}` }}>
        <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(26px * var(--bu, 1))', transform: 'translateY(-50%)' }}>
          <ScaledStroke sprite={pick('band', 'sky-jump-label')} colour={t.ink} h={26} opacity={soft ? 0.6 : 0.85} />
        </span>
        <span style={{ position: 'relative' }}>上空へ</span>
      </span>
      <style>{`@keyframes skyjump-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}`}</style>
    </button>
    </>
  );
}

/** a brush stroke rising out of a band of cloud towards two small stars (the sky above this place) */
function SkyGlyph({ colour, glint }: { colour: string; glint: string }) {
  return (
    <svg width="64%" height="64%" viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ position: 'relative' }}>
      <path d="M3.5 25.2c2.2-1.9 4.6-1.9 6.6-.3 1.6-2.4 4.9-2.6 6.6-.6 1.9-1.6 4.6-1.4 6 .4 1.9-.6 3.6.1 5 1.2" stroke={colour} strokeWidth={2.1} opacity={0.85} />
      <path d="M15.6 22.2c.3-5.2.9-9.6 2.4-14.4" stroke={colour} strokeWidth={2.8} />
      <path d="M13.2 11.6c1.9-1.5 3.4-3 4.8-4.8 1.2 1.9 2.3 3.6 4 5.2" stroke={colour} strokeWidth={2.6} />
      <path d="M25.5 4.2l.7 1.6 1.7.4-1.4 1 .3 1.7-1.3-1-1.4.8.4-1.6-1.2-1.1 1.7-.2z" fill={glint} stroke="none" />
      <circle cx="7.6" cy="8.4" r="1.15" fill={glint} />
    </svg>
  );
}

/**
 * M-R421 (D04-S003): the spotlight on the cloud button — black 55% over the screen but a ~45 px hole round the button,
 * the button pulsing, two gold rings going out, a drawn gold arrow poking it from the left, 「タップ！」 under it. It takes every
 * touch but the button's (the button sits above it).
 */
function SkySpotlight() {
  const at = 'calc(100% - env(safe-area-inset-right) - 42px) 38%';
  return (
    <div
      aria-hidden
      data-testid="sky-spotlight"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0"
      style={{ zIndex: 1004, background: `radial-gradient(circle at ${at}, rgba(0,0,0,0) 0 44px, rgba(0,0,0,.55) 52px)` }}
    >
      {[0, 0.6].map((d) => (
        <span key={d} className="absolute rounded-full" style={{ right: 'calc(env(safe-area-inset-right) + 10px)', top: 'calc(38% - 32px)', width: 64, height: 64, border: '2px solid rgba(255,214,120,.95)', animation: `skyspot-ring 1.4s ${d}s ease-out infinite` }} />
      ))}
      {/* a drawn gold pointer (no emoji): an arrow with a soft glow, poking towards the button */}
      <span className="absolute" style={{ right: 'calc(env(safe-area-inset-right) + 78px)', top: 'calc(38% - 15px)', width: 34, height: 30, animation: 'skyspot-poke .6s ease-in-out infinite alternate', filter: 'drop-shadow(0 0 6px rgba(255,214,120,.75)) drop-shadow(0 1px 2px rgba(0,0,0,.6))' }}>
        <svg viewBox="0 0 34 30" width="34" height="30">
          <defs>
            <linearGradient id="skyspot-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff1c4" />
              <stop offset=".5" stopColor="#e9c46f" />
              <stop offset="1" stopColor="#a8742a" />
            </linearGradient>
          </defs>
          <path d="M2 11h17V3.5L32 15 19 26.5V19H2z" fill="url(#skyspot-gold)" stroke="#5a3a10" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="absolute text-[13px] font-black text-white" style={{ right: 'calc(env(safe-area-inset-right) + 22px)', top: 'calc(38% + 40px)', textShadow: '0 1px 4px #000' }}>
        タップ！
      </span>
      <style>{`@keyframes skyspot-ring{from{transform:scale(1);opacity:.95}to{transform:scale(2.2);opacity:0}}@keyframes skyspot-poke{from{transform:translateX(0)}to{transform:translateX(10px)}}[data-testid=sky-jump-button]{animation:skyspot-pulse .9s ease-in-out infinite}@keyframes skyspot-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}@media (prefers-reduced-motion: reduce){[data-testid=sky-spotlight] span,[data-testid=sky-jump-button]{animation:none!important}}`}</style>
    </div>
  );
}

// --- the sounds (made in code; the effects' volume setting) ---------------------------------------------------------

function noiseBuffer(c: AudioContext): AudioBuffer {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
let noise: AudioBuffer | null = null;
function whoosh(dur = 1.2, f0 = 300, f1 = 2400, level = 0.5) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || !g0) return;
  noise ??= noiseBuffer(c);
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.9;
  const t = c.currentTime;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level * g0, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(c.destination);
  s.start(t);
  s.stop(t + dur + 0.05);
}
function chime(notes: number[], level = 0.22, gap = 0.07) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || !g0) return;
  const t = c.currentTime;
  notes.forEach((hz, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz;
    const g = c.createGain();
    const at = t + i * gap;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level * g0, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + 1);
  });
}
function thump(level = 0.5) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || !g0) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.3);
  const g = c.createGain();
  g.gain.setValueAtTime(level * g0, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.45);
}
/** the wind while you fly (soft, low) */
function windLoop(): { stop(): void; set(v: number): void } | null {
  const c = audioCtx();
  if (!c) return null;
  noise ??= noiseBuffer(c);
  const s = c.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 520;
  const g = c.createGain();
  g.gain.value = 0;
  s.connect(f).connect(g).connect(c.destination);
  s.start();
  const set = (v: number) => g.gain.setTargetAtTime(v * 0.16 * sfxGain(), c.currentTime, 0.25);
  set(1);
  return {
    set,
    stop() {
      g.gain.setTargetAtTime(0, c.currentTime, 0.2);
      setTimeout(() => {
        try {
          s.stop();
        } catch {
          /* gone */
        }
      }, 800);
    },
  };
}

// --- pictures ---------------------------------------------------------------------------------------------------

const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((done) => {
      const i = new Image();
      i.onload = () => {
        const dec = typeof i.decode === 'function' ? i.decode() : Promise.resolve();
        dec.then(() => done(i.naturalWidth ? i : null), () => done(i.naturalWidth ? i : null));
      };
      i.onerror = () => done(null);
      // a picture that never answers (slow network) must not hold the whole jump: drawn without it after 8 s
      window.setTimeout(() => done(i.naturalWidth ? i : null), 8000);
      i.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

/** a soft glow dot, drawn once */
function glowDot(colour: string, size = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, colour);
  g.addColorStop(0.35, colour + 'aa');
  g.addColorStop(1, colour + '00');
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}
/** a soft cloud puff, drawn once */
function cloudPuff(size = 256, tint = '#ffffff'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = Math.round(size * 0.62);
  const x = c.getContext('2d')!;
  for (let i = 0; i < 9; i++) {
    const cx = size * (0.18 + hash01(i * 3 + 1) * 0.64);
    const cy = c.height * (0.42 + hash01(i * 5 + 2) * 0.22);
    const r = size * (0.14 + hash01(i * 7 + 3) * 0.12);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, tint + 'f0');
    g.addColorStop(0.6, tint + 'b0');
    g.addColorStop(1, tint + '00');
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

/** a picture with the shorter side's mirror flipped (Mercury's wing for the other side) */
function mirrored(i: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = i.naturalWidth;
  c.height = i.naturalHeight;
  const x = c.getContext('2d')!;
  x.translate(c.width, 0);
  x.scale(-1, 1);
  x.drawImage(i, 0, 0);
  return c;
}

/** a picture drawn once at most `max` px on its longer side (the islands: small on screen, big files) */
function shrunk(i: HTMLImageElement | null, max: number): HTMLCanvasElement | null {
  if (!i) return null;
  const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(i.naturalWidth * k));
  c.height = Math.max(1, Math.round(i.naturalHeight * k));
  c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
  return c;
}

interface Prepared {
  places: SkyPlace[];
  pics: Map<string, HTMLCanvasElement | null>;
  ride: HTMLImageElement | null;
  me: HTMLImageElement | null;
  sea: HTMLImageElement | null;
  circle: HTMLImageElement | null;
  wing: HTMLImageElement | null;
  whale: HTMLImageElement | null;
  ramp: HTMLImageElement | null;
}
const prepCache = new WeakMap<SkySource, Map<string, Promise<Prepared>>>();

/**
 * everything the jump draws, fetched and decoded while the ride is still running (the button showing), so the lift-off
 * does not stutter on its first frames; kept per sky source and planet
 */
export function prepareSkyJump(planet: HomePlanet, source: SkySource, me: string | null): Promise<Prepared> {
  let m = prepCache.get(source);
  if (!m) prepCache.set(source, (m = new Map()));
  const key = `${planet}|${me ?? ''}`;
  let p = m.get(key);
  if (!p) {
    const spec = LIFT[planet];
    p = (async () => {
      const places = await Promise.race([
        source.sky().then((v) => layoutPlaces(v.continents)),
        new Promise<SkyPlace[]>((_, no) => window.setTimeout(() => no(new Error('slow')), 10000)),
      ]).catch(() => [] as SkyPlace[]);
      // none found (offline, the API down): not kept, so the next jump asks again
      if (!places.length) window.setTimeout(() => m!.delete(key), 0);
      const [ride, mePic, sea, circle, wing, whale, ramp, ...pics] = await Promise.all([
        img(spec.ride),
        img(me),
        img(`/planets/continents/${planet}/sea.webp`),
        spec.kind === 'wings' ? img(SKY_JUMP_ART.circle) : null,
        spec.kind === 'wings' ? img(SKY_JUMP_ART.wing) : null,
        spec.kind === 'spout' ? img(SKY_JUMP_ART.whale) : null,
        // the painted piece the vehicle leaves from: Saturn's ramp, Pluto's ski-jump, Venus's big wave
        spec.kind === 'ramp' ? img(SKY_JUMP_ART.ramp) : spec.kind === 'skijump' ? img(SKY_JUMP_ART.skijump) : spec.kind === 'wave' ? img(SKY_JUMP_ART.wave) : null,
        ...places.map((pl) => img(pl.picture)),
      ]);
      return { places, pics: new Map(places.map((pl, i) => [pl.key, shrunk(pics[i] ?? null, 460)])), ride, me: mePic, sea, circle, wing, whale, ramp };
    })();
    m.set(key, p);
  }
  return p;
}

type Art = {
  ride: HTMLImageElement | null;
  me: HTMLImageElement | null;
  sea: HTMLImageElement | null;
  circle: HTMLImageElement | null;
  wingL: HTMLImageElement | null;
  wingR: HTMLCanvasElement | null;
  whale: HTMLImageElement | null;
  ramp: HTMLImageElement | null;
  glow: HTMLCanvasElement | null;
  puff: HTMLCanvasElement | null;
  places: Map<string, HTMLCanvasElement | null>;
  land: HTMLImageElement | null;
};

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };

// --- the jump layer ---------------------------------------------------------------------------------------------

function SkyJumpLayer({
  planet,
  source,
  me,
  phase,
  setPhase,
  onLand,
  tilt: tiltIn,
}: {
  planet: HomePlanet;
  source: SkySource;
  me: string | null;
  phase: SkyJumpPhase;
  setPhase: (p: SkyJumpPhase) => void;
  onLand: (p: SkyPlace, works: HomeWork[]) => void;
  tilt: boolean;
}) {
  // tilt steering in the sky (client 2026-12-08): on if the ride had it on; its own toggle either way (phones only)
  const [tilt, setTilt] = useState(tiltIn);
  const tiltable = useMemo(() => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && !!window.matchMedia?.('(pointer: coarse)').matches, []);
  const tiltPush = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const pitch = new TiltSteer('pitch');
    const on = (e: DeviceOrientationEvent) => {
      const t = performance.now() / 1000;
      const a = screenAngleNow();
      // tipping the top away flies "up" the map (forward)
      tiltPush.current = { x: roll.feed(t, e.beta, e.gamma, a), y: -pitch.feed(t, e.beta, e.gamma, a) };
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      tiltPush.current = { x: 0, y: 0 };
    };
  }, [tilt]);
  const toggleTilt = async () => {
    if (tilt) return setTilt(false);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    try {
      if (DOE?.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
      setTilt(true);
    } catch {
      /* no tilt here */
    }
  };
  const spec: LiftSpec = LIFT[planet];
  const noun = SKY_PLACE[planet];
  const calm = useMemo(calmQuery, []);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [places, setPlaces] = useState<SkyPlace[]>([]);
  const [placesIn, setPlacesIn] = useState(false);
  const [under, setUnder] = useState<SkyPlace | null>(null);
  const [hint, setHint] = useState(true);
  const [line, setLine] = useState<string | null>(spec.line);
  const [found, setFound] = useState<string[]>([]);
  const [fade, setFade] = useState(1);
  const art = useRef<Art>({ ride: null, me: null, sea: null, circle: null, wingL: null, wingR: null, whale: null, ramp: null, glow: null, puff: null, places: new Map(), land: null });
  const st = useRef({
    phase: phase as SkyJumpPhase,
    t0: performance.now(),
    f: newFlight() as Flight,
    to: null as null | { x: number; y: number },
    chosen: null as SkyPlace | null,
    works: null as Promise<HomeWork[]> | null,
    sparks: [] as Spark[],
    under: null as SkyPlace | null,
    landSent: false,
    moved: false,
    camZoom: 1,
  });
  const input = useRef({ down: null as null | { id: number; x: number; y: number; at: number; moved: boolean }, push: { x: 0, y: 0 }, keys: { l: false, r: false, u: false, d: false } });
  const wind = useRef<ReturnType<typeof windLoop>>(null);
  const placesRef = useRef<SkyPlace[]>([]);
  placesRef.current = places;

  // phase changes from outside (lift starts here)
  useEffect(() => {
    st.current.phase = phase;
    st.current.t0 = performance.now();
  }, [phase]);

  // the pictures and the places (got ready while the ride was running: prepareSkyJump)
  useEffect(() => {
    let live = true;
    const A = art.current;
    A.glow = glowDot(spec.glow);
    A.puff = cloudPuff(256);
    void prepareSkyJump(planet, source, me).then((p) => {
      if (!live) return;
      A.ride = p.ride;
      A.me = p.me;
      A.sea = p.sea;
      A.circle = p.circle;
      A.wingL = p.wing;
      A.wingR = p.wing ? mirrored(p.wing) : null;
      A.whale = p.whale;
      A.ramp = p.ramp;
      for (const [k, v] of p.pics) A.places.set(k, v);
      setPlaces(p.places);
      setPlacesIn(true);
    });
    return () => {
      live = false;
    };
  }, [planet, source, spec, me]);

  // the sounds of the lift-off and the wind while flying
  useEffect(() => {
    if (phase === 'lift') {
      whoosh(calm ? 0.6 : 1.6, 220, 2600, 0.55);
      setTimeout(() => chime([784, 988, 1175, 1568], 0.16, 0.09), calm ? 100 : 700);
    }
    if (phase === 'sky') wind.current = windLoop();
    if (phase === 'land' || phase === 'back' || phase === 'idle') {
      wind.current?.stop();
      wind.current = null;
    }
    if (phase === 'land') {
      whoosh(1.1, 2200, 260, 0.4);
      setTimeout(() => (thump(0.55), chime([1046, 1318, 1568, 2093], 0.18, 0.06)), calm ? 200 : 1000);
    }
    if (phase === 'sky') setLine(null);
  }, [phase, calm]);
  useEffect(() => () => wind.current?.stop(), []);

  const choose = useCallback(
    (p: SkyPlace) => {
      const s = st.current;
      if (s.phase !== 'sky') return;
      s.chosen = p;
      s.to = { x: p.x, y: p.y };
      s.works = source
        .land(p.key)
        .then((v) => (v.young ? [] : (v.works as HomeWork[])))
        .catch(() => []);
      void source.visit(p.key);
      setFade(1);
      setLine(null);
      setPhase('land');
    },
    [source, setPhase],
  );
  const back = useCallback(() => {
    if (st.current.phase !== 'sky') return;
    setPhase('back');
  }, [setPhase]);
  const surprise = useCallback(() => {
    const ps = placesRef.current;
    if (!ps.length) return;
    const p = ps[Math.floor(Math.random() * ps.length)];
    st.current.to = { x: p.x, y: p.y };
    setFound([p.key]);
  }, []);

  // Bati in the sky: 「ほかに行ってみたい〇〇ある？」 — a word finds places (they light up and you glide to the best one)
  useShowBati(
    phase === 'sky'
      ? {
          group: 'sky-jump',
          planet,
          mode: 'sky-jump',
          label: '上空',
          kind: 'sky',
          place: noun,
          suggest: placeWords(places, 3),
          find: (q: string) => {
            const hit = findPlaces(placesRef.current, q);
            setFound(hit.map((p) => p.key));
            if (hit[0]) st.current.to = { x: hit[0].x, y: hit[0].y };
            else setLine(`「${q}」の${noun}は、まだ見つからないみたい`);
          },
          travel: surprise,
          close: back,
          batiLift: 96,
        }
      : null,
  );

  // input: drag (a joystick from where you touch), a tap on an island glides there, the arrows
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const short = () => Math.min(window.innerWidth, window.innerHeight);
    const down = (e: PointerEvent) => {
      if (st.current.phase !== 'sky') return;
      input.current.down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
      cv.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const d = input.current.down;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 10) d.moved = true;
      const k = short() * 0.22;
      input.current.push = { x: clamp(dx / k, -1, 1), y: clamp(dy / k, -1, 1) };
      if (d.moved) {
        st.current.to = null;
        st.current.moved = true;
        setHint(false);
      }
    };
    const up = (e: PointerEvent) => {
      const d = input.current.down;
      if (!d || d.id !== e.pointerId) return;
      input.current.down = null;
      input.current.push = { x: 0, y: 0 };
      if (!d.moved && performance.now() - d.at < 450) {
        // a tap: the island under the finger (screen → world)
        const p = screenPick(e.clientX, e.clientY);
        if (p) {
          st.current.to = { x: p.x, y: p.y };
          setHint(false);
        }
      }
    };
    const key = (on: boolean) => (e: KeyboardEvent) => {
      const k = input.current.keys;
      if (e.key === 'ArrowLeft') k.l = on;
      else if (e.key === 'ArrowRight') k.r = on;
      else if (e.key === 'ArrowUp') k.u = on;
      else if (e.key === 'ArrowDown') k.d = on;
      else if (on && e.key === 'Enter' && st.current.under) choose(st.current.under);
      else if (on && e.key === 'Escape') back();
      else return;
      if (on) {
        st.current.to = null;
        setHint(false);
      }
      e.preventDefault();
    };
    const kd = key(true);
    const ku = key(false);
    cv.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      cv.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choose, back]);

  const view = useRef({ W: 390, H: 844, dpr: 1, U: 844 });
  /** where the world's (fx, fy) is on screen now */
  const camOf = () => {
    const { W, H, U } = view.current;
    const f = st.current.f;
    const Ww = WORLD.w * U;
    const Wh = WORLD.h * U;
    return { Ww, Wh, cx: f.x * Ww - W / 2, cy: f.y * Wh - H * RING_Y };
  };
  const screenPick = (sx: number, sy: number): SkyPlace | null => {
    const { Ww, Wh, cx, cy } = camOf();
    const { U } = view.current;
    let best: SkyPlace | null = null;
    let bd = Infinity;
    for (const p of placesRef.current) {
      const px = p.x * Ww - cx;
      const py = p.y * Wh - cy;
      const d = Math.hypot(px - sx, py - sy);
      const r = islandW(p, U) * 0.55;
      if (d < r && d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  };

  // the frame loop
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    // the pixel budget: lower on a slow phone — a few-core device starts lower, and the first check comes early (the
    // lift-off is the heaviest part and only lasts 2.6 s), then every 1.2 s
    // (client 2026-12-08: now the shared adaptive quality, starting at the tier the ride under it had settled on)
    const q = adaptiveQuality('sky-jump', { maxPx: 2.2e6, startTier: Math.max(0, ...activeQualities().map((a) => a.tier)) });
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      view.current = { W, H, dpr, U: Math.max(W, H) * 0.62 + Math.min(W, H) * 0.38 };
    };
    fit();
    window.addEventListener('resize', fit);
    const s = st.current;
    const A = art.current;
    const seaPre = { key: '', c: null as HTMLCanvasElement | null, q: 0.5 };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const held = isShowHeld();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (held) {
        s.t0 += dt * 1000;
        return;
      }
      if (q.tick(now)) fit();
      const { W, H, dpr } = view.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const t = (now - s.t0) / 1000;
      const len = phaseLength(s.phase, calm);
      const u = clamp(t / len, 0, 1);

      if (s.phase === 'lift') {
        drawLift(ctx, W, H, u, t, dt);
        if (t >= len) setPhase('sky');
      } else if (s.phase === 'sky') {
        // steering
        const k = input.current.keys;
        const tp = tiltPush.current;
        const push = { x: input.current.push.x + (k.r ? 1 : 0) - (k.l ? 1 : 0) + tp.x, y: input.current.push.y + (k.d ? 1 : 0) - (k.u ? 1 : 0) + tp.y };
        if (s.to && Math.hypot(tp.x, tp.y) > 0.35) s.to = null;
        s.f = stepFlight(s.f, { x: clamp(push.x, -1, 1), y: clamp(push.y, -1, 1) }, dt, s.to);
        if (s.to && Math.hypot(s.to.x - s.f.x, s.to.y - s.f.y) < 0.004) s.to = null;
        const U = view.current.U;
        const p = placeUnder(placesRef.current, s.f.x, s.f.y, U);
        if (p?.key !== s.under?.key) {
          s.under = p;
          setUnder(p);
          if (p) {
            chime([1318, 1760], 0.12, 0.06);
            // its landed scene, early (it is likely the one you will land on)
            A.land = null;
            void img(p.land).then((i) => s.under?.key === p.key && (A.land = i));
          }
        }
        drawSky(ctx, W, H, t, dt, 1);
      } else if (s.phase === 'land') {
        drawLand(ctx, W, H, u, t, dt);
        if (u > 0.28 && !s.landSent && s.chosen && s.works) {
          s.landSent = true;
          const chosen = s.chosen;
          void s.works.then((ws) => onLand(chosen, ws));
        }
        if (u >= 0.78) setFade(clamp(1 - (u - 0.78) / 0.22, 0, 1));
        if (t >= len) setPhase('idle');
      } else if (s.phase === 'back') {
        drawSky(ctx, W, H, t, dt, 1);
        const a = clamp(u * 1.2, 0, 1);
        ctx.fillStyle = `rgba(255,255,255,${Math.sin(a * Math.PI) * 0.5})`;
        ctx.fillRect(0, 0, W, H);
        setFade(clamp(1 - (u - 0.45) / 0.55, 0, 1));
        if (t >= len) setPhase('idle');
      }
    };

    // --- the lift-off: the planet's own scene over the paused ride, then the sky washes in -------------------------
    function drawLift(c: CanvasRenderingContext2D, W: number, H: number, u: number, t: number, dt: number) {
      const short = Math.min(W, H);
      const coverU = calm ? 0.5 : 0.73;
      // once the sky map has fully come in, nothing under it needs drawing (the heaviest frames are cut short)
      if (u >= 1 || (u - coverU) / (1 - coverU) >= 1) {
        drawSky(c, W, H, t, dt, 1);
        return;
      }
      // the ride dims a little while its vehicle gets ready
      c.fillStyle = `rgba(4,6,20,${0.55 * clamp(u / 0.2, 0, 1)})`;
      c.fillRect(0, 0, W, H);
      const bx = spec.at[0] * W;
      const by = spec.at[1] * H;
      const vw = short * spec.size * (W > H * 1.2 ? 0.8 : 1);
      const ride = A.ride;
      const vh = ride ? (vw * ride.naturalHeight) / ride.naturalWidth : vw * 0.7;
      // the vehicle's path: ready (0–.32), launch (.32–.66, up and out of the top), then it comes back up into the sky
      let vx = bx;
      let vy = by;
      let rot = 0;
      let sc = 1;
      const ready = clamp(u / 0.32, 0, 1);
      const go = clamp((u - 0.32) / 0.34, 0, 1);
      const kind = spec.kind;
      // the scene under / around it
      if (kind === 'ramp') {
        const rw = vw * 1.5;
        const rh = rw * (A.ramp ? A.ramp.naturalHeight / A.ramp.naturalWidth : 0.8);
        const rise = easeOut(clamp(u / 0.22, 0, 1));
        c.save();
        c.globalAlpha = 1 - clamp((u - 0.6) / 0.15, 0, 1);
        if (A.ramp) c.drawImage(A.ramp, bx - rw / 2, by + vh * 0.5 - rh * rise, rw, rh * rise);
        else drawRampCode(c, bx, by + vh * 0.5, rw, rh * 0.7 * rise);
        c.restore();
        vy = by - vh * 0.35 * easeIn(ready) - easeIn(go) * (by + vh * 1.6);
        rot = -0.32 * ready + go * -0.2;
        sc = 1 + go * 0.25;
      } else if (kind === 'wings') {
        const cr = vw * 1.5 * easeOut(clamp(u / 0.3, 0, 1));
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 1 - clamp((u - 0.62) / 0.12, 0, 1);
        c.translate(bx, by + vh * 0.32);
        if (A.circle) {
          // the painted circle is already seen at a slant: it breathes and glows (two copies, one a little bigger)
          const ch = (cr * 2 * A.circle.naturalHeight) / A.circle.naturalWidth;
          const br = 1 + Math.sin(t * 5) * 0.03;
          c.drawImage(A.circle, -cr * br, (-ch / 2) * br, cr * 2 * br, ch * br);
          c.globalAlpha *= 0.35 + Math.sin(t * 3) * 0.15;
          c.drawImage(A.circle, -cr * 1.12, -ch * 0.56, cr * 2.24, ch * 1.12);
        } else drawCircleCode(c, cr, t, spec.glow);
        c.restore();
        vy = by - vh * 0.08 * Math.sin(ready * Math.PI) - easeIn(go) * (by + vh * 1.8);
        sc = 1 + go * 0.15;
      } else if (kind === 'climb') {
        rot = -0.36 * easeOut(ready);
        vx = bx + easeIn(go) * W * 0.15;
        vy = by - vh * 0.2 * ready - easeIn(go) * (by + vh * 1.8);
        sc = 1 + go * 0.3;
        // clouds rush down past it
        streaks(c, W, H, t, clamp((u - 0.15) / 0.3, 0, 1), '#ffffff');
      } else if (kind === 'pillar') {
        const pw = vw * (0.2 + 1.1 * easeOut(clamp(u / 0.3, 0, 1)));
        c.save();
        c.globalCompositeOperation = 'lighter';
        const g = c.createLinearGradient(bx - pw / 2, 0, bx + pw / 2, 0);
        g.addColorStop(0, spec.glow + '00');
        g.addColorStop(0.35, spec.glow + '66');
        g.addColorStop(0.5, '#ffffffcc');
        g.addColorStop(0.65, spec.glow + '66');
        g.addColorStop(1, spec.glow + '00');
        c.globalAlpha = 0.9 * (1 - clamp((u - 0.62) / 0.12, 0, 1));
        c.fillStyle = g;
        c.fillRect(bx - pw / 2, 0, pw, by + vh * 0.6);
        c.restore();
        vy = by + vh * 0.06 * Math.sin(ready * Math.PI * 3) * (1 - ready) - easeIn(go) * (by + vh * 1.8);
        sc = 1 + 0.1 * Math.sin(ready * Math.PI);
      } else if (kind === 'wave') {
        const rise = easeOut(clamp(u / 0.4, 0, 1));
        const fade = 1 - clamp((u - 0.62) / 0.12, 0, 1);
        if (A.ramp) {
          // the painted cloud wave swells up under the board (its crest just behind it) and throws it skyward
          const ww = Math.max(W * 1.25, vw * 2.6);
          const wh = (ww * A.ramp.naturalHeight) / A.ramp.naturalWidth;
          const top = by + vh * 0.5 - rise * wh * 0.95;
          c.save();
          c.globalAlpha = fade;
          c.drawImage(A.ramp, bx - ww * 0.62, top + Math.sin(t * 2.2) * vh * 0.04, ww, wh);
          if (top + wh < H) {
            c.fillStyle = '#ffd9c4';
            c.fillRect(0, top + wh - 2, W, H - top - wh + 2);
          }
          c.restore();
        } else drawWaveCode(c, W, H, by + vh * 0.4 - rise * H * 0.22, t, spec.glow, fade);
        vy = by - rise * H * 0.22 - easeIn(go) * (by + vh * 1.6);
        rot = -0.18 * ready;
        sc = 1 + go * 0.2;
      } else if (kind === 'spout') {
        const sea = by + vh * 0.55;
        c.save();
        c.globalAlpha = 1 - clamp((u - 0.62) / 0.12, 0, 1);
        const g = c.createLinearGradient(0, sea - 20, 0, H);
        g.addColorStop(0, '#5ee7ffcc');
        g.addColorStop(1, '#0a3c7aee');
        c.fillStyle = g;
        c.fillRect(0, sea, W, H - sea);
        const wh = easeOut(clamp((u - 0.08) / 0.3, 0, 1));
        const ww = vw * 1.7;
        const whH = A.whale ? (ww * A.whale.naturalHeight) / A.whale.naturalWidth : ww * 0.9;
        if (A.whale) c.drawImage(A.whale, bx - ww / 2 + vw * 0.15, sea + whH * 0.55 - whH * wh * 0.8, ww, whH);
        // the spout: a column of water and spray under the vehicle
        const col = clamp((u - 0.25) / 0.2, 0, 1);
        if (col > 0) {
          const top = by - easeIn(go) * (by + vh * 1.8) + vh * 0.3;
          const sg = c.createLinearGradient(bx - vw * 0.25, 0, bx + vw * 0.25, 0);
          sg.addColorStop(0, '#bff8ff00');
          sg.addColorStop(0.5, '#e8fdffee');
          sg.addColorStop(1, '#bff8ff00');
          c.fillStyle = sg;
          c.fillRect(bx - vw * 0.25, top, vw * 0.5, sea - top);
          spray(c, bx, top, vw * 0.4, t, col);
        }
        c.restore();
        vy = by - easeIn(go) * (by + vh * 1.8);
        rot = Math.sin(t * 9) * 0.05 * col;
      } else if (kind === 'skijump') {
        const rise = easeOut(clamp(u / 0.25, 0, 1));
        c.save();
        c.globalAlpha = 1 - clamp((u - 0.6) / 0.15, 0, 1);
        aurora(c, W, H, t, rise);
        if (A.ramp) {
          // the painted lantern-lit ski-jump rises from below and runs away into the aurora; the sled climbs it
          const rw = Math.max(vw * 1.9, W * 0.8);
          const rh = (rw * A.ramp.naturalHeight) / A.ramp.naturalWidth;
          c.drawImage(A.ramp, bx - rw / 2, H - rh * rise, rw, rh);
          c.restore();
        } else {
        const sg = c.createLinearGradient(bx - vw, by - vh, bx + vw * 0.6, H);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.45, '#dfe6ff');
        sg.addColorStop(1, '#9aa6e6');
        c.fillStyle = sg;
        c.shadowColor = '#c9f7ff';
        c.shadowBlur = 0;
        c.beginPath();
        c.moveTo(0, H);
        c.lineTo(0, by + vh * 0.9);
        c.quadraticCurveTo(bx - vw * 0.2, by + vh * 0.9, bx + vw * 0.35, by + vh * 0.5 - rise * vh * 0.6);
        c.lineTo(bx + vw * 0.45, by + vh * 0.62 - rise * vh * 0.6);
        c.lineTo(W, H);
        c.closePath();
        c.fill();
        c.restore();
        }
        vx = bx - vw * 0.3 * (1 - ready) + easeIn(go) * vw * 0.4;
        vy = by - vh * 0.5 * rise * ready - easeIn(go) * (by + vh * 1.8);
        rot = -0.3 * ready;
        sc = 1 + go * 0.2;
      } else if (kind === 'balloons') {
        sc = 1 + 0.55 * easeOut(ready) + Math.sin(t * 11) * 0.03 * ready;
        vy = by - vh * 0.1 * ready - easeIn(go) * (by + vh * 2.2);
        rot = Math.sin(t * 3) * 0.05;
      }
      // sparkles round the vehicle while it gets ready and goes
      if (u < 0.7 && Math.random() < dt * 60 * 0.35) puffSpark(vx + (Math.random() - 0.5) * vw, vy + vh * (0.2 + Math.random() * 0.4), short);
      drawSparks(c, dt);
      // the vehicle (Mercury: its wings flap either side)
      drawVehicle(c, vx, vy, vw * sc, vh * sc, rot, t, kind === 'wings' ? easeOut(clamp((u - 0.1) / 0.25, 0, 1)) : 0, kind === 'balloons');
      // the sky washes in from the top as it leaves, clouds rushing down
      const wash = clamp((u - (coverU - 0.22)) / 0.22, 0, 1);
      const inSoon = clamp((u - coverU) / (1 - coverU), 0, 1);
      // the wash only matters until the map is mostly in (it is drawn over by it after that)
      if (wash > 0 && inSoon < 0.85) {
        c.save();
        c.globalAlpha = wash;
        skyGradient(c, W, H);
        c.restore();
        if (kind !== 'climb') streaks(c, W, H, t, wash, '#ffffff');
      }
      // and then the sky map comes in under you
      const inU = clamp((u - coverU) / (1 - coverU), 0, 1);
      if (inU > 0) {
        c.save();
        c.globalAlpha = inU >= 0.85 ? 1 : inU;
        drawSky(c, W, H, t, dt, inU);
        c.restore();
      }
    }

    function drawVehicle(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number, t: number, wings: number, hang: boolean) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      if (wings > 0 && A.wingL && A.wingR) {
        const ww = w * 1.15 * wings;
        const flap = Math.sin(t * 7.5) * 0.35;
        c.save();
        c.translate(-w * 0.12, -h * 0.05);
        c.rotate(-flap);
        c.drawImage(A.wingL, -ww, -ww * 0.85, ww, ww);
        c.restore();
        c.save();
        c.translate(w * 0.12, -h * 0.05);
        c.rotate(flap);
        c.drawImage(A.wingR, 0, -ww * 0.85, ww, ww);
        c.restore();
      } else if (wings > 0) {
        const flap = Math.sin(t * 7.5) * 0.35;
        drawWingCode(c, -w * 0.12, -h * 0.05, -1, w * 0.9 * wings, flap, spec.glow);
        drawWingCode(c, w * 0.12, -h * 0.05, 1, w * 0.9 * wings, flap, spec.glow);
      }
      if (A.glow) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.5;
        c.drawImage(A.glow, -w * 0.75, -h * 0.75, w * 1.5, h * 1.5);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      }
      if (A.ride) c.drawImage(A.ride, -w / 2, -h / 2, w, h);
      else {
        c.fillStyle = spec.glow;
        c.beginPath();
        c.ellipse(0, 0, w * 0.4, h * 0.3, 0, 0, Math.PI * 2);
        c.fill();
      }
      // Uranus: you hang under the balloons
      if (hang && A.me) {
        const mh = h * 0.55;
        const mw = (mh * A.me.naturalWidth) / A.me.naturalHeight;
        c.drawImage(A.me, -mw / 2, h * 0.38, mw, mh);
      }
      c.restore();
    }

    function skyGradient(c: CanvasRenderingContext2D, W: number, H: number) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, spec.sky[0]);
      g.addColorStop(1, spec.sky[1]);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }

    // --- the sky map: the planet's sea from above, its places, your shadow ring, you flying above --------------------
    function drawSky(c: CanvasRenderingContext2D, W: number, H: number, t: number, dt: number, inU: number) {
      const { U } = view.current;
      const z = s.camZoom;
      const { Ww, Wh, cx, cy } = camOf();
      c.save();
      // zoom about the ring (landing)
      const rx = W / 2;
      const ry = H * RING_Y;
      c.translate(rx, ry);
      c.scale(z, z);
      c.translate(-rx, -ry);
      skyGradient(c, W, H);
      if (A.sea) {
        // the sea picture covers the world, scrolled with you
        // it covers the world and a screen more round it (you can fly to the very edge); drawn once at half size,
        // then only the part on screen is copied each frame
        const mw = Ww + W * 1.2;
        const mh = Wh + H * 1.2;
        const key = `${Math.round(mw)}x${Math.round(mh)}`;
        if (seaPre.key !== key) {
          const q = 0.5;
          const o = document.createElement('canvas');
          o.width = Math.round(mw * q);
          o.height = Math.round(mh * q);
          const k = Math.max(o.width / A.sea.naturalWidth, o.height / A.sea.naturalHeight);
          o.getContext('2d')!.drawImage(A.sea, 0, 0, A.sea.naturalWidth * k, A.sea.naturalHeight * k);
          Object.assign(seaPre, { key, c: o, q });
        }
        if (seaPre.c) {
          const q = seaPre.q;
          c.globalAlpha = 0.92;
          c.drawImage(seaPre.c, (cx + W * 0.6) * q, (cy + H * 0.6) * q, W * q, H * q, 0, 0, W, H);
        }
        c.globalAlpha = 1;
      }
      // the places
      const ps = placesRef.current;
      const sel = s.under?.key ?? null;
      for (const p of ps) {
        const px = p.x * Ww - cx;
        const py = p.y * Wh - cy;
        const iw = islandW(p, U);
        if (px < -iw || px > W + iw || py < -iw || py > H + iw) continue;
        const on = p.key === sel;
        const lit = found.includes(p.key);
        const bob = Math.sin(t * 1.3 + p.x * 9) * iw * 0.015;
        if ((on || lit) && A.glow) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = on ? 0.75 + Math.sin(t * 5) * 0.15 : 0.45 + Math.sin(t * 3) * 0.2;
          c.drawImage(A.glow, px - iw * 0.8, py - iw * 0.8 + bob, iw * 1.6, iw * 1.6);
          c.restore();
        }
        const pic = A.places.get(p.key);
        const sc = on ? 1.08 : 1;
        if (pic) {
          const ih = (iw * pic.height) / pic.width;
          c.drawImage(pic, px - (iw * sc) / 2, py - (ih * sc) / 2 + bob, iw * sc, ih * sc);
        } else {
          c.fillStyle = 'rgba(255,255,255,.25)';
          c.beginPath();
          c.ellipse(px, py + bob, iw * 0.42 * sc, iw * 0.26 * sc, 0, 0, Math.PI * 2);
          c.fill();
        }
        // its name
        const fs = Math.round(clamp(U * 0.022, 12, 19) * (on ? 1.15 : 1));
        c.font = `800 ${fs}px ${FONT}`;
        const tw = c.measureText(p.name).width;
        const ly = py + iw * 0.36 + bob;
        c.fillStyle = on ? 'rgba(255,255,255,.96)' : 'rgba(10,14,40,.62)';
        roundRect(c, px - tw / 2 - 10, ly - fs * 0.8, tw + 20, fs * 1.6, fs * 0.8);
        c.fill();
        c.fillStyle = on ? '#1b2050' : '#fff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(p.name, px, ly);
      }
      // clouds drifting under you (parallax)
      if (A.puff) {
        c.globalAlpha = 0.38;
        for (let i = 0; i < 4; i++) {
          const pw = U * (0.42 + hash01(i * 3) * 0.3);
          const ph = pw * 0.62;
          const wx = (hash01(i * 7 + 1) * (Ww + pw) - cx * 1.25 + t * U * 0.012 * (1 + i * 0.2)) % (Ww + pw);
          const wy = (hash01(i * 11 + 2) * (Wh + ph) - cy * 1.25) % (Wh + ph);
          c.drawImage(A.puff, wx - pw / 2, wy - ph / 2, pw, ph);
        }
        c.globalAlpha = 1;
      }
      c.restore();
      // the places off screen: small arrows at the edge with their names (the nearest few), so you know where to fly
      if (s.phase === 'sky' && z === 1) {
        const off = ps
          .map((p) => ({ p, x: p.x * Ww - cx, y: p.y * Wh - cy }))
          .filter((o) => o.x < 0 || o.x > W || o.y < 0 || o.y > H)
          .map((o) => ({ ...o, d: Math.hypot(o.x - rx, o.y - ry) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 4);
        const fs = Math.round(clamp(U * 0.019, 11, 15));
        c.font = `800 ${fs}px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (const o of off) {
          const a = Math.atan2(o.y - ry, o.x - rx);
          const m = 34;
          // where the line from the ring to the place leaves the screen (inset)
          const kx = Math.cos(a) > 0 ? (W - m - rx) / Math.cos(a) : (m - rx) / Math.cos(a);
          const ky = Math.sin(a) > 0 ? (H - m - 96 - ry) / Math.sin(a) : (m + 110 - ry) / Math.sin(a);
          const k = Math.min(Math.abs(kx), Math.abs(ky));
          const ex = rx + Math.cos(a) * k;
          const ey = ry + Math.sin(a) * k;
          const bob = Math.sin(t * 4 + o.p.x * 7) * 3;
          c.save();
          c.translate(ex + Math.cos(a) * bob, ey + Math.sin(a) * bob);
          c.rotate(a);
          c.fillStyle = 'rgba(255,255,255,.92)';
          c.shadowColor = spec.glow;
          c.shadowBlur = 0;
          c.beginPath();
          c.moveTo(14, 0);
          c.lineTo(-6, -9);
          c.lineTo(-2, 0);
          c.lineTo(-6, 9);
          c.closePath();
          c.fill();
          c.restore();
          const tw = c.measureText(o.p.name).width;
          const lx = clamp(ex - Math.cos(a) * (tw / 2 + 22), tw / 2 + 8, W - tw / 2 - 8);
          const ly = clamp(ey - Math.sin(a) * 22, 20, H - 20);
          c.fillStyle = 'rgba(10,14,40,.6)';
          roundRect(c, lx - tw / 2 - 8, ly - fs * 0.75, tw + 16, fs * 1.5, fs * 0.75);
          c.fill();
          c.fillStyle = '#fff';
          c.fillText(o.p.name, lx, ly);
        }
      }
      // your shadow: the landing ring
      const rr = Math.min(W, H) * 0.12;
      const pulse = 1 + Math.sin(t * 4) * 0.06;
      c.save();
      c.strokeStyle = s.under ? '#ffffff' : 'rgba(255,255,255,.75)';
      c.lineWidth = s.under ? 4 : 3;
      c.setLineDash(s.under ? [] : [10, 8]);
      c.lineDashOffset = -t * 30;
      // a wide soft stroke under it for the glow (cheaper than a shadow blur)
      c.save();
      c.setLineDash([]);
      c.strokeStyle = spec.glow;
      c.globalAlpha = 0.35;
      c.lineWidth = 12;
      c.beginPath();
      c.ellipse(rx, ry, rr * pulse * z, rr * 0.42 * pulse * z, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      c.beginPath();
      c.ellipse(rx, ry, rr * pulse * z, rr * 0.42 * pulse * z, 0, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = 'rgba(10,10,40,.22)';
      c.beginPath();
      c.ellipse(rx, ry, rr * 0.55 * z, rr * 0.22 * z, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // you, flying above your shadow (banking as you turn); landing: you come down onto the ring
      if (s.phase !== 'land' && s.phase !== 'back') {
        const f = s.f;
        const short = Math.min(W, H);
        const vw = short * spec.size * 0.62 * (W > H * 1.2 ? 0.85 : 1);
        const vh = A.ride ? (vw * A.ride.naturalHeight) / A.ride.naturalWidth : vw * 0.7;
        const fy = H * FLY_Y + Math.sin(t * 2.2) * short * 0.012 + (1 - inU) * H * 0.35;
        drawVehicle(c, W / 2, fy, vw, vh, clamp(f.vx * 1.6, -0.35, 0.35), t, spec.kind === 'wings' ? 1 : 0, spec.kind === 'balloons');
        // a faint line of light from you to your shadow
        c.save();
        c.globalAlpha = 0.28;
        c.strokeStyle = spec.glow;
        c.setLineDash([3, 7]);
        c.beginPath();
        c.moveTo(W / 2, fy + vh * 0.45);
        c.lineTo(rx, ry);
        c.stroke();
        c.restore();
      }
      void dt;
    }

    // --- coming down: glide onto the place, zoom in, its landed scene flashes in, then the ride comes back ----------
    function drawLand(c: CanvasRenderingContext2D, W: number, H: number, u: number, t: number, dt: number) {
      const glide = easeInOut(clamp(u / 0.4, 0, 1));
      if (s.to) {
        s.f = { ...s.f, x: s.f.x + (s.to.x - s.f.x) * Math.min(1, dt * 6), y: s.f.y + (s.to.y - s.f.y) * Math.min(1, dt * 6), vx: 0, vy: 0 };
      }
      s.camZoom = 1 + glide * (calm ? 0.4 : 1.6);
      drawSky(c, W, H, t, dt, 1);
      // you come down onto the ring
      const short = Math.min(W, H);
      const vw = short * spec.size * 0.62 * (1 - glide * 0.35);
      const vh = A.ride ? (vw * A.ride.naturalHeight) / A.ride.naturalWidth : vw * 0.7;
      const fy = H * FLY_Y + (H * RING_Y - H * FLY_Y) * glide;
      c.globalAlpha = 1 - clamp((u - 0.42) / 0.1, 0, 1);
      drawVehicle(c, W / 2, fy, vw, vh, 0, t, spec.kind === 'wings' ? 1 - glide : 0, spec.kind === 'balloons');
      c.globalAlpha = 1;
      // the landed scene, then the flash
      const land = A.land;
      const sceneA = clamp((u - 0.38) / 0.16, 0, 1);
      if (sceneA > 0) {
        c.save();
        c.globalAlpha = sceneA;
        if (land) {
          const k = Math.max(W / land.naturalWidth, H / land.naturalHeight) * (1.15 - 0.1 * clamp((u - 0.38) / 0.6, 0, 1));
          c.drawImage(land, W / 2 - (land.naturalWidth * k) / 2, H / 2 - (land.naturalHeight * k) / 2, land.naturalWidth * k, land.naturalHeight * k);
        } else {
          // no landed scene (not painted, or still coming): the sky and the place's own island, big
          skyGradient(c, W, H);
          const isle = s.chosen ? A.places.get(s.chosen.key) : null;
          if (isle) {
            const iw = Math.min(W, H) * 0.8;
            const ih = (iw * isle.height) / isle.width;
            c.drawImage(isle, W / 2 - iw / 2, H * 0.55 - ih / 2, iw, ih);
          }
        }
        c.restore();
      }
      const flash = Math.max(0, 1 - Math.abs(u - 0.5) / 0.08);
      if (flash > 0) {
        c.fillStyle = `rgba(255,255,255,${flash * 0.9})`;
        c.fillRect(0, 0, W, H);
      }
      if (u > 0.5 && u < 0.55 && Math.random() < 0.8) for (let i = 0; i < 4; i++) puffSpark(W / 2 + (Math.random() - 0.5) * short * 0.5, H * 0.55 + (Math.random() - 0.5) * short * 0.2, short);
      drawSparks(c, dt);
    }

    function puffSpark(x: number, y: number, short: number) {
      s.sparks.push({ x, y, vx: (Math.random() - 0.5) * short * 0.25, vy: -short * (0.1 + Math.random() * 0.3), life: 0, max: 0.6 + Math.random() * 0.6, r: short * (0.01 + Math.random() * 0.018) });
      if (s.sparks.length > 80) s.sparks.splice(0, s.sparks.length - 80);
    }
    function drawSparks(c: CanvasRenderingContext2D, dt: number) {
      if (!A.glow) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      s.sparks = s.sparks.filter((p) => (p.life += dt) < p.max);
      for (const p of s.sparks) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 40 * dt;
        c.globalAlpha = 1 - p.life / p.max;
        c.drawImage(A.glow, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
      }
      c.restore();
    }
    function streaks(c: CanvasRenderingContext2D, W: number, H: number, t: number, a: number, col: string) {
      if (a <= 0) return;
      if (A.puff) {
        c.save();
        c.globalAlpha = a * 0.85;
        for (let i = 0; i < 6; i++) {
          const pw = Math.max(W, H) * (0.3 + hash01(i * 5) * 0.28);
          const ph = pw * 0.62;
          const x = hash01(i * 3 + 1) * W;
          const y = ((hash01(i * 7 + 2) * (H + ph) + t * H * (1.4 + hash01(i) * 1.2)) % (H + ph)) - ph / 2;
          c.drawImage(A.puff, x - pw / 2, y - ph / 2, pw, ph);
        }
        c.restore();
      }
      c.save();
      c.strokeStyle = col;
      c.globalAlpha = a * 0.5;
      c.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const x = hash01(i * 13 + 5) * W;
        const len = H * (0.08 + hash01(i * 17) * 0.14);
        const y = ((hash01(i * 19 + 1) * H + t * H * 2.6) % (H + len)) - len;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + len);
        c.stroke();
      }
      c.restore();
    }
    function spray(c: CanvasRenderingContext2D, x: number, y: number, w: number, t: number, a: number) {
      if (!A.glow) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) {
        const k = (t * 1.7 + hash01(i)) % 1;
        const dx = (hash01(i * 3 + 1) - 0.5) * w * (0.4 + k * 1.4);
        const dy = -k * w * 0.5 + k * k * w * 0.9;
        const r = w * (0.08 + hash01(i * 5) * 0.08) * (1 - k * 0.5);
        c.globalAlpha = a * (1 - k);
        c.drawImage(A.glow, x + dx - r, y + dy - r, r * 2, r * 2);
      }
      c.restore();
    }
    function aurora(c: CanvasRenderingContext2D, W: number, H: number, t: number, a: number) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 3; b++) {
        const g = c.createLinearGradient(0, 0, 0, H * 0.5);
        const col = ['#7dffc4', '#8fd4ff', '#d19cff'][b];
        g.addColorStop(0, col + '00');
        g.addColorStop(0.5, col + '55');
        g.addColorStop(1, col + '00');
        c.fillStyle = g;
        c.globalAlpha = a * 0.8;
        c.beginPath();
        c.moveTo(0, H * 0.1);
        for (let x = 0; x <= W; x += W / 16) c.lineTo(x, H * (0.12 + b * 0.07) + Math.sin(x / W * 6 + t * (0.8 + b * 0.3) + b) * H * 0.04);
        c.lineTo(W, H * (0.42 + b * 0.05));
        for (let x = W; x >= 0; x -= W / 16) c.lineTo(x, H * (0.38 + b * 0.06) + Math.sin(x / W * 5 + t * (0.6 + b * 0.2)) * H * 0.05);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm, spec, found]);

  // the chosen place's landed scene, early
  useEffect(() => {
    if (phase === 'land' && st.current.chosen) void img(st.current.chosen.land).then((i) => (art.current.land = i));
  }, [phase]);

  const showSky = phase === 'sky';
  const landed = phase === 'land' && st.current.chosen ? `${st.current.chosen.name}に着地！` : null;
  return (
    <div data-show-over="" data-testid="sky-jump" data-phase={phase} className="fixed inset-0 select-none" style={{ zIndex: 1006, opacity: fade, fontFamily: MAGIC_ROUND, touchAction: 'none' }}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" style={{ touchAction: 'none' }} />
      {line && phase === 'lift' && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: '16%', fontSize: 'clamp(20px, 5.4vw, 34px)', fontWeight: 900, color: '#fff', textShadow: `0 2px 0 rgba(0,0,0,.35), 0 0 18px ${spec.glow}`, animation: 'skyjump-pop .5s cubic-bezier(.2,1.6,.4,1) both' }}>
          {line}
        </div>
      )}
      {showSky && (
        <>
          <button
            type="button"
            onClick={back}
            className="absolute flex items-center gap-1 rounded-full"
            style={{ left: 'calc(env(safe-area-inset-left) + 12px)', top: 'calc(env(safe-area-inset-top) + 12px)', minHeight: 44, padding: '0 16px', background: 'rgba(10,14,40,.55)', color: '#fff', fontWeight: 800, fontSize: 15, border: '1.5px solid rgba(255,255,255,.5)', backdropFilter: 'blur(4px)' }}
            data-testid="sky-jump-back"
          >
            ← もどる
          </button>
          {tiltable && (
            <button
              type="button"
              onClick={() => void toggleTilt()}
              className="absolute rounded-full"
              aria-pressed={tilt}
              style={{ right: 'calc(env(safe-area-inset-right) + 12px)', top: 'calc(env(safe-area-inset-top) + 12px)', minHeight: 44, padding: '0 14px', background: tilt ? 'rgba(255,255,255,.88)' : 'rgba(10,14,40,.55)', color: tilt ? '#1b2050' : '#fff', fontWeight: 800, fontSize: 14, border: '1.5px solid rgba(255,255,255,.5)', backdropFilter: 'blur(4px)' }}
              data-testid="sky-jump-tilt"
            >
              {tilt ? 'かたむけ：オン' : 'かたむけ'}
            </button>
          )}
          {(hint || line) && (
            <div className="pointer-events-none absolute left-0 right-0 flex justify-center px-4" style={{ top: 'calc(env(safe-area-inset-top) + 66px)' }}>
              <div className="rounded-full px-4 py-2 text-center" style={{ background: 'rgba(10,14,40,.55)', color: '#fff', fontWeight: 800, fontSize: 'clamp(13px, 3.6vw, 17px)', border: '1px solid rgba(255,255,255,.35)' }}>
                {line ?? `ゆびで動かして、おりたい${noun}をえらんでね`}
              </div>
            </div>
          )}
          <div className="absolute left-0 right-0 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 28px)', paddingRight: 84, paddingLeft: 16 }}>
            {under ? (
              <button
                type="button"
                onClick={() => choose(under)}
                className="rounded-full"
                data-testid="sky-jump-land"
                style={{ minHeight: 56, padding: '0 26px', background: `linear-gradient(180deg,#fff,${spec.glow})`, color: '#1b2050', fontWeight: 900, fontSize: 'clamp(16px, 4.4vw, 21px)', border: 0, boxShadow: `0 0 0 3px rgba(255,255,255,.7), 0 0 22px ${spec.glow}, 0 8px 18px rgba(0,0,0,.35)`, animation: 'skyjump-pop .35s cubic-bezier(.2,1.6,.4,1) both', whiteSpace: 'nowrap' }}
              >
                {under.name}に おりる
              </button>
            ) : (
              places.length > 0 && (
                <button type="button" onClick={surprise} className="rounded-full" data-testid="sky-jump-random" style={{ minHeight: 48, padding: '0 22px', background: 'rgba(10,14,40,.55)', color: '#fff', fontWeight: 800, fontSize: 16, border: '1.5px solid rgba(255,255,255,.55)' }}>
                  おまかせ
                </button>
              )
            )}
          </div>
          {places.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 text-center" style={{ top: '46%', color: '#fff', fontWeight: 800, textShadow: '0 1px 4px rgba(0,0,0,.6)' }}>
              {placesIn ? `${noun}が見つからなかった… 〔← もどる〕で旅にもどろう` : `${noun}をさがしています…`}
            </div>
          )}
        </>
      )}
      {landed && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: '18%', fontSize: 'clamp(22px, 6vw, 38px)', fontWeight: 900, color: '#fff', textShadow: `0 2px 0 rgba(0,0,0,.4), 0 0 20px ${spec.glow}`, animation: 'skyjump-pop .5s 1s cubic-bezier(.2,1.6,.4,1) both' }}>
          {landed}
        </div>
      )}
      <style>{`@keyframes skyjump-pop{0%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
}

/** your shadow's place on screen (fraction of the height) and where you fly above it */
const RING_Y = 0.62;
const FLY_Y = 0.36;
const FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", system-ui, sans-serif';

/** an island's width on screen */
const islandW = (p: SkyPlace, U: number) => p.r * U * 1.45;

const easeIn = (x: number) => x * x * x;
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** the ramp, drawn when its picture is missing */
function drawRampCode(c: CanvasRenderingContext2D, x: number, base: number, w: number, h: number) {
  c.save();
  const g = c.createLinearGradient(0, base - h, 0, base);
  g.addColorStop(0, '#f4c6ff');
  g.addColorStop(1, '#a9e6ff');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - w / 2, base);
  c.lineTo(x - w * 0.3, base - h);
  c.lineTo(x + w * 0.3, base - h);
  c.lineTo(x + w / 2, base);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,.7)';
  c.lineWidth = 3;
  for (let i = 1; i < 6; i++) {
    const k = i / 6;
    c.beginPath();
    c.moveTo(x - w / 2 + w * 0.2 * k, base - h * k);
    c.lineTo(x + w / 2 - w * 0.2 * k, base - h * k);
    c.stroke();
  }
  c.restore();
}

/** the magic circle, drawn when its picture is missing */
function drawCircleCode(c: CanvasRenderingContext2D, r: number, t: number, col: string) {
  c.save();
  c.scale(1, 0.38);
  c.strokeStyle = col;
  c.shadowColor = col;
  c.shadowBlur = 16;
  c.lineWidth = 3;
  for (const k of [1, 0.8, 0.55]) {
    c.beginPath();
    c.arc(0, 0, r * k, 0, Math.PI * 2);
    c.stroke();
  }
  c.rotate(t * 0.7);
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = ((i + 2) / 6) * Math.PI * 2;
    c.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    c.lineTo(Math.cos(b) * r * 0.8, Math.sin(b) * r * 0.8);
  }
  c.stroke();
  c.restore();
}

/** a wing of light, drawn when its picture is missing */
function drawWingCode(c: CanvasRenderingContext2D, x: number, y: number, side: -1 | 1, len: number, flap: number, col: string) {
  c.save();
  c.translate(x, y);
  c.rotate(flap * side);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = -0.3 - i * 0.18;
    const l = len * (1 - i * 0.1);
    c.fillStyle = col + '66';
    c.beginPath();
    c.ellipse((Math.cos(a) * l * side) / 2, (Math.sin(a) * l) / 2, l / 2, l * 0.08, a * side, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** Venus's big wave, drawn */
function drawWaveCode(c: CanvasRenderingContext2D, W: number, H: number, top: number, t: number, col: string, a: number) {
  c.save();
  c.globalAlpha = a;
  const g = c.createLinearGradient(0, top, 0, H);
  g.addColorStop(0, '#ffe9f2');
  g.addColorStop(0.25, '#ffb7cf');
  g.addColorStop(1, '#c48bff');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += W / 24) c.lineTo(x, top + Math.sin(x / W * 7 + t * 4) * H * 0.012 + Math.abs(x - W / 2) / W * H * 0.12);
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  // the foam on its crest
  c.strokeStyle = '#ffffff';
  c.shadowColor = col;
  c.shadowBlur = 12;
  c.lineWidth = 5;
  c.beginPath();
  for (let x = 0; x <= W; x += W / 24) c.lineTo(x, top + Math.sin(x / W * 7 + t * 4) * H * 0.012 + Math.abs(x - W / 2) / W * H * 0.12);
  c.stroke();
  c.restore();
}
