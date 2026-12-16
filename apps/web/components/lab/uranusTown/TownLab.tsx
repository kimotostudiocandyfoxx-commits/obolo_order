'use client';

import type { GoodsKind } from '@obolo/shared';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrushUi, InkButton, InkTransition, playSe } from '@/components/brushui';
import { GoodsMock } from '@/components/planetTemplate/five/GoodsMock';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import type { RigDef } from '@/lib/rig/rig';
import { ROBE_COLOURS } from '@/lib/rig/gl';
import { TownCanvas } from './TownCanvas';
import { readLens } from '@/lib/trip3d/lens';
import { shopByKey } from './townWorld';
import { HOME, along, identityOf, right, setLens, walkable, type Quality, type TownLayout, type TownScene } from './townScene';

// the shop's 3D showcase loads only when you first take a work from a shelf
const Showcase = dynamic(() => import('./Showcase'), { ssr: false });

/**
 * /lab/uranus-town (client 2026-12-14: 天王星は自由に歩いてショッピングしている気分に; design/spec/uranus-town.md).
 * A sky town (townScene.ts): press and hold anywhere → your figure walks toward the finger (the further from them, the
 * faster; drag to steer; let go → they ease to a stop and face where they went). Quick taps are for things: a shop front
 * → walk to its door and go in; on a shelf inside → take the work in your hands. Inside a shop the maker's mini keeps the
 * counter; 〔お店を出る〕 takes you back out to the street.
 * v2 (2026-12-16): the town stands on a small planet (the ground falls away; only the nearest shops are above the
 * horizon), the shops are 3D, you walk as a 3D figure; inside a shop you are the 2D rig figure (front, with your face)
 * and a work you take from a shelf turns in a 3D showcase.
 * ?q=lo lighter tier; ?robe=teal your robe; ?lens=0..1 how strongly the ground curves (shared trip parameter); ?debug=1 frame-time readout; ?manual=1 window.__ut for the recorder.
 */
const BASE = '/lab/uranus-town';
const RIG = '/rig/member-43';
const SLOT_W = 220;
const SLOT_H = 440;
/** hold: a press longer than this (ms) or moved further than MOVE px walks; shorter is a tap */
const HOLD_MS = 150;
const MOVE = 12;
/** the finger's distance from the walker (px): no walking inside DEAD, full speed from FULL */
const DEAD = 30;
const FULL = 170;
const SPEED_MIN = 0.75;
const SPEED_MAX = 2.7;

type Item = { id: string; title: string; kind: GoodsKind; art: string };
export type Shop = { id: string; name: string; maker: string; keeper: string; items: Item[] };

const art = (c: string) => `/planets/cast/${c}/art.webp`;
const SHOPS: Shop[] = [
  { id: 's1', name: 'みおのアトリエ', maker: 'みお', keeper: '/ac/sample/uranus/p1.webp', items: [
    { id: 'a1', title: '夕やけのトート', kind: 'トート', art: art('mikie') },
    { id: 'a2', title: 'ほしぞらTシャツ', kind: 'Tシャツ', art: art('sister') },
    { id: 'a3', title: 'ねこの缶バッジ', kind: '缶バッジ', art: art('hipokin') },
    { id: 'a4', title: 'くじらのマグ', kind: 'マグカップ', art: art('kani') },
    { id: 'a5', title: 'ゆめのステッカー', kind: 'ステッカー', art: art('uni') },
    { id: 'a6', title: 'ちいさなアクスタ', kind: 'アクスタ', art: art('gari') },
    { id: 'a7', title: '月のトート', kind: 'トート', art: art('brother') },
    { id: 'a8', title: '雲のマグ', kind: 'マグカップ', art: art('ika') },
  ] },
  { id: 's2', name: 'そうたの雑貨店', maker: 'そうた', keeper: '/ac/sample/uranus/p2.webp', items: [] },
  { id: 's3', name: 'あやのうつわ屋', maker: 'あや', keeper: '/ac/sample/uranus/p3.webp', items: [] },
  { id: 's4', name: 'るいのおもちゃ屋', maker: 'るい', keeper: '/ac/sample/uranus/p4.webp', items: [] },
  { id: 's5', name: 'まゆみのギャラリー', maker: 'まゆみ', keeper: '/ac/sample/uranus/p5.webp', items: [] },
  { id: 's6', name: 'けんとのセレクト', maker: 'けんと', keeper: '/ac/sample/uranus/p6.webp', items: [] },
];
// the other shops show the same template filled with their own works (the prototype reuses the cast's arts)
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const KINDS: GoodsKind[] = ['トート', 'Tシャツ', 'マグカップ', '缶バッジ', 'ステッカー', 'アクスタ'];
SHOPS.slice(1).forEach((s, si) => {
  s.items = Array.from({ length: 8 }, (_, k) => {
    const kind = KINDS[(k + si) % KINDS.length];
    return { id: `${s.id}-${k}`, title: `${s.maker}の${kind}`, kind, art: art(CASTS[(k * 5 + si * 3) % CASTS.length]) };
  });
});

type Interior = { src: string; aspect: number; slots: { x: number; y: number; w: number }[]; keeper: { x: number; y: number; h: number }; counter?: [number, number, number, number] };
type Lay = TownLayout & { interior: Interior };

export function TownLab() {
  const [q] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()));
  // the shared trip lens (lib/trip3d/lens.ts): ?lens=0..1, set before the canvas builds the planet
  useState(() => setLens(readLens(typeof window !== 'undefined' ? window.location.search : '')));
  const host = useRef<HTMLDivElement>(null);
  const ringRef = useRef<SVGSVGElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const tagRef = useRef<HTMLButtonElement>(null);
  const [info, setInfo] = useState('');
  const [fps, setFps] = useState(0);
  const [lay, setLay] = useState<Lay | null>(null);
  const [stage, setStage] = useState<{ lay: Lay; walker: HTMLCanvasElement } | null>(null);
  const robeC = ROBE_COLOURS[q.get('robe') ?? 'teal'] ?? null;
  const debug = q.get('debug') === '1';
  const [perf, setPerf] = useState('');
  const inShopRef = useRef(false);
  const ready = useRef<(sc: TownScene) => void>(() => {});
  // stable, so the canvas (memo) is not re-rendered by this component's own state (the info line, the name tag)
  const onReady = useCallback((sc: TownScene) => ready.current(sc), []);
  const quality: Quality = q.get('q') === 'lo' ? 'lo' : 'hi';
  const manual = q.get('manual') === '1';
  const [inShop, setInShop] = useState<number | null>(null);
  const [sweep, setSweep] = useState(0);
  const [near, setNear] = useState<number | null>(null);
  const [held, setHeld] = useState<Item | null>(null);
  const [greet, setGreet] = useState(false);
  const greetRef = useRef(false);
  greetRef.current = greet;
  const [toast, setToast] = useState('');
  const [far, setFar] = useState(false);
  const arrowRef = useRef<HTMLSpanElement>(null);
  const farTxt = useRef<HTMLSpanElement>(null);
  const [hint, setHint] = useState(true);
  const api = useRef<{ goShop: (i: number) => void; exit: () => void; pause: (on: boolean) => void; home: () => void }>({ goShop: () => {}, exit: () => {}, pause: () => {}, home: () => {} });
  const pending = useRef<null | (() => void)>(null);

  useEffect(() => {
    let stop = false;
    let raf = 0;
    let dispose = () => {};
    const el = host.current;
    if (!el) return;
    (async () => {
      const { RigRenderer } = await import('@/lib/rig/gl');
      const L = (await (await fetch(`${BASE}/layout.json`)).json()) as Lay;
      const def = (await (await fetch(`${RIG}/rig.json`)).json()) as RigDef;
      if (stop) return;
      setLay(L);
      const walker = document.createElement('canvas');
      walker.width = SLOT_W;
      walker.height = SLOT_H;
      const rig = new RigRenderer(walker, def, RIG);
      // the 2D figure (for the shop's inside) loads in the background once the town is up
      let rigOk = false;
      // the town's canvas (React Three Fiber) mounts now; it hands back the scene once every picture is loaded
      const sc = await new Promise<TownScene>((res) => {
        ready.current = res;
        setStage({ lay: L, walker });
      });
      if (stop) return;
      void rig.load().then(() => void (rigOk = true));
      const robe = ROBE_COLOURS[q.get('robe') ?? 'teal'] ?? undefined;

      // the walker
      let x = HOME[0];
      let z = HOME[1];
      let vx = 0;
      let vz = 0;
      /** the heading (the STREETS angle: 0 = −z), kept when standing */
      let yaw = 0;
      let stepPh = 0;
      let paused = false;
      /** the walk to a shop door (a tap on its front), then in */
      let goto: { x: number; z: number; shop: number; best?: number; since?: number } | null = null;

      // the finger: press-and-hold walks toward it; a quick tap is for things
      let press: { id: number; x: number; y: number; t: number; hold: boolean } | null = null;
      let finger: [number, number] | null = null;
      const local = (e: PointerEvent): [number, number] => {
        const r = el.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };
      const onDown = (e: PointerEvent) => {
        if (paused || (e.target as HTMLElement)?.closest('button,[role=dialog]')) return;
        const [px, py] = local(e);
        press = { id: e.pointerId, x: px, y: py, t: performance.now(), hold: false };
        finger = [px, py];
      };
      const onMove = (e: PointerEvent) => {
        if (!press || e.pointerId !== press.id) return;
        finger = local(e);
        if (!press.hold && Math.hypot(finger[0] - press.x, finger[1] - press.y) > MOVE) press.hold = true;
      };
      const onUp = (e: PointerEvent) => {
        if (!press || e.pointerId !== press.id) return;
        const p = press;
        press = null;
        finger = null;
        if (p.hold) return;
        // a tap: a shop front → walk to its door and go in
        const [px, py] = local(e);
        const s = sc.pickShop(px, py);
        if (s != null) goShop(s);
      };
      el.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);

      const goShop = (i: number) => {
        const d = sc.door(i);
        goto = { x: d.x, z: d.z, shop: i };
        playSe('tap');
      };
      const enter = (i: number) => {
        paused = true;
        vx = vz = 0;
        pending.current = () => {
          sc.hold(true);
          inShopRef.current = true;
          setInShop(i);
          setGreet(true);
          window.setTimeout(() => setGreet(false), 3200);
        };
        setSweep(Date.now());
      };
      const exit = () => {
        pending.current = () => {
          setInShop(null);
          setHeld(null);
          paused = false;
          inShopRef.current = false;
          sc.hold(false);
          // back out on the street, facing on the way the camera looks
          yaw = sc.camYaw();
        };
        setSweep(Date.now());
      };
      const home = () => {
        goto = null;
        pending.current = () => {
          x = HOME[0];
          z = HOME[1];
          vx = vz = 0;
          yaw = 0;
        };
        setSweep(Date.now());
      };
      api.current = { goShop, exit, pause: (on) => (paused = on), home };
      let lastFar = false;

      setInfo(sc.info());
      let lastNear: number | null = null;
      const frame = (t: number, dt: number) => {
        // where to: the held finger, a tapped shop's door, or nowhere (ease to a stop)
        let tx = 0;
        let tz = 0;
        let want = 0;
        const ws = sc.screen(x, 0.75, z);
        if (!paused && press && (press.hold || performance.now() - press.t > HOLD_MS) && finger) {
          press.hold = true;
          goto = null;
          const dpx = finger[0] - ws[0];
          const dpy = finger[1] - ws[1];
          const dist = Math.hypot(dpx, dpy);
          if (dist > DEAD) {
            const g = sc.ground(finger[0], finger[1]);
            let gx = g ? g[0] - x : dpx;
            let gz = g ? g[1] - z : dpy;
            // a finger above the horizon (the planet's rim): walk the screen's way, turned into the camera's frame
            if (!g || Math.hypot(gx, gz) > 60) {
              const [fx, fz] = along(sc.camYaw());
              const [rx, rz] = right(sc.camYaw());
              gx = rx * dpx - fx * dpy * 1.6;
              gz = rz * dpx - fz * dpy * 1.6;
            }
            const n = Math.hypot(gx, gz) || 1;
            tx = gx / n;
            tz = gz / n;
            want = SPEED_MIN + (SPEED_MAX - SPEED_MIN) * Math.min(1, (dist - DEAD) / (FULL - DEAD));
          }
          if (hint) setHint(false);
        } else if (!paused && goto) {
          const gx = goto.x - x;
          const gz = goto.z - z;
          const n = Math.hypot(gx, gz);
          // there (or as near as the ground lets you: no progress for a moment)
          if (goto.best == null || n < goto.best - 0.01) {
            goto.best = n;
            goto.since = t;
          }
          if (n < 0.22 || (n < 1.2 && t - (goto.since ?? t) > 0.4)) {
            const s = goto.shop;
            goto = null;
            enter(s);
          } else {
            tx = gx / n;
            tz = gz / n;
            want = Math.min(2.2, 0.6 + n * 1.4);
          }
        }
        const k = 1 - Math.exp(-dt * (want > 0 ? 7 : 4.5));
        vx += (tx * want - vx) * k;
        vz += (tz * want - vz) * k;
        const sp = Math.hypot(vx, vz);
        if (sp > 0.002) {
          const [nx, nz] = walkable(x, z, x + vx * dt, z + vz * dt);
          x = nx;
          z = nz;
        }
        stepPh += (sp / 1.4) * dt * 1.9;
        // the 3D figure turns to the way they go (smoothed in the scene); standing, they keep their last heading
        if (sp > 0.12) yaw = Math.atan2(vx, -vz);
        if (inShopRef.current) {
          if (!rigOk) return;
          // inside: you are the 2D rig figure, front, with your face (talking with the keeper while they greet)
          rig.render([{ view: 'front', clip: greetRef.current ? 'talk' : 'idle', x: SLOT_W / 2, y: SLOT_H * 0.985, height: SLOT_H * 0.95, seed: 3, ink: false, robe: robe ?? undefined }], t, 1);
          return;
        }
        const gs = goto ? shopByKey(goto.shop) : null;
        sc.draw(t, x, z, stepPh % 1, yaw, sp, goto ? (gs && Math.hypot(goto.x - x, goto.z - z) < 5 ? -gs.yaw : yaw) : null);

        // the finger's ink ring and the faint stroke from the walker toward it
        const ring = ringRef.current;
        const line = lineRef.current;
        if (ring && line) {
          if (press && press.hold && finger) {
            ring.style.opacity = '1';
            ring.style.transform = `translate(${finger[0] - 36}px, ${finger[1] - 36}px)`;
            const ws2 = sc.screen(x, 0.75, z);
            const mx = (ws2[0] + finger[0]) / 2;
            const my = (ws2[1] + finger[1]) / 2 - 14;
            line.setAttribute('d', `M${ws2[0]},${ws2[1]} Q${mx},${my} ${finger[0]},${finger[1]}`);
            line.style.opacity = Math.hypot(finger[0] - ws2[0], finger[1] - ws2[1]) > DEAD ? '0.5' : '0';
          } else {
            ring.style.opacity = '0';
            line.style.opacity = '0';
          }
        }
        // far from the home plaza: a way back, with an arrow that points the way (in the camera's frame)
        const hdx = HOME[0] - x;
        const hdz = HOME[1] - z;
        const hd = Math.hypot(hdx, hdz);
        const isFar = hd > 24;
        if (isFar !== lastFar) {
          lastFar = isFar;
          setFar(isFar);
        }
        if (isFar) {
          const [fx, fz] = along(sc.camYaw());
          const [rx, rz] = right(sc.camYaw());
          if (arrowRef.current) arrowRef.current.style.transform = `rotate(${Math.atan2(hdx * rx + hdz * rz, hdx * fx + hdz * fz)}rad)`;
          if (farTxt.current) farTxt.current.textContent = `${Math.round(hd)}`;
        }
        // the shop you're beside: its name tag over the door
        const nearI: number | null = sc.nearDoor(3.2);
        if (nearI !== lastNear) {
          lastNear = nearI;
          setNear(nearI);
        }
        const tag = tagRef.current;
        if (tag && nearI != null) {
          const d = sc.door(nearI);
          const [sx2, sy2] = sc.screen(d.x, 3.4, d.z);
          tag.style.transform = `translate(${Math.max(110, Math.min(el.clientWidth - 110, sx2))}px, ${Math.max(70, sy2)}px) translate(-50%, -50%)`;
        }
      };
      const t0 = performance.now();
      let last = t0;
      let frames = 0;
      let acc = 0;
      let worst = 0;
      let work = 0;
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        frames++;
        const gap = now - last;
        const dt = Math.min(0.05, gap / 1000);
        acc += gap;
        if (frames > 1) worst = Math.max(worst, gap);
        last = now;
        if (acc > 1000) {
          const f = (frames * 1000) / acc;
          setFps(Math.round(f));
          setInfo(sc.info());
          if (debug) setPerf(`${f.toFixed(0)} fps · avg ${(acc / frames).toFixed(1)} ms · worst ${worst.toFixed(1)} ms · js ${(work / frames).toFixed(1)} ms\n${sc.info()}`);
          frames = 0;
          acc = 0;
          worst = 0;
          work = 0;
        }
        frame((now - t0) / 1000, dt);
        work += performance.now() - now;
        raf = requestAnimationFrame(tick);
      };
      // the recorder: exact frames, a scripted finger
      (window as unknown as { __ut?: object }).__ut = {
        ready: true,
        frame: (t: number, dt = 1 / 30) => frame(t, dt),
        hold: (fx: number, fy: number) => {
          press = { id: -1, x: fx, y: fy, t: -1e9, hold: true };
          finger = [fx, fy];
        },
        release: () => {
          press = null;
          finger = null;
        },
        shop: (i: number) => goShop(i),
        enterNow: (i: number) => {
          paused = true;
          sc.hold(true);
          inShopRef.current = true;
          setInShop(i);
          setGreet(true);
        },
        exitNow: () => {
          setInShop(null);
          setHeld(null);
          paused = false;
          inShopRef.current = false;
          sc.hold(false);
        },
        walker: () => ({ x, z, yaw }),
        camYaw: () => sc.camYaw(),
        pick: (sx: number, sy: number) => sc.pickShop(sx, sy),
        place: (nx: number, nz: number) => {
          x = nx;
          z = nz;
        },
        screenOf: (wx: number, wy: number, wz: number) => sc.screen(wx, wy, wz),
        door: (i: number) => sc.door(i),
        info: () => sc.info(),
      };
      if (!manual) raf = requestAnimationFrame(tick);
      else frame(0, 0);
      const prev = dispose;
      dispose = () => {
        prev();
        el.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
    })().catch((e) => setInfo(`error: ${String(e)}`));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const say = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 1600);
  };
  const shop = inShop != null ? SHOPS[identityOf(inShop, SHOPS.length)] : null;

  return (
    <BrushUi planet="uranus" className="relative h-svh overflow-hidden select-none" style={{ background: '#f3e6d6' }}>
      <main className="absolute inset-0" data-testid="utown-lab">
        <div ref={host} className="absolute inset-0" data-testid="utown" style={{ touchAction: 'none' }}>
          {stage ? <TownCanvas lay={stage.lay} base={BASE} robe={robeC} quality={quality} adapt={!manual} onReady={onReady} /> : null}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'url(/lab/uranus-walk3d/grain.png)', backgroundSize: '256px', mixBlendMode: 'soft-light', opacity: 0.35 }} />
        {/* the finger's ink ring and the stroke toward it (moved per frame, no re-render) */}
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ overflow: 'visible' }}>
          <path ref={lineRef} d="" fill="none" stroke="#5a3360" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 9" style={{ opacity: 0, transition: 'opacity .2s' }} />
        </svg>
        <svg ref={ringRef} aria-hidden width={72} height={72} viewBox="0 0 72 72" className="pointer-events-none absolute left-0 top-0" style={{ opacity: 0, transition: 'opacity .15s' }}>
          <path d="M36 9 C52 8 64 20 63 36 C62 53 50 64 35 63 C19 62 9 51 9 36 C9 22 20 10 34 9" fill="none" stroke="#5a3360" strokeWidth={4.5} strokeLinecap="round" opacity={0.75} />
          <path d="M37 15 C49 15 57 24 57 36" fill="none" stroke="#d6a85c" strokeWidth={3} strokeLinecap="round" opacity={0.85} />
        </svg>
        {near != null && inShop == null ? (
          <button
            ref={tagRef}
            type="button"
            onClick={() => api.current.goShop(near)}
            className="absolute left-0 top-0 text-center"
            style={{ fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.9)', borderRadius: 14, padding: '6px 14px 5px', boxShadow: '0 3px 10px rgba(80,40,70,.18)', width: 'max-content', maxWidth: 220 }}
            data-testid="utown-tag"
          >
            <div style={{ fontSize: 'calc(15px * var(--bu, 1))', lineHeight: 1.2 }}>{SHOPS[identityOf(near, SHOPS.length)].name}</div>
            <div style={{ fontSize: 'calc(11px * var(--bu, 1))', opacity: 0.8 }}>タップでお店に入る</div>
          </button>
        ) : null}
        {far && inShop == null ? (
          <button
            type="button"
            onClick={() => api.current.home()}
            className="absolute left-3 flex items-center gap-2"
            style={{ bottom: 'max(56px, calc(env(safe-area-inset-bottom) + 44px))', fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.92)', borderRadius: 999, padding: '7px 14px 6px 10px', boxShadow: '0 3px 10px rgba(80,40,70,.2)', fontSize: 'calc(13px * var(--bu, 1))' }}
            data-testid="utown-home"
          >
            <span ref={arrowRef} style={{ display: 'inline-block', width: 22, height: 22 }}>
              <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden>
                <path d="M11 2 C13 6 16 9 19 11 C15 11 13 11 12.4 12 L12.4 20 L9.6 20 L9.6 12 C9 11 7 11 3 11 C6 9 9 6 11 2Z" fill="#5a3360" />
              </svg>
            </span>
            広場へもどる
            <span ref={farTxt} style={{ opacity: 0.6, fontSize: '0.85em' }} />
          </button>
        ) : null}
        {inShop == null ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 text-center" style={{ fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec', opacity: hint ? 1 : 0.7 }}>
            {hint ? '画面を長押し：その方へ歩く ・ お店をタップ：入る' : 'お店をタップで入る'}
          </div>
        ) : null}
        {shop && lay && stage ? <ShopInside lay={lay.interior} shop={shop} greet={greet} held={held} setHeld={setHeld} say={say} onExit={() => api.current.exit()} me={stage.walker} /> : null}
        <InkTransition
          run={sweep}
          planet="uranus"
          onCovered={() => {
            pending.current?.();
            pending.current = null;
          }}
        />
        {toast ? (
          <div className="pointer-events-none absolute bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-full px-4 py-2" style={{ background: 'rgba(59,33,64,.75)', color: '#fff4e2', fontFamily: BRUSH_FACE }}>
            {toast}
          </div>
        ) : null}
        <div className="pointer-events-none absolute left-2 top-2 z-[80] font-mono text-[10px] text-black/50" style={{ display: debug ? undefined : 'none' }} data-testid="utown-info">
          {info} · {fps} fps
        </div>
        {debug ? (
          <div className="pointer-events-none absolute right-2 z-[90] rounded px-2 py-1 font-mono text-[11px]" style={{ top: 'max(8px, env(safe-area-inset-top))', background: 'rgba(20,12,24,.72)', color: '#e8ffe0', whiteSpace: 'pre-line', maxWidth: 260 }} data-testid="utown-perf">
            {perf || '…'}
          </div>
        ) : null}
      </main>
    </BrushUi>
  );
}

/** inside a shop: the painted room (one template), the maker's works on its shelves, the maker's mini at the counter */
function ShopInside({ lay, shop, greet, held, setHeld, say, onExit, me }: { lay: Interior; shop: Shop; greet: boolean; held: Item | null; setHeld: (i: Item | null) => void; say: (m: string) => void; onExit: () => void; me: HTMLCanvasElement }) {
  const box = useRef<HTMLDivElement>(null);
  const meBox = useRef<HTMLDivElement>(null);
  // you, in front of the counter: the rig canvas the town's loop draws into while you are inside
  useEffect(() => {
    const el = meBox.current;
    if (!el) return;
    me.style.width = '100%';
    me.style.height = '100%';
    me.style.display = 'block';
    el.appendChild(me);
    return () => void (me.parentElement === el && el.removeChild(me));
  }, [me]);
  const [size, setSize] = useState<{ W: number; H: number }>({ W: 390, H: 844 });
  const [from, setFrom] = useState<{ x: number; y: number; w: number } | null>(null);
  const [up, setUp] = useState(false);
  const [hearts, setHearts] = useState<Record<string, number>>({});
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const f = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the room is shown full height (cropped at the sides on a phone; on a wide screen, a soft copy fills the sides)
  const rh = size.H;
  const rw = rh * lay.aspect;
  const left = (size.W - rw) / 2;
  const at = (fx: number, fy: number) => [left + fx * rw, fy * rh] as const;
  const [kx, ky] = at(lay.keeper.x, lay.keeper.y);
  const pick = (it: Item, sx: number, sy: number, sw: number) => {
    playSe('appear');
    setFrom({ x: sx, y: sy, w: sw });
    setHeld(it);
    setUp(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setUp(true)));
  };
  const put = () => {
    setUp(false);
    window.setTimeout(() => setHeld(null), 260);
  };
  const showW = Math.round(Math.min(size.W * 0.92, size.H * 0.56, 460));
  return (
    <div ref={box} className="absolute inset-0 z-[40] overflow-hidden" style={{ background: '#e9d6c0' }} data-testid="utown-shop">
      <img src={`${BASE}/${lay.src}`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ filter: 'blur(18px) brightness(1.04)', transform: 'scale(1.1)' }} />
      <img src={`${BASE}/${lay.src}`} alt="" className="absolute top-0" style={{ left, width: rw, height: rh, maxWidth: 'none' }} />
      {/* the maker's mini at the counter, waving */}
      <img src={shop.keeper} alt="" className="absolute" style={{ left: kx, top: ky, height: lay.keeper.h * rh, maxWidth: 'none', transform: 'translate(-50%, -100%)', transformOrigin: '50% 100%', animation: 'utKeep 1.1s ease-in-out infinite alternate' }} />
      {/* the counter's front, drawn over the keeper so they stand behind it */}
      {lay.counter ? (
        <img
          src={`${BASE}/${lay.src}`}
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-0"
          style={{ left, width: rw, height: rh, maxWidth: 'none', clipPath: `inset(${lay.counter[1] * 100}% ${(1 - lay.counter[2]) * 100}% ${(1 - lay.counter[3]) * 100}% ${lay.counter[0] * 100}%)` }}
        />
      ) : null}
      <div ref={meBox} aria-hidden className="pointer-events-none absolute z-[42]" style={{ opacity: held ? 0 : 1, transition: 'opacity .25s', left: Math.max(8, size.W * 0.5 - Math.min(size.H * 0.5, 300) * 0.5 * (SLOT_W / SLOT_H) - size.W * 0.18), bottom: -Math.min(size.H * 0.5, 300) * 0.06, height: Math.min(size.H * 0.5, 300), width: Math.min(size.H * 0.5, 300) * (SLOT_W / SLOT_H) }} data-testid="utown-me" />
      {greet && !held ? (
        <div className="absolute z-[41]" style={{ left: Math.min(size.W - 120, Math.max(120, kx - 40)), top: ky - lay.keeper.h * rh - 8, transform: 'translate(-50%, -100%)', fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.95)', borderRadius: 16, padding: '8px 14px', boxShadow: '0 3px 10px rgba(80,40,70,.2)', width: 'max-content', maxWidth: 230, fontSize: 'calc(14px * var(--bu, 1))' }}>
          いらっしゃいませ！ゆっくり見ていってね
        </div>
      ) : null}
      {/* the works on the shelves */}
      {lay.slots.map((s, i) => {
        const it = shop.items[i % shop.items.length];
        const [sx, sy] = at(s.x, s.y);
        const w = s.w * rw;
        const off = held?.id === it.id;
        return (
          <button
            key={i}
            type="button"
            className="absolute"
            style={{ left: sx, top: sy, transform: 'translate(-50%, -100%)', opacity: off ? 0 : 1, transition: 'opacity .2s' }}
            onClick={(e) => {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const b = box.current!.getBoundingClientRect();
              pick(it, r.left - b.left + r.width / 2, r.top - b.top + r.height / 2, w);
            }}
            aria-label={it.title}
            data-testid="utown-item"
          >
            <GoodsMock kind={it.kind} art={it.art} width={w} />
          </button>
        );
      })}
      {/* the work in your hands: it floats up from its shelf, turns a little, shows big */}
      {held && from ? (
        <div className="absolute inset-0 z-[45]" role="dialog" onClick={put} style={{ background: up ? 'rgba(40,24,48,.35)' : 'rgba(40,24,48,0)', transition: 'background .35s' }}>
          {/* the showcase: the work in 3D (drag to turn, pinch to come closer); a tap outside puts it back */}
          <div
            className="absolute"
            onClick={(e) => e.stopPropagation()}
            style={{
              left: up ? size.W / 2 : from.x,
              top: up ? size.H * 0.4 : from.y,
              transform: `translate(-50%, -50%) scale(${up ? 1 : from.w / showW})`,
              transition: 'left .4s cubic-bezier(.2,.9,.3,1.1), top .4s cubic-bezier(.2,.9,.3,1.1), transform .4s cubic-bezier(.2,.9,.3,1.1)',
            }}
          >
            <div className="absolute inset-[6%] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(255,246,230,.9), rgba(255,246,230,0))' }} />
            <Showcase key={held.id} kind={held.kind} art={held.art} size={showW} />
            <div className="pointer-events-none absolute inset-x-0 -bottom-1 text-center" style={{ fontFamily: BRUSH_FACE, color: '#fff4e2', fontSize: 'calc(12px * var(--bu, 1))', opacity: 0.9 }}>
              ドラッグでまわす ・ ピンチで近づく
            </div>
          </div>
          <div
            className="absolute inset-x-4 text-center"
            style={{ bottom: 'max(20px, env(safe-area-inset-bottom))', opacity: up ? 1 : 0, transform: `translateY(${up ? 0 : 20}px)`, transition: 'opacity .3s .2s, transform .3s .2s' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 rounded-2xl px-4 py-3" style={{ background: 'rgba(255,248,236,.94)', color: '#3b2140', fontFamily: BRUSH_FACE, maxWidth: 360 }}>
              <div style={{ fontSize: 'calc(19px * var(--bu, 1))' }}>{held.title}</div>
              <div style={{ fontSize: 'calc(12px * var(--bu, 1))', opacity: 0.75 }}>{shop.maker} ・ {held.kind}</div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <InkButton size="sm" variant="secondary" onClick={() => say(`${shop.maker}のページへ`)}>
                作った人
              </InkButton>
              <InkButton size="sm" variant="secondary" onClick={() => { say('あとで見るに入れたよ'); put(); }}>
                あとで見る
              </InkButton>
              <InkButton size="sm" onClick={() => { setHearts((h) => ({ ...h, [held.id]: (h[held.id] ?? 0) + 1 })); say('応援したよ'); }}>
                応援 {hearts[held.id] ? `×${hearts[held.id]}` : ''}
              </InkButton>
              <InkButton size="sm" variant="quiet" onClick={() => say('マナで手に入れるのは、じゅんびちゅう')}>
                手に入れる
              </InkButton>
            </div>
          </div>
        </div>
      ) : null}
      <div className="absolute left-3 z-[46]" style={{ top: 'max(12px, env(safe-area-inset-top))' }}>
        <InkButton size="sm" variant="secondary" sound="cancel" onClick={onExit}>
          お店を出る
        </InkButton>
      </div>
      <div className="pointer-events-none absolute inset-x-0 z-[44] text-center" style={{ top: 'calc(max(12px, env(safe-area-inset-top)) + 52px)', fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec', fontSize: 'calc(16px * var(--bu, 1))' }}>
        {shop.name}
      </div>
      {!held ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[44] text-center" style={{ fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec' }}>
          棚の作品をタップで手に取る
        </div>
      ) : null}
      <style>{`@keyframes utKeep{from{transform:translate(-50%,-100%) rotate(-3deg)}to{transform:translate(-50%,-100%) rotate(3deg) translateY(-2px)}}@keyframes utFloat{from{margin-top:0}to{margin-top:-8px}}`}</style>
    </div>
  );
}
