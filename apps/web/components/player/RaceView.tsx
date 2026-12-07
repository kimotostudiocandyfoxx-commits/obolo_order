'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CypherEngine } from '@/lib/player/cypher/engine';
import type { CypherMode } from '@/lib/player/cypher/modes';
import { beatSeconds } from '@/lib/player/cypher/modes';
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import { buildCourse, curveAt, DRAW, hits, layPickups, nextAhead, passed, project, relay, SEG_LEN, steer, type Pickup, type Projected } from '@/lib/player/race/track';
import { holdMusic, loopSample, playSample } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { getApi } from '@/lib/api';
import { backFilter, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import type { CypherPerson } from './CypherView';

/**
 * Saturn レコードレース (client 2026-12-07, prototype: 「レコードのレースコースを走っていく…コロリンに当たったら
 * コロリンが流れる」). The member rides a kart (their own back view on it) down a course whose surface is a record's
 * grooves, under Saturn's sky; the kororins wait in the lanes, and driving into one hands it the mic: its voice comes
 * in on the next bar of the beat (the cypher engine in manual mode, the same rap voices). Missed ones come back
 * later; a lap ends when everyone was heard. Drawn in code (canvas, segment road — lib/player/race/track.ts); the sky
 * and the kart are paintings. Steering: drag / swipe left-right, or ← →; an assist pulls gently toward the next kororin
 * so it stays relaxed. An original look (a record course, ring gates, a tonearm kart) — not any existing kart game.
 */

/** the night sky for rap / hip-hop / emo, the pastel dusk for アゲアゲ / チル */
const skyOf = (m: CypherMode) => (m.id === 'ageage' || m.id === 'chill' ? '/planets/saturn/race/sky-a.webp' : '/planets/saturn/race/sky-b.webp');
const KART = '/planets/saturn/race/kart.webp';
const FALLBACK_BACK = '/onboarding/mikie-back.webp';
/** cruising speed (world units / s) and the gap between kororins (≈ 3.4 s apart) */
const SPEED = 5200;
const GAP = SPEED * 3.4;

type Phase = 'load' | 'ready' | 'play' | 'end';

const voiceOf = (p: CypherPerson) => p.works.find((w) => w.url && !w.url.startsWith('tts:')) ?? null;

function useImage(src: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => setImg(i);
    i.src = src.replace(/#.*$/, '');
    return () => {
      i.onload = null;
    };
  }, [src]);
  return img;
}

/** the kart painted in a colour: the white/grey body multiplied by the colour, its alpha kept (cached per colour) */
function tintedKart(kart: HTMLImageElement | null, colour: string): HTMLCanvasElement | null {
  if (!kart || !kart.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = kart.naturalWidth;
  c.height = kart.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(kart, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(kart, 0, 0);
  g.globalCompositeOperation = 'source-over';
  return c;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: string;
}

export function RaceView({ people, mode, onClose }: { people: CypherPerson[]; mode: CypherMode; onClose: () => void }) {
  const singers = useMemo(() => people.filter((p) => voiceOf(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('load');
  const [onMic, setOnMic] = useState(-1);
  const [heard, setHeard] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<CypherEngine | null>(null);
  const course = useMemo(() => buildCourse(), []);
  const sky = useImage(skyOf(mode));
  const kart = useImage(KART);
  const rider = useImage(back);
  const figures = useRef(new Map<number, HTMLImageElement>());
  const input = useRef({ drag: null as null | { x0: number; v0: number }, value: 0, keys: { l: false, r: false } });
  const kartC = useMemo(() => (typeof document === 'undefined' ? null : tintedKart(kart, mode.colour)), [kart, mode.colour]);

  useEffect(() => setMounted(true), []);
  // the member's own back view (never someone else's; a dark silhouette of their look until it is painted)
  useEffect(() => {
    let alive = true;
    getApi()
      .me()
      .then((me) => alive && setBack(ownBack(me) ?? FALLBACK_BACK))
      .catch(() => alive && setBack(FALLBACK_BACK));
    return () => {
      alive = false;
    };
  }, []);
  // the kororins' pictures
  useEffect(() => {
    singers.forEach((p, i) => {
      const src = p.figure ?? p.chibi;
      if (!src || figures.current.has(i)) return;
      const im = new Image();
      im.src = src;
      figures.current.set(i, im);
    });
  }, [singers]);

  useEffect(() => (phase === 'play' || phase === 'ready' ? holdMusic(0) : undefined), [phase]);
  // client 2026-12-07: a soft recorded kart hum under the beat while driving (Kenney CC0, public/sfx/race)
  useEffect(() => {
    if (phase !== 'play') return;
    const hum = loopSample('engine', 0.35);
    return () => hum.stop();
  }, [phase]);
  useEffect(() => () => engine.current?.stop(), []);

  // load the beat (the tap that opened the race already unlocked the sound)
  useEffect(() => {
    const e = new CypherEngine(
      mode,
      singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })),
      { manual: true },
    );
    engine.current = e;
    void e.prepare().then((ok) => {
      if (engine.current !== e) return;
      if (!ok) return onClose();
      setPhase('ready');
    });
    return () => e.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = () => {
    CypherEngine.unlock();
    engine.current?.start([]);
    setPhase('play');
    buzz('tap');
    playSample('riser', 0.6);
  };

  // the game loop
  useEffect(() => {
    if (phase !== 'play') return;
    const cv = canvas.current;
    if (!cv) return;
    const g = cv.getContext('2d', { alpha: false })!;
    let raf = 0;
    let last = performance.now();
    let z = 0;
    let x = 0;
    let shake = 0;
    let picks: Pickup[] = layPickups(singers.length, SEG_LEN * 30, GAP);
    let salt = 1;
    let heardN = 0;
    const sparks: Spark[] = [];
    let lastActive = -2;
    const e = engine.current!;
    const beatS = beatSeconds(mode.beat);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const st = e.state();
      const pulse = st.t > 0 ? Math.pow(1 - st.beatPhase, 3) : 0;

      // --- move
      const curve = curveAt(course, z);
      const k = input.current;
      const keyIn = (k.keys.r ? 1 : 0) - (k.keys.l ? 1 : 0);
      const inp = keyIn || k.value;
      const ahead = nextAhead(picks, z, GAP * 0.9);
      x = steer({ x, input: inp, dt, speed: 1, curve, assistTo: ahead?.x ?? null });
      if (!k.drag && !keyIn) k.value *= Math.pow(0.02, dt);
      z += SPEED * dt * (1 + pulse * 0.04);

      // --- pickups
      for (const p of picks) {
        if (p.z - z < GAP * 1.2) e.warm(p.who);
        if (hits(p, z, x)) {
          p.got = true;
          e.enqueue(p.who);
          heardN++;
          setHeard(heardN);
          shake = 0.25;
          buzz('tap');
          playSample('pickup', 0.75);
          for (let s = 0; s < 26; s++) {
            const a = Math.random() * Math.PI * 2;
            const v = 120 + Math.random() * 260;
            sparks.push({ x: W / 2 + x * 0, y: H * 0.78, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.6 + Math.random() * 0.4, hue: s % 2 ? mode.colour : '#fff6c8' });
          }
        } else if (passed(p, z)) {
          picks = picks.map((q) => (q === p ? relay(q, z, GAP, salt++) : q));
        }
      }
      if (heardN >= singers.length && st.active < 0 && !picks.some((p) => !p.got)) {
        // the last voice finished: the lap is done
        setPhase('end');
      }
      if (st.active !== lastActive) {
        lastActive = st.active;
        setOnMic(st.active);
      }

      // --- draw
      const horizon = H * (W > H ? 0.42 : 0.4);
      // sky (parallax with the curve)
      g.fillStyle = '#1a0f33';
      g.fillRect(0, 0, W, H);
      if (sky) {
        const sh = horizon + H * 0.14;
        const sw = (sky.naturalWidth / sky.naturalHeight) * sh * 1.15;
        const off = ((-(z / SEG_LEN) * curve * 0.6) % sw + sw) % sw;
        for (let sx = -off - sw; sx < W + sw; sx += sw) g.drawImage(sky, sx + (W - sw) / 2, 0, sw, sh);
      }
      // the ground beyond the record: Saturn's ring dust
      const grd = g.createLinearGradient(0, horizon, 0, H);
      grd.addColorStop(0, 'rgba(58,31,94,0)');
      grd.addColorStop(0.12, '#3a1f5e');
      grd.addColorStop(1, '#12081f');
      g.fillStyle = grd;
      g.fillRect(0, horizon, W, H - horizon);

      const segs = project(course, z, x, W, H, horizon);
      // far → near
      let maxY = H;
      const visible: Projected[] = [];
      for (let n = 0; n < segs.length - 1; n++) {
        const a = segs[n];
        if (a.y < maxY) visible.push(a);
        maxY = Math.min(maxY, a.y);
      }
      for (let n = segs.length - 2; n >= 0; n--) {
        const a = segs[n];
        const b = segs[n + 1];
        if (b.y >= a.y) continue;
        const alt = (a.seg.i >> 1) % 2 === 0;
        // shoulder: the record's edge (mode colour / white blocks)
        // (each quad reaches 1 px into the next one: no seams)
        quad(g, a.x, a.y, a.w * 1.12, b.x, b.y - 1, b.w * 1.12, alt ? mode.colour : '#f4ecff');
        // the vinyl
        quad(g, a.x, a.y, a.w, b.x, b.y - 1, b.w, alt ? '#18121e' : '#1c1524');
        // grooves: thin bright lines along the road
        g.globalAlpha = 0.18 + pulse * 0.12;
        for (const f of [-0.8, -0.55, -0.3, 0.3, 0.55, 0.8]) quad(g, a.x + a.w * f, a.y, a.w * 0.012, b.x + b.w * f, b.y, b.w * 0.012, '#b9a6ff');
        g.globalAlpha = 1;
        // the centre: a glowing label line
        if (alt) quad(g, a.x, a.y, a.w * 0.02, b.x, b.y, b.w * 0.02, tint(mode.colour, 0.85));
        // a big record label painted on the road
        if (a.seg.label) {
          g.globalAlpha = 0.85;
          g.fillStyle = mode.colour;
          g.beginPath();
          g.ellipse(a.x, a.y, a.w * 0.5, Math.max(2, (a.y - b.y) * 6), 0, 0, Math.PI * 2);
          g.fill();
          g.globalAlpha = 1;
        }
        // a ring gate over the road (Saturn's ring, tilted)
        if (a.seg.gate && a.n > 2) {
          g.strokeStyle = tint(mode.colour, 0.9);
          g.lineWidth = Math.max(2, a.w * 0.05);
          g.shadowColor = mode.colour;
          g.shadowBlur = 18;
          g.beginPath();
          g.ellipse(a.x, a.y, a.w * 1.18, a.w * 0.62, 0, Math.PI, Math.PI * 2);
          g.stroke();
          g.shadowBlur = 0;
        }
      }
      // kororins (far → near)
      const ordered = picks.filter((p) => !p.got && p.z > z - SEG_LEN && p.z - z < DRAW * SEG_LEN).sort((p, q) => q.z - p.z);
      for (const p of ordered) {
        const n = Math.floor((p.z - z) / SEG_LEN);
        const s = segs[Math.max(0, Math.min(segs.length - 1, n))];
        if (!s) continue;
        const size = Math.max(6, s.w * 0.42);
        const bob = Math.sin((now / 1000) * 6 + p.who) * size * 0.06 + (st.beat % 2 === p.who % 2 ? pulse * size * 0.12 : 0);
        const px = s.x + s.w * p.x;
        const py = s.y - size - bob;
        // glow ring
        g.fillStyle = tint(mode.colour, 0.35);
        g.beginPath();
        g.ellipse(px, s.y, size * 0.5, size * 0.12, 0, 0, Math.PI * 2);
        g.fill();
        const im = figures.current.get(p.who);
        if (im && im.complete && im.naturalWidth) g.drawImage(im, px - size / 2, py, size, size);
        else {
          g.fillStyle = '#ffd7ef';
          g.beginPath();
          g.arc(px, py + size / 2, size / 2, 0, Math.PI * 2);
          g.fill();
        }
        if (size > 40) {
          g.font = `bold ${Math.min(14, size * 0.18)}px ${MAGIC_ROUND}`;
          g.textAlign = 'center';
          g.fillStyle = '#fff';
          g.fillText(singers[p.who]?.name ?? '', px, py - 4);
        }
      }
      // speed lines
      g.strokeStyle = 'rgba(255,255,255,.25)';
      g.lineWidth = 2;
      for (let s = 0; s < 10; s++) {
        const side = s % 2 ? 1 : -1;
        const t = ((now / 380 + s * 0.37) % 1) ** 2;
        const sx = W / 2 + side * (W * 0.12 + t * W * 0.5);
        const sy = horizon + t * (H - horizon);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + side * t * 40, sy + t * 60);
        g.stroke();
      }
      // the kart + the rider (their back view), bobbing on the beat
      const kw = Math.min(W * 0.46, H * 0.3);
      const shakeX = shake > 0 ? Math.sin(now / 18) * shake * 10 : 0;
      shake = Math.max(0, shake - dt);
      const kx = W / 2 + shakeX + inp * 6;
      const ky = H - kw * 0.82 - Math.max(8, H * 0.02) - pulse * 4;
      const lean = -inp * 0.08 - curve * 0.01;
      g.save();
      g.translate(kx, ky + kw * 0.5);
      g.rotate(lean);
      if (rider && rider.naturalWidth) {
        const rw = kw * 0.5;
        const rh = (rider.naturalHeight / rider.naturalWidth) * rw;
        const vis = Math.min(rh, rw * 1.05);
        g.filter = backFilter(back) || 'none';
        // the upper body only (the kart hides the legs)
        // seated: the kart's seat back (drawn over) hides the lower back
        g.drawImage(rider, 0, 0, rider.naturalWidth, rider.naturalHeight * (vis / rh), -rw / 2, kw * 0.06 - vis + pulse * 3, rw, vis);
        g.filter = 'none';
      }
      if (kartC) g.drawImage(kartC, -kw / 2, -kw * 0.5, kw, kw);
      else drawCodeKart(g, kw, mode.colour);
      g.restore();
      // sparks
      for (let s = sparks.length - 1; s >= 0; s--) {
        const p = sparks[s];
        p.life -= dt;
        if (p.life <= 0) {
          sparks.splice(s, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 400 * dt;
        g.globalAlpha = Math.min(1, p.life * 2);
        g.fillStyle = p.hue;
        g.fillRect(p.x - 3, p.y - 3, 6, 6);
      }
      g.globalAlpha = 1;
      void beatS;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, course, singers, sky, kartC, rider, back, mode]);

  // keys: ← → steer, Esc leaves
  useEffect(() => {
    const k = input.current.keys;
    const down = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft') k.l = true;
      else if (ev.key === 'ArrowRight') k.r = true;
      else if (ev.key === 'Escape') leave();
      else if ((ev.key === ' ' || ev.key === 'Enter') && phase === 'ready') go();
      else return;
      ev.preventDefault();
    };
    const up = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft') k.l = false;
      if (ev.key === 'ArrowRight') k.r = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  const leave = () => {
    engine.current?.stop();
    engine.current = null;
    onClose();
  };
  const again = () => {
    engine.current?.stop();
    const e = new CypherEngine(mode, singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })), { manual: true });
    engine.current = e;
    setHeard(0);
    setOnMic(-1);
    CypherEngine.unlock();
    setPhase('load');
    void e.prepare().then((ok) => {
      if (engine.current !== e || !ok) return;
      e.start([]);
      setPhase('play');
    });
  };

  // drag / swipe to steer (relative to where the finger went down)
  const onDown = (ev: React.PointerEvent) => {
    input.current.drag = { x0: ev.clientX, v0: input.current.value };
    (ev.target as Element).setPointerCapture?.(ev.pointerId);
  };
  const onMove = (ev: React.PointerEvent) => {
    const d = input.current.drag;
    if (!d) return;
    const w = Math.max(240, window.innerWidth * 0.35);
    input.current.value = Math.max(-1, Math.min(1, d.v0 + (ev.clientX - d.x0) / w));
  };
  const onUp = () => {
    input.current.drag = null;
  };

  if (!mounted) return null;
  const mic = onMic >= 0 ? singers[onMic] : null;
  return createPortal(
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#0b0612] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="race" data-phase={phase}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/40 px-4 text-sm font-bold backdrop-blur" data-testid="race-back">
          ←
        </button>
        <div className="rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(mode.colour, 0.7), background: tint(mode.colour, 0.2), fontFamily: MAGIC_SERIF }}>
          RECORD RACE ・ {mode.label}
        </div>
        <div className="min-w-[44px] rounded-full bg-black/40 px-3 py-1 text-center text-xs font-bold" data-testid="race-count">
          {heard}/{singers.length}
        </div>
      </div>

      {/* who is on the mic */}
      {phase === 'play' && (
        <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 4 }} data-testid="race-mic">
          {mic ? (
            <div className="inline-block rounded-2xl bg-black/45 px-4 py-2 backdrop-blur-sm">
              <div className="text-[clamp(14px,3.8vw,20px)] font-black tracking-wider" style={{ color: mode.colour, textShadow: `0 0 12px ${tint(mode.colour, 0.8)}` }}>
                ON MIC ・ {mic.name}
                {engine.current && <span className="ml-2 rounded-full border px-2 py-0.5 text-[0.65em]" style={{ borderColor: tint(mode.colour, 0.7) }}>{PRESET_LABEL[engine.current.voices[onMic]]}</span>}
              </div>
            </div>
          ) : (
            <div className="inline-block rounded-full bg-black/35 px-3 py-1 text-[clamp(12px,3.2vw,15px)] text-white/85">コロリンにぶつかってマイクを渡そう</div>
          )}
        </div>
      )}

      {phase === 'load' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" data-testid="race-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(mode.colour, 0.25), borderTopColor: mode.colour }} />
          <div className="text-sm text-white/80">コースを準備中…</div>
        </div>
      )}
      {phase === 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/45 px-6 text-center" style={{ zIndex: 6 }}>
          <div className="text-[clamp(22px,6vw,40px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            RECORD RACE
          </div>
          <div className="text-sm text-white/85">
            レコードのコースを走って、コロリンにぶつかろう
            <br />
            ぶつかったコロリンが、ビートにのって歌うよ
          </div>
          <div className="text-xs text-white/60">左右にスワイプ（パソコンは ← →）でハンドル</div>
          <button type="button" onClick={go} className="min-h-[52px] w-full max-w-[300px] rounded-full text-lg font-black" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-go">
            スタート
          </button>
        </div>
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 px-6 backdrop-blur-sm" style={{ zIndex: 6 }} data-testid="race-end">
          <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            LAP CLEAR
          </div>
          <div className="text-sm text-white/80">{singers.length}人ぜんいんにマイクを渡したよ</div>
          <button type="button" onClick={again} className="min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-again">
            もう1周
          </button>
          <button type="button" onClick={leave} className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75">
            もどる
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

function quad(g: CanvasRenderingContext2D, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number, colour: string) {
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(x1 - w1, y1);
  g.lineTo(x2 - w2, y2);
  g.lineTo(x2 + w2, y2);
  g.lineTo(x1 + w1, y1);
  g.closePath();
  g.fill();
}

/** until the painted kart loads: a simple code kart (rounded body, record wheels) */
function drawCodeKart(g: CanvasRenderingContext2D, kw: number, colour: string) {
  const h = kw * 0.42;
  g.fillStyle = '#111';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * kw * 0.36, h * 0.15, kw * 0.12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = colour;
    g.beginPath();
    g.arc(s * kw * 0.36, h * 0.15, kw * 0.035, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
  }
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(-kw * 0.3, -h * 0.35, kw * 0.6, h * 0.55, kw * 0.08);
  g.fill();
  g.fillStyle = '#ff5f7a';
  g.fillRect(-kw * 0.24, -h * 0.05, kw * 0.08, h * 0.08);
  g.fillRect(kw * 0.16, -h * 0.05, kw * 0.08, h * 0.08);
}
