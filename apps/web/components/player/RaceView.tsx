'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { createPortal } from 'react-dom';
import { CypherEngine } from '@/lib/player/cypher/engine';
import type { CypherMode } from '@/lib/player/cypher/modes';
import { barSeconds } from '@/lib/player/cypher/modes';
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import {
  barsPerRow,
  buildCourse,
  camFollow,
  chooseRow,
  curveAt,
  DRAW,
  isJust,
  laneOf,
  makeRow,
  onBeat,
  project,
  rng,
  rowReached,
  SEG_LEN,
  steer,
  toBar,
  type Projected,
  type Row,
} from '@/lib/player/race/track';
import { playRaceSfx, startEngineHum, type EngineHum } from '@/lib/player/race/sfx';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { getApi } from '@/lib/api';
import { backFilter, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import type { CypherPerson } from './CypherView';

/**
 * Saturn レコードレース (client 2026-12-07: 「レコードのレースコースを走っていく…コロリンに当たったらコロリンが
 * 流れる」; round 2: 「横に3つぐらい並んでて…どのコロリンを鳴らすか選ぶ」). The member rides a kart (their own back
 * view on it) down a course whose surface is a record — fine grooves, a glossy vinyl sheen, label-coloured rims — under
 * Saturn's sky, over gentle hills. The kororins come in ROWS of three across the lanes, each row arriving on a bar
 * line: steer into the one you want to hear and it takes the mic on the next bar (the cypher engine in manual mode,
 * the same rap voices); the other two come back in later rows. Right on a kororin's line = 「ジャスト」, a small boost;
 * a ring gate passed on the beat flashes. A lap ends when everyone was heard, with the order you picked them.
 * Steering: drag left-right, ← →, or tilt (asked once); a gentle assist only settles you on a lane when you let go.
 * An original look (a record course, Saturn-ring gates, a tonearm kart) — not any existing kart game.
 */

/** the night sky for rap / hip-hop / emo, the pastel dusk for アゲアゲ / チル */
const skyOf = (m: CypherMode) => (m.id === 'ageage' || m.id === 'chill' ? '/planets/saturn/race/sky-a.webp' : '/planets/saturn/race/sky-b.webp');
const KART = '/planets/saturn/race/kart.webp';
const FALLBACK_BACK = '/onboarding/mikie-back.webp';
/** cruising speed (world units / s) */
const SPEED = 5200;
/** a row comes into view this many seconds before it arrives */
const LEAD = 3.4;

type Phase = 'load' | 'ready' | 'play' | 'end';

/** each singer's own trail colour (the light on the road that leads to the kororin you are heading for) */
const SINGER_COLOURS = ['#ff6fb5', '#5fd7ff', '#ffd23f', '#8cff7a', '#c38bff', '#ff8a4c', '#4cf0c0', '#ff5f6d', '#7aa8ff', '#f9a8ff', '#b8ff4c', '#ffb86b'];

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

/** the kart painted in a colour: the white/grey body multiplied by the colour, its alpha kept */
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

/** a sparkle: a 4-point star that spins, shrinks and fades (drawn additively) */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  hue: string;
}

/** what the HUD shows of the row coming up: who stands in each lane, and the lane the kart is in */
interface Preview {
  who: (number | null)[];
  lane: number;
}

const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export function RaceView({ people, mode, onClose }: { people: CypherPerson[]; mode: CypherMode; onClose: () => void }) {
  const singers = useMemo(() => people.filter((p) => voiceOf(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('load');
  const [onMic, setOnMic] = useState(-1);
  const [heard, setHeard] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const [seed, setSeed] = useState(() => (Date.now() & 0xffff) | 1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [callout, setCallout] = useState<{ text: string; k: number } | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [tilt, setTilt] = useState(false);
  // a short sideways screen: the HUD goes to the left column so the far road (where rows appear) stays clear
  const [side, setSide] = useState(false);
  useEffect(() => {
    const f = () => setSide(window.innerWidth > window.innerHeight && window.innerHeight < 700);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<CypherEngine | null>(null);
  const course = useMemo(() => buildCourse(seed), [seed]);
  const sky = useImage(skyOf(mode));
  const kart = useImage(KART);
  const rider = useImage(back);
  const figures = useRef(new Map<number, HTMLImageElement>());
  const input = useRef({ drag: null as null | { x0: number; v0: number }, value: 0, keys: { l: false, r: false }, tilt: 0, idle: 0 });
  const kartC = useMemo(() => (typeof document === 'undefined' ? null : tintedKart(kart, mode.colour)), [kart, mode.colour]);
  const hum = useRef<EngineHum | null>(null);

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
  useEffect(
    () => () => {
      engine.current?.stop();
      hum.current?.stop();
    },
    [],
  );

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

  const startHum = () => {
    hum.current?.stop();
    hum.current = startEngineHum();
    playRaceSfx('start');
  };
  const go = () => {
    CypherEngine.unlock();
    engine.current?.start([]);
    setOrder([]);
    setPhase('play');
    startHum();
    buzz('tap');
  };

  // tilt steering (asked once; iOS needs the motion permission from a tap)
  const askTilt = async () => {
    if (tilt) return setTilt(false);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    try {
      if (DOE?.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
      setTilt(true);
    } catch {
      /* refused: drag and keys still work */
    }
  };
  useEffect(() => {
    if (!tilt) {
      input.current.tilt = 0;
      return;
    }
    const on = (ev: DeviceOrientationEvent) => {
      const portrait = window.innerHeight >= window.innerWidth;
      const a = (portrait ? ev.gamma : ev.beta) ?? 0;
      const sign = !portrait && (screen.orientation?.angle ?? 0) === 270 ? -1 : 1;
      const v = (a * sign) / 22;
      input.current.tilt = Math.abs(v) < 0.12 ? 0 : Math.max(-1, Math.min(1, v));
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, [tilt]);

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
    let boost = 0;
    let rows: Row[] = [];
    let nextBar: number | null = null;
    let cursor = 0;
    const heardSet = new Set<number>();
    const picked: number[] = [];
    const sparks: Spark[] = [];
    const gateFlash = new Map<number, number>();
    let lastActive = -2;
    let lastPreview = '';
    const e = engine.current!;
    const barS = barSeconds(mode.beat);
    const perRow = barsPerRow(barS);
    const rand = rng(seed * 31 + 5);
    let kartX = cv.clientWidth / 2;

    const burst = (sx: number, sy: number, n: number, big: boolean) => {
      for (let s = 0; s < n; s++) {
        const a = Math.random() * Math.PI * 2;
        const v = (big ? 160 : 110) + Math.random() * (big ? 320 : 200);
        const life = 0.5 + Math.random() * 0.5;
        sparks.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, life, max: life, size: (big ? 7 : 5) + Math.random() * 6, rot: Math.random() * 3, hue: s % 3 === 0 ? '#ffffff' : s % 3 === 1 ? '#fff1b0' : mode.colour });
      }
      if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
    };

    const frame = (now: number) => {
      // a frame's time can come in a hair before the loop started: never step backwards
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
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
      const wide = W > H;

      // --- move
      const curve = curveAt(course, z);
      const k = input.current;
      const keyIn = (k.keys.r ? 1 : 0) - (k.keys.l ? 1 : 0);
      const inp = keyIn || k.value || k.tilt;
      k.idle = Math.abs(inp) > 0.15 || k.drag ? 0 : k.idle + dt;
      x = steer({ x, input: inp, dt, speed: 1 + boost, curve, idle: k.idle });
      if (!k.drag && !keyIn) k.value *= Math.pow(0.02, dt);
      boost = Math.max(0, boost - dt * 0.9);
      const lastZ = z;
      // the course always runs at SPEED (the rows are placed by time at this speed, so they reach the kart exactly on
      // their bar line); a boost is only seen and heard — the kart surges forward on screen, more speed lines, a wider
      // view — never a change of z's pace that would shift the beat
      z += SPEED * dt;
      hum.current?.set(1 + boost);

      // --- rows: one every `perRow` bars, each arriving on its bar line
      const barPos = st.bar + st.barPhase;
      if (nextBar == null) nextBar = Math.ceil(barPos + (LEAD + 0.4) / barS);
      while (st.t > 0 && toBar(nextBar, st.bar, st.barPhase, barS) < LEAD) {
        const ahead = Math.max(0.6, toBar(nextBar, st.bar, st.barPhase, barS));
        const who = chooseRow(singers.length, heardSet, cursor, rand);
        cursor = (cursor + who.length) % Math.max(1, singers.length);
        rows.push(makeRow(z + SPEED * ahead, who));
        nextBar += perRow;
      }
      for (const row of rows) {
        if (row.z - z < SPEED * (LEAD + 0.6)) for (const w of row.lanes) if (w != null) e.warm(w);
        if (!rowReached(row, z)) continue;
        row.done = true;
        const { lane, off } = laneOf(row, x);
        const who = row.lanes[lane];
        if (who == null) continue;
        row.picked = lane;
        e.enqueue(who);
        picked.push(who);
        if (!heardSet.has(who)) {
          heardSet.add(who);
          setHeard(heardSet.size);
        }
        const just = isJust(off);
        shake = just ? 0.32 : 0.22;
        if (just) boost = Math.max(boost, 0.28);
        playRaceSfx(just ? 'just' : 'pickup');
        buzz(just ? 'cheer' : 'tap');
        setCallout({ text: just ? 'ジャスト！' : singers[who]?.name ?? '', k: now });
        burst(kartX, H * (wide ? 0.66 : 0.72), just ? 46 : 28, just);
      }
      rows = rows.filter((r) => !r.done || r.z > z - SEG_LEN * 3);
      // the row coming up in the HUD (faces + names; which lane the kart is in)
      const coming = rows.find((r) => !r.done && r.z - z < SPEED * 2.8);
      const pv = coming ? `${coming.lanes.join(',')}|${laneOf(coming, x).lane}` : '';
      if (pv !== lastPreview) {
        lastPreview = pv;
        setPreview(coming ? { who: coming.lanes, lane: laneOf(coming, x).lane } : null);
      }
      // ring gates: passed on the beat = a flash, a chime and a little push
      for (let gz = Math.ceil(lastZ / SEG_LEN); gz * SEG_LEN <= z; gz++) {
        const seg = course[gz % course.length];
        if (!seg.gate) continue;
        const hit = onBeat(st.beatPhase);
        gateFlash.set(gz % course.length, hit ? 1 : 0.35);
        playRaceSfx(hit ? 'gateBeat' : 'gate');
        if (hit) {
          boost = Math.max(boost, 0.18);
          buzz('land');
        }
      }
      for (const [key, v] of gateFlash) {
        const nv = v - dt * 1.4;
        if (nv <= 0) gateFlash.delete(key);
        else gateFlash.set(key, nv);
      }
      if (heardSet.size >= singers.length && st.active < 0 && st.next < 0) {
        hum.current?.stop();
        hum.current = null;
        setOrder(picked.slice());
        setPhase('end');
        return;
      }
      if (st.active !== lastActive) {
        lastActive = st.active;
        setOnMic(st.active);
      }

      // --- draw
      const horizon = H * (wide ? 0.42 : 0.4) + boost * H * 0.035;
      g.fillStyle = '#1a0f33';
      g.fillRect(0, 0, W, H);
      if (sky) {
        let sh = horizon + H * 0.14;
        let sw = (sky.naturalWidth / sky.naturalHeight) * sh * 1.15;
        // wide screens: one sky as wide as the screen, scaled evenly (its lower part goes under the ground)
        if (sw < W * 1.25) {
          sh *= (W * 1.25) / sw;
          sw = W * 1.25;
        }
        const off = ((-(z / SEG_LEN) * curve * 0.6) % sw + sw) % sw;
        for (let sx = -off - sw; sx < W + sw; sx += sw) g.drawImage(sky, sx + (W - sw) / 2, 0, sw, sh);
      }
      const grd = g.createLinearGradient(0, horizon, 0, H);
      grd.addColorStop(0, 'rgba(58,31,94,0)');
      grd.addColorStop(0.12, '#2c1748');
      grd.addColorStop(1, '#0d0617');
      g.fillStyle = grd;
      g.fillRect(0, horizon, W, H - horizon);

      const follow = camFollow(W, H);
      const segs = project(course, z, x * follow, W, H, horizon);
      const { pairs, hidden } = visiblePairs(segs, H);
      drawRecordRoad(g, pairs, z, now, pulse, mode.colour, gateFlash);
      // the trail: a line of light in that singer's colour from the kart to the kororin in the lane you are in
      const aim = rows.find((r) => !r.done && r.z - z < SPEED * 2.8);
      if (aim) {
        const { lane } = laneOf(aim, x);
        const who = aim.lanes[lane];
        if (who != null) {
          const rn = Math.floor((aim.z - z) / SEG_LEN);
          const col = SINGER_COLOURS[who % SINGER_COLOURS.length];
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let n = 3; n < rn; n += 2) {
            const s = segs[n];
            if (!s || hidden.has(n)) continue;
            const t = (n - 3) / Math.max(1, rn - 3);
            const lx = x + (aim.xs[lane] - x) * t;
            const flow = 0.5 + 0.5 * Math.sin(n * 0.7 - now / 90);
            g.fillStyle = tint(col, (0.25 + flow * 0.35) * (1 - t * 0.4));
            g.beginPath();
            g.ellipse(s.x + s.w * lx, s.y, Math.max(2, s.w * 0.08), Math.max(1, s.w * 0.02), 0, 0, Math.PI * 2);
            g.fill();
          }
          g.restore();
        }
      }

      // kororins in their rows (far → near), with a glowing marker far away and their names early
      const live = rows.filter((r) => !r.done && r.z > z - SEG_LEN && r.z - z < DRAW * SEG_LEN).sort((p, q) => q.z - p.z);
      for (const row of live) {
        const n = Math.floor((row.z - z) / SEG_LEN);
        const s = segs[Math.max(0, Math.min(segs.length - 1, n))];
        if (!s || hidden.has(s.n)) continue;
        const myLane = laneOf(row, x).lane;
        row.lanes.forEach((who, li) => {
          if (who == null) return;
          const size = Math.max(22, s.w * 0.4);
          const bob = Math.sin((now / 1000) * 6 + who) * size * 0.05 + (st.beat % 2 === li % 2 ? pulse * size * 0.12 : 0);
          const px = s.x + s.w * row.xs[li];
          const py = s.y - size - bob;
          const near = row.z - z < SPEED * 1.6;
          const chosen = near && li === myLane;
          // the glow pad on the record
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = tint(mode.colour, chosen ? 0.55 : 0.28);
          g.beginPath();
          g.ellipse(px, s.y, size * 0.55, size * 0.13, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
          // far away: a light beam and a diamond marker so the row is seen early
          if (size < 60) {
            // (no gradients or shadow blur per kororin: plain stacked shapes stay fast on big screens)
            g.fillStyle = tint(mode.colour, 0.16);
            g.fillRect(px - size * 0.11, py - size * 2.2, size * 0.22, size * 3.2);
            g.fillStyle = tint(mode.colour, 0.3);
            g.fillRect(px - size * 0.04, py - size * 1.6, size * 0.08, size * 2.6);
            const d = Math.max(5, size * 0.18) * (1 + pulse * 0.25);
            g.fillStyle = tint(mode.colour, 0.45);
            g.beginPath();
            g.arc(px, py - size * 0.55 - d, d * 1.7, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#fff';
            g.beginPath();
            g.moveTo(px, py - size * 0.55 - d * 2);
            g.lineTo(px + d, py - size * 0.55 - d);
            g.lineTo(px, py - size * 0.55);
            g.lineTo(px - d, py - size * 0.55 - d);
            g.closePath();
            g.fill();
          }
          const im = figures.current.get(who);
          if (chosen) {
            g.strokeStyle = tint(mode.colour, 0.45);
            g.lineWidth = Math.max(5, size * 0.14);
            g.beginPath();
            g.arc(px, py + size / 2, size * 0.62, 0, Math.PI * 2);
            g.stroke();
            g.strokeStyle = '#fff';
            g.lineWidth = Math.max(2, size * 0.05);
            g.beginPath();
            g.arc(px, py + size / 2, size * 0.6, 0, Math.PI * 2);
            g.stroke();
          }
          if (im && im.complete && im.naturalWidth) g.drawImage(im, px - size / 2, py, size, size);
          else {
            g.fillStyle = '#ffd7ef';
            g.beginPath();
            g.arc(px, py + size / 2, size / 2, 0, Math.PI * 2);
            g.fill();
          }
          if (size > 26) {
            const fs = Math.max(10, Math.min(15, size * 0.2));
            const name = singers[who]?.name ?? '';
            g.font = `bold ${fs}px ${MAGIC_ROUND}`;
            g.textAlign = 'center';
            const tw = g.measureText(name).width + fs;
            g.fillStyle = 'rgba(10,6,18,.62)';
            g.beginPath();
            g.roundRect(px - tw / 2, py - fs * 1.75, tw, fs * 1.45, fs * 0.7);
            g.fill();
            g.fillStyle = chosen ? mode.colour : '#fff';
            g.fillText(name, px, py - fs * 0.62);
          }
        });
      }
      // speed lines (more with a boost)
      g.strokeStyle = `rgba(255,255,255,${0.18 + boost * 0.6})`;
      g.lineWidth = 2;
      const lines = 10 + Math.round(boost * 30);
      for (let s = 0; s < lines; s++) {
        const side = s % 2 ? 1 : -1;
        const t = ((now / (380 - boost * 160) + s * 0.37) % 1) ** 2;
        const sx = W / 2 + side * (W * 0.12 + t * W * 0.5);
        const sy = horizon + t * (H - horizon);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + side * t * 40, sy + t * 60);
        g.stroke();
      }
      // the kart + the rider (their back view), bobbing on the beat; sideways it moves on screen (the camera follows less)
      const kw = wide ? Math.min(W * 0.24, H * 0.3) : Math.min(W * 0.46, H * 0.3);
      const shakeX = shake > 0 ? Math.sin(now / 18) * shake * 10 : 0;
      shake = Math.max(0, shake - dt);
      // the road's half-width where the kart's wheels touch it (not the giant segment under the camera), so the kart
      // sits on its lane at every screen shape
      const contact = H - Math.max(8, H * 0.02) - kw * 0.32;
      let roadW = W * 0.4;
      for (const sg of segs) if (sg.y <= contact) { roadW = sg.w; break; }
      const kx = W / 2 + shakeX + x * (1 - follow) * roadW + inp * 6;
      kartX = kx;
      const ky = H - kw * 0.82 - Math.max(8, H * 0.02) - pulse * 4 - boost * kw * 0.35;
      const lean = -inp * 0.08 - curve * 0.01;
      // the kart's shadow on the vinyl
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.beginPath();
      g.ellipse(kx, ky + kw * 0.48, kw * 0.42, kw * 0.07, 0, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.translate(kx, ky + kw * 0.5);
      g.rotate(lean);
      if (rider && rider.naturalWidth) {
        const rw = kw * 0.5;
        const rh = (rider.naturalHeight / rider.naturalWidth) * rw;
        const vis = Math.min(rh, rw * 1.05);
        g.filter = backFilter(back) || 'none';
        g.drawImage(rider, 0, 0, rider.naturalWidth, rider.naturalHeight * (vis / rh), -rw / 2, kw * 0.06 - vis + pulse * 3, rw, vis);
        g.filter = 'none';
      }
      if (kartC) g.drawImage(kartC, -kw / 2, -kw * 0.5, kw, kw);
      else drawCodeKart(g, kw, mode.colour);
      g.restore();
      // sparkles: spinning 4-point stars, additive
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let s = sparks.length - 1; s >= 0; s--) {
        const p = sparks[s];
        p.life -= dt;
        if (p.life <= 0) {
          sparks.splice(s, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 380 * dt;
        p.vx *= Math.pow(0.4, dt);
        p.rot += dt * 6;
        const f = p.life / p.max;
        g.globalAlpha = Math.min(1, f * 1.6);
        star(g, p.x, p.y, p.size * (0.4 + f * 0.6), p.rot, p.hue);
      }
      g.restore();
      g.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, course, singers, sky, kartC, rider, back, mode, seed]);

  // keys: ← → steer, Esc leaves, Space / Enter starts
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

  // the callout ("ジャスト！" / the name) fades by itself
  useEffect(() => {
    if (!callout) return;
    const t = setTimeout(() => setCallout(null), 900);
    return () => clearTimeout(t);
  }, [callout]);

  const leave = () => {
    engine.current?.stop();
    engine.current = null;
    hum.current?.stop();
    hum.current = null;
    onClose();
  };
  const again = () => {
    engine.current?.stop();
    const e = new CypherEngine(mode, singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })), { manual: true });
    engine.current = e;
    setHeard(0);
    setOnMic(-1);
    setPreview(null);
    setOrder([]);
    setSeed((s) => (s * 7 + 13) & 0xffff || 1);
    CypherEngine.unlock();
    setPhase('load');
    void e.prepare().then((ok) => {
      if (engine.current !== e || !ok) return;
      e.start([]);
      setPhase('play');
      startHum();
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
  const laneLabel = ['ひだり', 'まんなか', 'みぎ'];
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
        <div className="flex items-center gap-2">
          <div className="min-w-[44px] rounded-full bg-black/40 px-3 py-1 text-center text-xs font-bold" data-testid="race-count">
            {heard}/{singers.length}
          </div>
          <SfxVolumeButton />
        </div>
      </div>

      {/* who is on the mic, and the row coming up (who stands in which lane) */}
      {phase === 'play' && (
        <div
          className={`pointer-events-none absolute flex flex-col gap-2 px-3 ${side ? 'items-start text-left' : 'left-0 right-0 items-center text-center'}`}
          style={side ? { top: 'calc(env(safe-area-inset-top) + 62px)', left: 'calc(env(safe-area-inset-left) + 0px)', zIndex: 4, maxWidth: '40vw' } : { top: 'calc(env(safe-area-inset-top) + 62px)', zIndex: 4 }}
        >
          <div data-testid="race-mic">
            {mic ? (
              <div className="inline-block rounded-2xl bg-black/45 px-4 py-1.5 backdrop-blur-sm">
                <div className="text-[clamp(13px,3.6vw,19px)] font-black tracking-wider" style={{ color: mode.colour, textShadow: `0 0 12px ${tint(mode.colour, 0.8)}` }}>
                  ON MIC ・ {mic.name}
                  {engine.current && <span className="ml-2 rounded-full border px-2 py-0.5 text-[0.65em]" style={{ borderColor: tint(mode.colour, 0.7) }}>{PRESET_LABEL[engine.current.voices[onMic]]}</span>}
                </div>
              </div>
            ) : (
              <div className="inline-block rounded-full bg-black/35 px-3 py-1 text-[clamp(12px,3.2vw,15px)] text-white/85">聴きたいコロリンのレーンに入ろう</div>
            )}
          </div>
          {preview && (
            <div className={`flex gap-1.5 rounded-2xl bg-black/40 p-1.5 backdrop-blur-sm ${side ? 'flex-col' : 'items-stretch'}`} data-testid="race-preview">
              {preview.who.map((who, li) => {
                const p = who == null ? null : singers[who];
                const lane = preview.who.length === 3 ? laneLabel[li] : preview.who.length === 2 ? laneLabel[li * 2] : laneLabel[1];
                const on = li === preview.lane;
                return (
                  <div key={li} className={side ? "flex w-[150px] flex-row items-center gap-1.5 rounded-xl px-1.5 py-1 text-left" : "flex w-[clamp(74px,22vw,110px)] flex-col items-center rounded-xl px-1 py-1"} style={{ background: on ? tint(mode.colour, 0.35) : 'rgba(255,255,255,.06)', boxShadow: on ? `0 0 0 2px ${mode.colour}` : undefined }}>
                    {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="h-9 w-9 object-contain" /> : <div className="h-9 w-9 rounded-full bg-pink-200/60" />}
                    <div className={side ? 'min-w-0 flex-1' : 'w-full'}>
                      <div className="w-full truncate text-[11px] font-bold leading-tight">{p?.name ?? ''}</div>
                      <div className="text-[10px] text-white/60">{lane}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {callout && (
        <div key={callout.k} className="pointer-events-none absolute left-0 right-0 text-center font-black" style={{ top: '46%', zIndex: 4, fontSize: 'clamp(22px,7vw,44px)', color: '#fff', textShadow: `0 0 18px ${mode.colour}, 0 2px 0 rgba(0,0,0,.5)`, animation: 'raceCallout .9s ease-out forwards' }} data-testid="race-callout">
          {callout.text}
        </div>
      )}
      <style>{`@keyframes raceCallout{0%{opacity:0;transform:scale(.6)}18%{opacity:1;transform:scale(1.08)}70%{opacity:1;transform:scale(1)}100%{opacity:0;transform:translateY(-18px) scale(1)}}`}</style>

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
            コロリンが3人ずつ並んでやってくるよ
            <br />
            聴きたいコロリンのレーンに入ると、ビートにのって歌うよ
          </div>
          <div className="text-xs text-white/60">左右にスワイプ（パソコンは ← →）でハンドル・ど真ん中で取ると「ジャスト」</div>
          <button type="button" onClick={go} className="min-h-[52px] w-full max-w-[300px] rounded-full text-lg font-black" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-go">
            スタート
          </button>
          {isDeviceOrientation() && !hoverMouse() && (
            <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold text-white/85" data-testid="race-tilt">
              {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
            </button>
          )}
        </div>
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 px-6 backdrop-blur-sm" style={{ zIndex: 6 }} data-testid="race-end">
          <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            LAP CLEAR
          </div>
          <div className="text-sm text-white/80">マイクを渡した順番</div>
          <div className="flex max-w-[560px] flex-wrap justify-center gap-2" data-testid="race-recap">
            {order.map((who, i) => {
              const p = singers[who];
              return (
                <div key={i} className="flex w-[64px] flex-col items-center gap-0.5 rounded-xl bg-white/8 p-1">
                  <div className="text-[10px] font-bold" style={{ color: mode.colour }}>
                    {i + 1}
                  </div>
                  {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="h-9 w-9 object-contain" /> : <div className="h-9 w-9 rounded-full bg-pink-200/60" />}
                  <div className="w-full truncate text-center text-[10px] font-bold">{p?.name}</div>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={again} className="mt-1 min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-again">
            もう1周（ちがうコース）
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

/** a 4-point star */
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, colour: string) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = colour;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.globalAlpha *= 0.35;
  g.beginPath();
  g.arc(0, 0, r * 0.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * The road pieces that can be seen, far → near: going near → far, a piece is kept only where it rises above everything
 * nearer (a hill's crest hides what is behind it), so the pieces never overlap and each layer can be one path.
 * `hidden` are the segments behind a crest (their kororins are not drawn).
 */
function visiblePairs(segs: Projected[], H: number): { pairs: [Projected, Projected][]; hidden: Set<number> } {
  const pairs: [Projected, Projected][] = [];
  const hidden = new Set<number>();
  let maxY = H;
  for (let n = 0; n < segs.length - 1; n++) {
    const a = segs[n];
    const b = segs[n + 1];
    if (b.y >= maxY || b.y >= a.y) {
      if (a.y >= maxY) hidden.add(a.n);
      continue;
    }
    pairs.push([a.y > maxY ? { ...a, y: maxY } : a, b]);
    maxY = b.y;
  }
  return { pairs: pairs.reverse(), hidden };
}

/** add one road quad (near edge a, far edge b) at lateral offset f (road half-widths) and half-width hw to the path */
function quadPath(g: CanvasRenderingContext2D, a: Projected, b: Projected, f: number, hw: number) {
  g.moveTo(a.x + a.w * (f - hw), a.y);
  g.lineTo(b.x + b.w * (f - hw), b.y - 1);
  g.lineTo(b.x + b.w * (f + hw), b.y - 1);
  g.lineTo(a.x + a.w * (f + hw), a.y);
  g.closePath();
}

/** the grooves: fine lines across the record's surface (denser near the rim, like a real record) */
const GROOVES = [-0.95, -0.88, -0.8, -0.71, -0.6, -0.48, -0.36, -0.22, -0.1, 0.1, 0.22, 0.36, 0.48, 0.6, 0.71, 0.8, 0.88, 0.95];

/**
 * The road as a record: label-coloured rims with a white edge, black vinyl, fine grooves (one path per tone: cheap),
 * a glossy highlight that slides across with the motion, record labels on the road, Saturn-ring gates that flash.
 * Each group is ONE path filled once, so it stays fast on mid phones.
 */
function drawRecordRoad(g: CanvasRenderingContext2D, pairs: [Projected, Projected][], z: number, now: number, pulse: number, colour: string, flash: Map<number, number>) {
  // the rim: label colour with a thin white edge
  g.beginPath();
  for (const [a, b] of pairs) quadPath(g, a, b, 0, 1.12);
  g.fillStyle = colour;
  g.fill();
  g.beginPath();
  for (const [a, b] of pairs) {
    quadPath(g, a, b, -1.09, 0.012);
    quadPath(g, a, b, 1.09, 0.012);
  }
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fill();
  // the vinyl
  g.beginPath();
  for (const [a, b] of pairs) quadPath(g, a, b, 0, 1.0);
  g.fillStyle = '#100c15';
  g.fill();
  // grooves, two tones (only the nearer part: far away they blur into the vinyl)
  const near = pairs.filter(([a]) => a.n < 80);
  g.beginPath();
  for (const [a, b] of near) for (let i = 0; i < GROOVES.length; i += 2) quadPath(g, a, b, GROOVES[i], 0.0045);
  g.fillStyle = `rgba(200,190,225,${0.13 + pulse * 0.08})`;
  g.fill();
  g.beginPath();
  for (const [a, b] of near) for (let i = 1; i < GROOVES.length; i += 2) quadPath(g, a, b, GROOVES[i], 0.003);
  g.fillStyle = 'rgba(160,150,190,.09)';
  g.fill();
  // the glossy sheen: a wide soft band and a narrow bright one, sliding across with the motion
  const s1 = Math.sin(z / 9000 + now / 2600) * 0.5;
  const s2 = s1 + 0.32;
  g.beginPath();
  for (const [a, b] of pairs) quadPath(g, a, b, s1 + Math.sin(a.n * 0.05) * 0.06, 0.2);
  g.fillStyle = 'rgba(255,255,255,.05)';
  g.fill();
  g.beginPath();
  for (const [a, b] of near) quadPath(g, a, b, s2 + Math.sin(a.n * 0.05) * 0.06, 0.035);
  g.fillStyle = 'rgba(255,255,255,.1)';
  g.fill();
  // label-coloured inner rings near the rims, and a faint centre ring
  g.beginPath();
  for (const [a, b] of pairs) {
    quadPath(g, a, b, -0.97, 0.008);
    quadPath(g, a, b, 0.97, 0.008);
  }
  g.fillStyle = tint(colour, 0.7);
  g.fill();
  g.beginPath();
  for (const [a, b] of pairs) if ((a.seg.i >> 2) % 2 === 0) quadPath(g, a, b, 0, 0.006);
  g.fillStyle = tint(colour, 0.5 + pulse * 0.3);
  g.fill();
  // record labels on the road, and Saturn-ring gates over it
  for (const [a, b] of pairs) {
    // (not right under the camera, where a label would fill the screen)
    if (a.seg.label && a.n > 5) {
      const ry = Math.min(a.w * 0.16, Math.max(2, (a.y - b.y) * 6));
      g.fillStyle = colour;
      g.globalAlpha = 0.9;
      g.beginPath();
      g.ellipse(a.x, a.y, a.w * 0.5, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = tint(colour, 0.6);
      g.beginPath();
      g.ellipse(a.x, a.y, a.w * 0.34, ry * 0.68, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#100c15';
      g.beginPath();
      g.ellipse(a.x, a.y, a.w * 0.04, ry * 0.08 + 1, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    if (a.seg.gate && a.n > 1) {
      const f = flash.get(a.seg.i) ?? 0;
      const lw = Math.max(2, a.w * 0.045);
      const cy = a.y - a.w * 0.5;
      g.save();
      g.globalCompositeOperation = 'lighter';
      // the glow: a wide soft stroke under the ring (brighter and wider when it flashes)
      g.strokeStyle = tint(colour, 0.22 + f * 0.4);
      g.lineWidth = lw * (3.2 + f * 3);
      g.beginPath();
      g.ellipse(a.x, cy, a.w * 1.22, a.w * 0.62, 0, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = f > 0.5 ? '#ffffff' : tint(colour, 0.85);
      g.lineWidth = lw * (1 + f * 0.8);
      g.beginPath();
      g.ellipse(a.x, cy, a.w * 1.22, a.w * 0.62, 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 0.45;
      g.lineWidth = lw * 0.5;
      g.beginPath();
      g.ellipse(a.x, cy, a.w * 1.34, a.w * 0.7, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }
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
