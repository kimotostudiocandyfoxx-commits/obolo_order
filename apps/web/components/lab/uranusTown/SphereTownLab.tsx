'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrushUi, InkButton, InkTransition, playSe } from '@/components/brushui';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import type { RigDef } from '@/lib/rig/rig';
import { ROBE_COLOURS } from '@/lib/rig/gl';
import { angleBetween, type Frame } from '@/lib/trip3d/world/sphere';
import { buildTown, nearDoor, TOWN_R } from '@/lib/trip3d/world/sphereTown';
import { TownWalker } from '@/lib/trip3d/world/townWalk';
import { ShopInside } from './ShopInside';
import { BASE, SHOPS, SLOT_H, SLOT_W, type Lay } from './shopData';
import { TownScene } from './sphere/townScene';

/**
 * /lab/uranus-town — the Uranus town on a closed little planet (client 2026-12-16; design/spec/uranus-town.md, trip-uranus-design.md).
 * My Shop (マイショップ) stands at the centre, big; other members' shops are landmarks round the planet; the home balloon is moored
 * beside My Shop and is the way out. Press and hold anywhere to walk toward the finger (further = faster); tap a shop or the
 * balloon to walk to its door by itself (at most 8 s). Inside a shop: the painted room, the maker's works, the shared goods viewer.
 * ?q=lo lighter · ?robe=teal · ?debug=1 frame readout · ?manual=1 window.__ut for the recorder · ?arrive=0 skips the arrival.
 */
const HOLD_MS = 170;
const MOVE = 10;
const OWNER = 'あなた';

type Dlg = null | 'leave';
export function SphereTownLab() {
  const [q] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()));
  const host = useRef<HTMLDivElement>(null);
  const ringRef = useRef<SVGSVGElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const tagRef = useRef<HTMLButtonElement>(null);
  const mineRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLSpanElement>(null);
  const farTxt = useRef<HTMLSpanElement>(null);
  const world = useMemo(() => buildTown(7), []);
  const debug = q.get('debug') === '1';
  const manual = q.get('manual') === '1';
  const quality = q.get('q') === 'lo' ? 'lo' : 'hi';
  const robeName = q.get('robe') ?? 'teal';
  const [perf, setPerf] = useState('');
  const [lay, setLay] = useState<Lay | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const [inShop, setInShop] = useState<number | null>(null);
  const [near, setNear] = useState<number | null>(null);
  const [far, setFar] = useState(false);
  const [hint, setHint] = useState(true);
  const [sweep, setSweep] = useState(0);
  const [held, setHeld] = useState<import('./shopData').Item | null>(null);
  const [greet, setGreet] = useState(false);
  const [toast, setToast] = useState('');
  const [dlg, setDlg] = useState<Dlg>(null);
  const [walker2d, setWalker2d] = useState<HTMLCanvasElement | null>(null);
  const pending = useRef<null | (() => void)>(null);
  const inShopRef = useRef(false);
  const greetRef = useRef(false);
  greetRef.current = greet;
  const api = useRef<{ goShop: (id: number) => void; exit: () => void; home: () => void; leave: () => void; stay: () => void; balloon: () => void }>({
    goShop: () => {},
    exit: () => {},
    home: () => {},
    leave: () => {},
    stay: () => {},
    balloon: () => {},
  });

  const say = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 1700);
  }, []);

  useEffect(() => {
    let stop = false;
    let raf = 0;
    const el = host.current;
    if (!el) return;
    let dispose = () => {};
    (async () => {
      const { RigRenderer } = await import('@/lib/rig/gl');
      const L = (await (await fetch(`${BASE}/layout.json`)).json()) as Lay;
      const def = (await (await fetch('/rig/member-43/rig.json')).json()) as RigDef;
      if (stop) return;
      setLay(L);
      const c2 = document.createElement('canvas');
      c2.width = SLOT_W;
      c2.height = SLOT_H;
      setWalker2d(c2);
      const rig = new RigRenderer(c2, def, '/rig/member-43');
      let rigOk = false;
      const robeHsv = ROBE_COLOURS[robeName] ?? undefined;
      const scene = new TownScene({ host: el, world, quality, adapt: !manual, robe: robeName === 'teal' ? '#2f9fa0' : undefined });
      await scene.load();
      if (stop) {
        scene.dispose();
        return;
      }
      void rig.load().then(() => void (rigOk = true));
      const ro = new ResizeObserver(() => scene.resize(el.clientWidth, el.clientHeight));
      ro.observe(el);
      const onVis = () => {
        // coming back from the background: no long first step
        last = performance.now();
      };
      document.addEventListener('visibilitychange', onVis);
      setReady(true);
      let last = performance.now();
      const walker = new TownWalker(world);
      const mine = world.shops[0];
      let paused = false;
      let goal: { kind: 'shop'; id: number } | { kind: 'balloon' } | null = null;
      let press: { id: number; x: number; y: number; t: number; hold: boolean } | null = null;
      let finger: [number, number] | null = null;
      let arrive = q.get('arrive') === '0' ? 1 : 0;
      const arriveT0 = performance.now();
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
        walker.release();
        if (p.hold || performance.now() - p.t > HOLD_MS * 2.2) return;
        const [px, py] = local(e);
        const hit = scene.pick(px, py);
        if (hit?.type === 'shop') goShop(hit.id);
        else if (hit?.type === 'balloon') goBalloon();
      };
      el.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);

      const goShop = (id: number) => {
        const s = world.shops.find((o) => o.id === id);
        if (!s) return;
        goal = { kind: 'shop', id };
        walker.goTo(s.door);
        playSe('tap');
      };
      const goBalloon = () => {
        goal = { kind: 'balloon' };
        walker.goTo(world.balloon.stand);
        playSe('tap');
      };
      const enter = (id: number) => {
        paused = true;
        walker.release();
        pending.current = () => {
          scene.setHold(true);
          inShopRef.current = true;
          setInShop(id);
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
          scene.setHold(false);
        };
        setSweep(Date.now());
      };
      const toMine = () => goShop(mine.id);
      const leave = () => {
        setDlg(null);
        pending.current = () => {
          // the lab has no home to go to: begin again with the balloon coming down
          walker.place(world.start);
          arrive = 0;
          paused = false;
        };
        paused = true;
        setSweep(Date.now());
      };
      api.current = {
        goShop,
        exit,
        home: toMine,
        leave,
        stay: () => {
          setDlg(null);
          paused = false;
        },
        balloon: goBalloon,
      };

      const frame = (t: number, dt: number) => {
        // the arrival: the home balloon comes down from the sky beside My Shop (3 s)
        if (arrive < 1) {
          arrive = Math.min(1, (performance.now() - arriveT0) / 3200);
          const e = 1 - arrive;
          scene.balloonLift = e * e * 30;
        } else scene.balloonLift = 0;
        const S = Math.min(el.clientWidth, el.clientHeight);
        const DEAD = S * 0.045;
        const FULL = S * 0.32;
        if (!paused && press && (press.hold || performance.now() - press.t > HOLD_MS) && finger) {
          press.hold = true;
          goal = null;
          const ws = scene.screen(0, 0.75, 0);
          const dpx = finger[0] - ws[0];
          const dpy = finger[1] - ws[1];
          const dist = Math.hypot(dpx, dpy);
          if (dist > DEAD) {
            const g = scene.ground(finger[0], finger[1]);
            let gx = g ? g[0] : dpx;
            let gz = g ? g[1] : dpy * 1.6;
            if (!g || Math.hypot(gx, gz) > 60) {
              gx = dpx;
              gz = dpy * 1.6;
            }
            walker.steer(Math.atan2(gx, -gz), Math.min(1, (dist - DEAD) / (FULL - DEAD)));
          } else walker.steer(walker.rel, 0);
          if (hint) setHint(false);
        } else if (!press && !walker.going) walker.release();
        if (!paused) {
          walker.step(dt);
          if (goal && walker.arrived(0.5)) {
            const g = goal;
            goal = null;
            if (g.kind === 'shop') enter(g.id);
            else setDlg('leave'), (paused = true), walker.release();
          }
        }
        if (inShopRef.current) {
          if (!rigOk) return;
          rig.render([{ view: 'front', clip: greetRef.current ? 'talk' : 'idle', x: SLOT_W / 2, y: SLOT_H * 0.985, height: SLOT_H * 0.95, seed: 3, ink: false, robe: robeHsv }], t, 1);
          return;
        }
        scene.draw(t, dt, walker.frame as Frame, walker.rel, walker.speed);

        // the finger's ink ring and the faint stroke from the walker toward it
        const ring = ringRef.current;
        const line = lineRef.current;
        if (ring && line) {
          if (press && press.hold && finger) {
            ring.style.opacity = '1';
            ring.style.transform = `translate(${finger[0] - 36}px, ${finger[1] - 36}px)`;
            const ws2 = scene.screen(0, 0.75, 0);
            const mx = (ws2[0] + finger[0]) / 2;
            const my = (ws2[1] + finger[1]) / 2 - 14;
            line.setAttribute('d', `M${ws2[0]},${ws2[1]} Q${mx},${my} ${finger[0]},${finger[1]}`);
            line.style.opacity = Math.hypot(finger[0] - ws2[0], finger[1] - ws2[1]) > DEAD ? '0.5' : '0';
          } else {
            ring.style.opacity = '0';
            line.style.opacity = '0';
          }
        }
        // the way back to My Shop
        const home = scene.localOf(mine.d);
        const isFar = home.arc > 30;
        if (isFar !== farRef.current) {
          farRef.current = isFar;
          setFar(isFar);
        }
        if (isFar) {
          if (arrowRef.current) arrowRef.current.style.transform = `rotate(${Math.atan2(home.x, -home.z)}rad)`;
          if (farTxt.current) farTxt.current.textContent = `${Math.round(home.arc)}`;
        }
        // My Shop's name over its roof, always (a landmark you can find)
        const ms = scene.shopScreen(mine.id);
        const mb = mineRef.current;
        if (mb) {
          if (ms && ms.top[0] > 20 && ms.top[0] < el.clientWidth - 20 && ms.top[1] > 40 && ms.top[1] < el.clientHeight * 0.8 && Math.hypot(ms.x, ms.z) < 60) {
            mb.style.opacity = '1';
            mb.style.transform = `translate(${Math.max(80, Math.min(el.clientWidth - 80, ms.top[0]))}px, ${Math.max(46, ms.top[1] - 6)}px) translate(-50%, -100%)`;
          } else mb.style.opacity = '0';
        }
        // the shop you're beside: its name tag over the door
        const ns = nearDoor(world, walker.frame.P, 3.4);
        const nearI = ns && ns.kind !== 'mine' ? ns.id : ns ? ns.id : null;
        if (nearI !== nearRef.current) {
          nearRef.current = nearI;
          setNear(nearI);
        }
        const tag = tagRef.current;
        if (tag && nearI != null) {
          const sp = scene.shopScreen(nearI);
          const onScreen = !!sp && sp.door[0] > 30 && sp.door[0] < el.clientWidth - 30 && sp.door[1] > 90 && sp.door[1] < el.clientHeight * 0.86;
          tag.style.opacity = onScreen ? '1' : '0';
          tag.style.pointerEvents = onScreen ? 'auto' : 'none';
          if (sp) tag.style.transform = `translate(${Math.max(110, Math.min(el.clientWidth - 110, sp.door[0]))}px, ${Math.max(70, sp.door[1] - 20)}px) translate(-50%, -50%)`;
        }
        void TOWN_R;
        void angleBetween;
      };
      const farRef = { current: false };
      const nearRef: { current: number | null } = { current: null };
      let acc = 0;
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        acc += dt;
        frame(now / 1000, dt);
        if (debug && acc > 0.5) {
          acc = 0;
          setPerf(`${scene.info()}\nwalked ${walker.walked.toFixed(0)} · speed ${walker.speed.toFixed(1)}`);
        }
        raf = requestAnimationFrame(tick);
      };
      (window as unknown as { __ut?: object }).__ut = {
        ready: true,
        frame: (t: number, dt = 1 / 30) => frame(t, dt),
        walker,
        world,
        scene,
        hold: (fx: number, fy: number) => {
          press = { id: -1, x: fx, y: fy, t: -1e9, hold: true };
          finger = [fx, fy];
        },
        release: () => {
          press = null;
          finger = null;
        },
        shop: (id: number) => goShop(id),
        nearShops: () => world.shops.map((o) => ({ id: o.id, d: angleBetween(o.door, walker.frame.P) * TOWN_R })).sort((a, b) => a.d - b.d).slice(0, 8).map((o) => o.id),
        balloon: () => goBalloon(),
        enterNow: (id: number) => {
          paused = true;
          scene.setHold(true);
          inShopRef.current = true;
          setInShop(id);
          setGreet(true);
        },
        exitNow: () => {
          setInShop(null);
          setHeld(null);
          paused = false;
          inShopRef.current = false;
          scene.setHold(false);
        },
        pick: (sx: number, sy: number) => scene.pick(sx, sy),
        screenOf: (x: number, y: number, z: number) => scene.screen(x, y, z),
        info: () => scene.info(),
        skipArrive: () => (arrive = 1),
      };
      if (!manual) raf = requestAnimationFrame(tick);
      else frame(0, 0);
      dispose = () => {
        el.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        document.removeEventListener('visibilitychange', onVis);
        ro.disconnect();
        scene.dispose();
      };
    })().catch((e) => setErr(String(e?.stack ?? e)));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shopOf = (id: number) => SHOPS[(id === 0 ? 0 : 1 + (world.shops.find((s) => s.id === id)?.maker ?? 0) % (SHOPS.length - 1)) % SHOPS.length];
  const nameOf = (id: number) => (id === 0 ? 'マイショップ' : shopOf(id).name);
  const shop = inShop != null ? (inShop === 0 ? { ...SHOPS[0], name: 'マイショップ', maker: OWNER } : shopOf(inShop)) : null;

  return (
    <BrushUi planet="uranus" className="relative h-svh overflow-hidden select-none" style={{ background: '#f2dfc2' }}>
      <main className="absolute inset-0" data-testid="utown-lab">
        <div ref={host} className="absolute inset-0" data-testid="utown" style={{ touchAction: 'none' }} />
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'url(/lab/uranus-walk3d/grain.png)', backgroundSize: '256px', mixBlendMode: 'soft-light', opacity: 0.3 }} />
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ overflow: 'visible' }}>
          <path ref={lineRef} d="" fill="none" stroke="#5a3360" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 9" style={{ opacity: 0, transition: 'opacity .2s' }} />
        </svg>
        <svg ref={ringRef} aria-hidden width={72} height={72} viewBox="0 0 72 72" className="pointer-events-none absolute left-0 top-0" style={{ opacity: 0, transition: 'opacity .15s' }}>
          <path d="M36 9 C52 8 64 20 63 36 C62 53 50 64 35 63 C19 62 9 51 9 36 C9 22 20 10 34 9" fill="none" stroke="#5a3360" strokeWidth={4.5} strokeLinecap="round" opacity={0.75} />
          <path d="M37 15 C49 15 57 24 57 36" fill="none" stroke="#d6a85c" strokeWidth={3} strokeLinecap="round" opacity={0.85} />
        </svg>
        {/* My Shop's name over its roof: the landmark */}
        <div ref={mineRef} className="pointer-events-none absolute left-0 top-0 text-center" style={{ opacity: 0, fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.92)', borderRadius: 14, padding: '5px 14px 4px', fontSize: 'calc(16px * var(--bu, 1))', boxShadow: '0 2px 8px rgba(80,40,70,.2)', whiteSpace: 'nowrap' }}>
          マイショップ
        </div>
        {near != null && inShop == null && !dlg ? (
          <button
            ref={tagRef}
            type="button"
            onClick={() => api.current.goShop(near)}
            className="absolute left-0 top-0 text-center"
            style={{ fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.94)', borderRadius: 16, padding: 'calc(8px * var(--bu, 1)) calc(16px * var(--bu, 1)) calc(7px * var(--bu, 1))', boxShadow: '0 3px 10px rgba(80,40,70,.2)', width: 'max-content', maxWidth: 260 }}
            data-testid="utown-tag"
          >
            <div style={{ fontSize: 'calc(16px * var(--bu, 1))', lineHeight: 1.2 }}>{nameOf(near)}</div>
            <div style={{ fontSize: 'calc(12px * var(--bu, 1))', opacity: 0.8 }}>タップで入る</div>
          </button>
        ) : null}
        {far && inShop == null && !dlg ? (
          <button
            type="button"
            onClick={() => api.current.home()}
            className="absolute flex items-center gap-2"
            style={{ left: 12, bottom: 'max(56px, calc(env(safe-area-inset-bottom) + 44px))', minHeight: 'calc(48px * var(--bu, 1))', fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.94)', borderRadius: 999, padding: '7px calc(16px * var(--bu, 1)) 6px 12px', boxShadow: '0 3px 10px rgba(80,40,70,.2)', fontSize: 'calc(14px * var(--bu, 1))' }}
            data-testid="utown-home"
          >
            <span ref={arrowRef} style={{ display: 'inline-block', width: 'calc(24px * var(--bu, 1))', height: 'calc(24px * var(--bu, 1))' }}>
              <svg viewBox="0 0 22 22" width="100%" height="100%" aria-hidden>
                <path d="M11 2 C13 6 16 9 19 11 C15 11 13 11 12.4 12 L12.4 20 L9.6 20 L9.6 12 C9 11 7 11 3 11 C6 9 9 6 11 2Z" fill="#5a3360" />
              </svg>
            </span>
            マイショップへ
            <span ref={farTxt} style={{ opacity: 0.6, fontSize: '0.85em' }} />
          </button>
        ) : null}
        {inShop == null && ready && !dlg ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 text-center" style={{ fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec', fontSize: 'calc(15px * var(--bu, 1))', opacity: hint ? 1 : 0.7 }}>
            {hint ? '長押しで歩く ・ お店や気球をタップ' : 'お店をタップで入る'}
          </div>
        ) : null}
        {dlg === 'leave' ? (
          <div className="absolute inset-0 z-[50] flex items-end justify-center" style={{ background: 'rgba(40,24,48,.28)' }} role="dialog">
            <div className="mb-10 rounded-3xl px-6 py-5 text-center" style={{ background: 'rgba(255,248,236,.97)', color: '#3b2140', fontFamily: BRUSH_FACE, width: 'min(88%, 420px)' }}>
              <div style={{ fontSize: 'calc(19px * var(--bu, 1))' }}>気球でホームへ帰る？</div>
              <div className="mb-3" />
              <div className="flex justify-center gap-3">
                <InkButton size="md" onClick={() => api.current.leave()}>
                  帰る
                </InkButton>
                <InkButton size="md" variant="secondary" onClick={() => api.current.stay()}>
                  もう少し歩く
                </InkButton>
              </div>
            </div>
          </div>
        ) : null}
        {shop && lay && walker2d ? (
          <ShopInside
            lay={lay.interior}
            shop={shop}
            greet={greet}
            held={held}
            setHeld={setHeld}
            say={say}
            onExit={() => api.current.exit()}
            me={walker2d}
          />
        ) : null}
        <InkTransition
          run={sweep}
          planet="uranus"
          onCovered={() => {
            pending.current?.();
            pending.current = null;
          }}
        />
        {!ready && !err ? (
          <div className="absolute inset-0 z-[30] flex items-center justify-center" style={{ background: '#f2dfc2', fontFamily: BRUSH_FACE, color: '#3b2140', fontSize: 'calc(16px * var(--bu, 1))' }}>
            街へ向かっています
          </div>
        ) : null}
        {err ? <pre className="absolute inset-x-2 top-12 z-[95] whitespace-pre-wrap rounded bg-white/90 p-2 text-[10px] text-red-700">{err}</pre> : null}
        {toast ? (
          <div className="pointer-events-none absolute bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-full px-4 py-2" style={{ background: 'rgba(59,33,64,.78)', color: '#fff4e2', fontFamily: BRUSH_FACE, fontSize: 'calc(14px * var(--bu, 1))' }}>
            {toast}
          </div>
        ) : null}
        {debug ? (
          <div className="pointer-events-none absolute right-2 z-[90] rounded px-2 py-1 font-mono text-[11px]" style={{ top: 'max(8px, env(safe-area-inset-top))', background: 'rgba(20,12,24,.72)', color: '#e8ffe0', whiteSpace: 'pre-line', maxWidth: 300 }} data-testid="utown-perf">
            {perf || '…'}
          </div>
        ) : null}
      </main>
    </BrushUi>
  );
}
