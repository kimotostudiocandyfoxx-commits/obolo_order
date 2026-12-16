'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BrushUi, InkButton, haptic, playSe, useUiScale } from '@/components/brushui';
import { spriteUrl, SPRITES, type SpriteName } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE, rgba } from '@/lib/brushui/tokens';
import { RING_RULES, atRest, dragPos, ease, liftVelocity, ringOffset, slotOf, springStep, throwTarget, wrapIndex } from '@/lib/planetPicker/carousel';
import { GLOBE_SCALE, PICKER_INK, PICKER_JA, PICKER_PLANETS, PICKER_WHAT, planetPicture, reasonOf, type PickerNews, type PickerPlanet } from '@/lib/planetPicker/config';

/**
 * The sky planet picker (client 2026-12-16: 「空の惑星をタップし、横にスワイプしたらいろんな惑星が出てきて…行きたい惑星を
 * 選ぶ」「スワイプした時の感じは気持ちがいい感じに」). Opens over a home: the sky's planet grows and comes forward (from
 * `from`, where it is painted), the home dims a little, and the nine places turn on one ring under the finger:
 *  - the ring follows the finger 1 : 1 from the very first move (pointer events, `touch-action: none`), keeps the
 *    flick's speed on lift and settles on a planet with a soft spring and a slight overshoot (lib/planetPicker/carousel)
 *  - the neighbours peek in at the sides (smaller, higher, dimmer, a touch of parallax); the centred planet floats
 *  - brush ink is dragged along the ring while it turns (painted streaks in the planets' colours: no glow)
 *  - a soft tick (sound + a tiny buzz) each time a planet passes the centre
 * Stopping on a planet shows its name, a reason to go and 〔ここへ行く〕; a planet the story has not opened is an ink
 * silhouette with 「まだ行けない」. A tap outside closes it. Nothing here runs while the picker is closed (it is not
 * mounted), and the nine paintings load only when it first opens. 2D only: transforms and one small canvas.
 */
const N = PICKER_PLANETS.length;
const NAMES: SpriteName[] = ['trail-0', 'trail-1', 'trail-2'];

export interface PlanetPickerProps {
  /** the planet of the home it opened on (the ring starts there; no warp to it) */
  here: PickerPlanet;
  /** the planets the member may go to */
  open: ReadonlySet<PickerPlanet>;
  news?: Partial<Record<PickerPlanet, PickerNews>>;
  /** where the sky's planet is on the screen (the picker grows out of it): centre and radius, px in the picker's box */
  from?: { x: number; y: number; r: number } | null;
  onGo: (planet: PickerPlanet, from: DOMRect | null) => void;
  onClose: () => void;
  /** the lab's slow motion (1 = real time): the ring's clock runs this much slower, to look at a move frame by frame */
  timeScale?: number;
}

export function PlanetPicker({ here, open, news, from, onGo, onClose, timeScale = 1 }: PlanetPickerProps) {
  const start = Math.max(0, PICKER_PLANETS.indexOf(here));
  const box = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const trail = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState(start);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  // the ring's state lives outside React: one rAF loop writes the transforms
  const st = useRef({ pos: start, vel: 0, target: start, down: false, pos0: start, x0: 0, y0: 0, moved: 0, samples: [] as [number, number][], intro: 0, out: 0, t: 0, last: 0, near: start, raf: 0, reduced: false, id: -1 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bu = useUiScale();
  const geo = useMemo(() => {
    if (!size) return null;
    const { W, H } = size;
    // the words under the ring (name, what, reason, button, dots) need about this much; the hint line sits under them
    const info = 215 * bu;
    const avail = Math.max(200, H - info - 40);
    const D = Math.round(Math.min(W * 0.66, avail * 0.78, 460));
    return { W, H, D, spacing: Math.min(D * 0.95, W * 0.46), cx: W / 2, cy: Math.round(avail / 2 + 8) };
  }, [size, bu]);

  // the brush streaks' sprites, tinted once per planet colour (white-on-clear WebP → a small canvas)
  const tints = useRef(new Map<string, HTMLCanvasElement>());
  const sprites = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    sprites.current = NAMES.map((n) => {
      const im = new Image();
      im.src = spriteUrl(n);
      return im;
    });
  }, []);
  const tinted = useCallback((k: number, colour: string): HTMLCanvasElement | null => {
    const key = `${k}${colour}`;
    const had = tints.current.get(key);
    if (had) return had;
    const im = sprites.current[k];
    if (!im?.complete || !im.naturalWidth) return null;
    const c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = colour;
    g.fillRect(0, 0, c.width, c.height);
    tints.current.set(key, c);
    return c;
  }, []);

  // the loop: spring / float / intro / trail — runs only while the picker is mounted (= open)
  useEffect(() => {
    if (!geo) return;
    const s = st.current;
    s.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const cv = trail.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bandH = Math.round(geo.D * 1.05);
    if (cv) {
      cv.width = Math.round(geo.W * dpr);
      cv.height = Math.round(bandH * dpr);
    }
    const g = cv?.getContext('2d') ?? null;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let carry = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, s.last ? (now - s.last) / 1000 : 1 / 60) * timeScale;
      s.last = now;
      s.t += dt;
      const before = s.pos;
      if (!s.down) {
        if (s.reduced) {
          s.pos = s.target;
          s.vel = 0;
        } else if (!atRest(s.pos, s.vel, s.target)) {
          const n = springStep(s.pos, s.vel, s.target, dt);
          s.pos = n.x;
          s.vel = n.v;
        } else {
          s.pos = s.target;
          s.vel = 0;
        }
      }
      s.intro = Math.min(1, s.intro + dt / (s.reduced ? 0.01 : 0.46));
      if (s.out > 0) s.out = Math.min(1, s.out + dt / 0.2);
      // a planet passed the centre: the tick
      const near = Math.round(s.pos);
      if (near !== s.near) {
        s.near = near;
        setSel(wrapIndex(near, N));
        if (s.intro >= 1) {
          playSe('tap');
          haptic('tap');
        }
      }
      // the planets
      const e = backOut(s.intro) * (1 - ease(s.out));
      const fade = Math.min(1, s.intro * 1.6) * (1 - s.out);
      for (let i = 0; i < N; i++) {
        const el = items.current[i];
        if (!el) continue;
        const o = ringOffset(i, s.pos, N);
        const sl = slotOf(o, geo.spacing);
        if (!sl.shown) {
          if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
          continue;
        }
        const centre = Math.max(0, 1 - Math.abs(o));
        // the centred planet floats and sways a little (a slow breath; not while the finger holds it)
        const idle = s.reduced ? 0 : centre * (s.down ? 0.35 : 1);
        const fy = Math.sin(s.t * 0.9 + i) * geo.D * 0.014 * idle;
        const rot = Math.sin(s.t * 0.55 + i * 1.7) * 2.2 * idle + o * -3;
        let x = geo.cx + sl.x;
        let y = geo.cy + sl.y + fy;
        let sc = sl.scale;
        let op = sl.opacity * fade;
        if (from && i === start) {
          // it grows out of the sky's painted planet and comes forward
          x = from.x + (x - from.x) * e;
          y = from.y + (y - from.y) * e;
          sc = (from.r * 2) / geo.D + (sc - (from.r * 2) / geo.D) * e;
          op = sl.opacity * (1 - s.out);
        } else {
          // the others slide in from outside the ring
          x = geo.cx + sl.x * (1 + (1 - e) * 0.5);
          sc *= 0.86 + 0.14 * e;
        }
        el.style.visibility = 'visible';
        el.style.zIndex = String(sl.z);
        el.style.opacity = op.toFixed(3);
        el.style.transform = `translate3d(${(x - geo.D / 2).toFixed(2)}px, ${(y - geo.D / 2).toFixed(2)}px, 0) scale(${sc.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
      }
      // the ink dragged along the ring (only while it turns)
      if (g && cv && !s.reduced) {
        const speed = (s.pos - before) / dt; // planets/s, + = the ring moves left
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 2.1)})`;
        g.fillRect(0, 0, geo.W, bandH);
        g.globalCompositeOperation = 'source-over';
        const a = Math.abs(speed);
        if (a > 0.35 && s.intro >= 1 && s.out === 0) {
          carry += Math.min(5, a * 0.9) * dt * 30;
          const colour = PICKER_INK[PICKER_PLANETS[wrapIndex(near, N)]];
          while (carry >= 1) {
            carry -= 1;
            const k = Math.floor(rnd() * NAMES.length);
            const sp = tinted(k, colour);
            if (!sp) continue;
            const [sw, sh] = SPRITES[NAMES[k]];
            const w = geo.D * (0.7 + rnd() * 0.9);
            const h = (w * sh) / sw;
            const px = rnd() * geo.W;
            const py = bandH * (0.16 + rnd() * 0.68);
            g.save();
            g.translate(px, py);
            // the stroke runs the way the ring moves; a small tilt, never stretched
            g.scale(speed > 0 ? -1 : 1, 1);
            g.rotate((rnd() - 0.5) * 0.16);
            g.globalAlpha = Math.min(0.78, 0.3 + a * 0.1) * (0.6 + rnd() * 0.4);
            g.drawImage(sp, -w / 2, -h / 2, w, h);
            g.restore();
          }
        }
      }
      if (s.out >= 1) return;
      s.raf = requestAnimationFrame(frame);
    };
    s.last = 0;
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
  }, [geo, from, start, tinted, timeScale]);

  useEffect(() => {
    playSe('appear');
  }, []);

  const close = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    st.current.out = 0.0001;
    playSe('cancel');
    setTimeout(onClose, st.current.reduced ? 0 : 210);
  }, [leaving, onClose]);

  // the finger
  useEffect(() => {
    const el = box.current;
    if (!el || !geo) return;
    const s = st.current;
    const ui = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-picker-ui]');
    const down = (ev: PointerEvent) => {
      if (s.down || ui(ev.target) || (ev.pointerType === 'mouse' && ev.button !== 0) || s.out > 0) return;
      s.down = true;
      s.id = ev.pointerId;
      s.pos0 = s.pos;
      s.x0 = ev.clientX;
      s.y0 = ev.clientY;
      s.moved = 0;
      s.vel = 0;
      s.samples = [[ev.clientX, ev.timeStamp]];
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        /* still tracked on the box */
      }
    };
    const move = (ev: PointerEvent) => {
      if (!s.down || ev.pointerId !== s.id) return;
      const dx = ev.clientX - s.x0;
      s.moved = Math.max(s.moved, Math.hypot(dx, ev.clientY - s.y0));
      s.pos = dragPos(s.pos0, dx, geo.spacing);
      s.samples.push([ev.clientX, ev.timeStamp]);
      if (s.samples.length > 14) s.samples.shift();
    };
    const up = (ev: PointerEvent) => {
      if (!s.down || ev.pointerId !== s.id) return;
      s.down = false;
      if (s.moved < 10) {
        // a tap: on a neighbour → bring it to the centre; outside the planets → close
        const r = el.getBoundingClientRect();
        const x = ev.clientX - r.left;
        const y = ev.clientY - r.top;
        let hit = -1;
        let best = Infinity;
        for (let i = 0; i < N; i++) {
          const o = ringOffset(i, s.pos, N);
          const sl = slotOf(o, geo.spacing);
          if (!sl.shown) continue;
          const d = Math.hypot(x - (geo.cx + sl.x), y - (geo.cy + sl.y));
          if (d < (geo.D * sl.scale) / 2 + 8 && d < best) {
            best = d;
            hit = i;
          }
        }
        if (hit < 0) return close();
        const o = ringOffset(hit, s.pos, N);
        s.target = Math.round(s.pos + o);
        if (Math.abs(o) > 0.5) playSe('swipe');
        return;
      }
      const v = -(liftVelocity(s.samples) * 1000) / geo.spacing; // planets/s
      s.vel = Math.max(-14, Math.min(14, v));
      s.target = throwTarget(s.pos, s.vel);
      if (Math.abs(s.vel) >= RING_RULES.flick) {
        playSe('swipe');
        haptic('swipe');
      }
    };
    const cancel = (ev: PointerEvent) => {
      if (!s.down || ev.pointerId !== s.id) return;
      s.down = false;
      s.target = Math.round(s.pos);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [geo, close]);

  // the keys (a keyboard, a switch): ← → turn the ring, Esc closes
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const s = st.current;
      if (ev.key === 'ArrowRight') s.target = Math.round(s.target) + 1;
      else if (ev.key === 'ArrowLeft') s.target = Math.round(s.target) - 1;
      else if (ev.key === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);

  const planet = PICKER_PLANETS[sel];
  const isHere = planet === here;
  const locked = !open.has(planet);
  const ink = PICKER_INK[planet];
  const go = () => {
    if (isHere || locked || leaving) return;
    onGo(planet, items.current[sel]?.getBoundingClientRect() ?? null);
  };

  return (
    <BrushUi planet={planet === 'moon' ? 'moon' : planet} className="absolute inset-0" style={{ zIndex: 90 }}>
      <div
        ref={box}
        role="dialog"
        aria-label="行き先の惑星をえらぶ"
        data-testid="planet-picker"
        data-planet={planet}
        data-locked={locked ? '1' : '0'}
        style={{ position: 'absolute', inset: 0, overflow: 'hidden', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', cursor: 'grab' }}
      >
        <style>{`
@keyframes pp-dim { from { opacity: 0 } to { opacity: 1 } }
@keyframes pp-undim { from { opacity: 1 } to { opacity: 0 } }
@keyframes pp-info { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
`}</style>
        {/* the home dims a little (the painting stays readable behind) */}
        <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(10,6,24,.44) 0%, rgba(10,6,24,.56) 40%, rgba(8,5,20,.86) 64%, rgba(8,5,20,.93) 100%)', animation: `${leaving ? 'pp-undim 200ms' : 'pp-dim 260ms'} ease both` }} />
        {geo && <canvas ref={trail} aria-hidden style={{ position: 'absolute', left: 0, top: geo.cy - (geo.D * 1.05) / 2, width: geo.W, height: geo.D * 1.05, pointerEvents: 'none' }} />}
        {geo &&
          PICKER_PLANETS.map((p, i) => {
            const shut = !open.has(p);
            const img = planetPicture(p);
            const base: CSSProperties = { position: 'absolute', left: 0, top: 0, width: geo.D, height: geo.D, visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none' };
            return (
              <div
                key={p}
                ref={(el) => {
                  items.current[i] = el;
                }}
                data-testid={`picker-planet-${p}`}
                data-shut={shut ? '1' : '0'}
                style={base}
              >
                {shut ? (
                  // not opened by the story yet: the planet's shape in night ink (a mask: no filter)
                  <div aria-hidden style={{ position: 'absolute', inset: 0, transform: `scale(${GLOBE_SCALE[p]})`, background: 'linear-gradient(160deg, #4a4070, #1a1230 70%)', opacity: 0.94, WebkitMaskImage: `url(${img})`, maskImage: `url(${img})`, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" draggable={false} decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${GLOBE_SCALE[p]})` }} />
                )}
              </div>
            );
          })}
        {/* the name, the reason, the one button */}
        {geo && (
          <div data-picker-ui style={{ position: 'absolute', left: 0, right: 0, top: geo.cy + geo.D * 0.56, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'calc(8px * var(--bu, 1))', pointerEvents: 'none', opacity: leaving ? 0 : 1, transition: 'opacity 160ms' }}>
            <div key={planet} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'calc(6px * var(--bu, 1))', animation: 'pp-info 240ms cubic-bezier(.2,.8,.2,1) both' }}>
              <div style={{ position: 'relative', padding: 'calc(6px * var(--bu, 1)) calc(46px * var(--bu, 1))' }}>
                <span aria-hidden style={{ position: 'absolute', inset: '-6% -4%', background: rgba(ink, locked ? 0.25 : 0.94), WebkitMaskImage: `url(${spriteUrl('band-2')})`, maskImage: `url(${spriteUrl('band-2')})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', transform: 'rotate(-1.5deg)' }} />
                <span data-testid="picker-name" style={{ position: 'relative', fontFamily: BRUSH_FACE, fontSize: 'calc(34px * var(--bu, 1))', letterSpacing: '0.12em', lineHeight: 1.2, color: locked ? '#d8d0ea' : '#1a1026' }}>
                  {PICKER_JA[planet]}
                </span>
              </div>
              <span style={{ fontFamily: PLAIN_FACE, fontSize: 'calc(13px * var(--bu, 1))', letterSpacing: '0.14em', color: 'rgba(255,248,234,.72)' }}>{PICKER_WHAT[planet]}</span>
              <span data-testid="picker-reason" style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(18px * var(--bu, 1))', letterSpacing: '0.06em', color: '#fff8ea', textShadow: '0 1px 2px rgba(8,5,20,.9)' }}>
                {locked ? 'まだ行けない' : reasonOf(planet, news?.[planet], isHere)}
              </span>
              {locked && <span style={{ fontFamily: PLAIN_FACE, fontSize: 'calc(12px * var(--bu, 1))', color: 'rgba(255,248,234,.6)' }}>物語がすすむと、ひらくよ</span>}
            </div>
            <div style={{ height: 'calc(54px * var(--bu, 1))', display: 'flex', alignItems: 'center', pointerEvents: 'auto' }}>
              {!locked && !isHere && (
                <InkButton key={planet} variant="primary" breathe onClick={go} data-testid="picker-go" sound="confirm">
                  ここへ行く
                </InkButton>
              )}
            </div>
            {/* where the ring stands: nine ink dots */}
            <div aria-hidden style={{ display: 'flex', gap: 'calc(7px * var(--bu, 1))', alignItems: 'center' }}>
              {PICKER_PLANETS.map((p, i) => (
                <i key={p} style={{ display: 'block', width: i === sel ? 'calc(9px * var(--bu, 1))' : 'calc(5px * var(--bu, 1))', height: i === sel ? 'calc(9px * var(--bu, 1))' : 'calc(5px * var(--bu, 1))', borderRadius: 9, background: i === sel ? PICKER_INK[p] : open.has(p) ? 'rgba(255,248,234,.5)' : 'rgba(255,248,234,.18)', transition: 'width 160ms, height 160ms, background 160ms' }} />
              ))}
            </div>
          </div>
        )}
        <div data-picker-ui style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)', textAlign: 'center', fontFamily: PLAIN_FACE, fontSize: 'calc(12px * var(--bu, 1))', letterSpacing: '0.1em', color: 'rgba(255,248,234,.55)', pointerEvents: 'none', opacity: leaving ? 0 : 1 }}>
          よこにスワイプ ・ そとをタップでとじる
        </div>
      </div>
    </BrushUi>
  );
}

/** 0 → 1 with a small overshoot near the end (the planet arrives, then settles) */
function backOut(t: number): number {
  const c = 1.4;
  const u = Math.max(0, Math.min(1, t)) - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
