'use client';

import { useEffect, useRef, useState } from 'react';
import { BrushUi, InkButton, InkCutIn } from '@/components/brushui';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import type { RigDef } from '@/lib/rig/rig';
import { ROBE_COLOURS } from '@/lib/rig/gl';
import { PACE, type Quality, type StallState, type WalkLayout, type WalkWork } from './walkScene';

/**
 * /lab/uranus-walk3d (client 2026-12-14, 天王星の歩いてショッピングする旅を3Dで): you walk down a market street in the sky
 * (walkScene.ts) at a steady pace, your own figure (the 4.3-head rig, back view, walking) a step ahead. Each stall shows a
 * member's work; the nearest one ahead wakes (an ink frame is brushed around its board and its name shows). Tap it → the
 * ink cut-in with 〔あとで見る〕〔今すぐ見る〕; doing nothing walks you past. Swipe left / right to drift to that side's
 * stalls; tap anywhere else to stop and look (tap again to walk on).
 * ?q=lo the lighter tier; ?robe=teal the walker's robe; ?manual=1 exposes window.__uw for the recorder (exact frames).
 */
const BASE = '/lab/uranus-walk3d';
const RIG = '/rig/member-43';
const SLOT_W = 220;
const SLOT_H = 440;
const LANES = [-1.5, 0, 1.5];

const WORKS: WalkWork[] = [
  { id: 'w1', title: '星くずリボンのショール', maker: 'みお', img: '/planets/cast/mikie/goods.webp' },
  { id: 'w2', title: 'ふわふわ雲のベレー', maker: 'ひろし', img: '/planets/cast/sister/goods.webp' },
  { id: 'w3', title: 'ラベンダー色のブーツ', maker: 'あや', img: '/planets/cast/hipokin/goods.webp' },
  { id: 'w4', title: '天王星の気球ポーチ', maker: 'るい', img: '/planets/cast/gari/goods.webp' },
  { id: 'w5', title: 'ひかる貝のブローチ', maker: 'ふみえ', img: '/planets/cast/kani/goods.webp' },
  { id: 'w6', title: 'ねこ耳フードのケープ', maker: 'そうた', img: '/planets/cast/brother/goods.webp' },
  { id: 'w7', title: '月あかりのイヤリング', maker: 'まゆみ', img: '/planets/cast/uni/goods.webp' },
  { id: 'w8', title: '虹いろのマフラー', maker: 'けんと', img: '/planets/cast/ika/goods.webp' },
];

type Shown = { id: string; title: string; maker: string; x: number; y: number; w: number };

export function WalkLab() {
  const [q] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()));
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState('');
  const [fps, setFps] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [cut, setCut] = useState<{ run: number; st: StallState } | null>(null);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState('');
  const api = useRef<{ walk: (on: boolean) => void; openStall: (st: StallState) => void }>({ walk: () => {}, openStall: () => {} });

  useEffect(() => {
    let stop = false;
    let raf = 0;
    let dispose = () => {};
    const el = host.current;
    if (!el) return;
    (async () => {
      const THREE = await import('three');
      const { buildWalkScene } = await import('./walkScene');
      const { RigRenderer } = await import('@/lib/rig/gl');
      const lay = (await (await fetch(`${BASE}/layout.json`)).json()) as WalkLayout;
      const def = (await (await fetch(`${RIG}/rig.json`)).json()) as RigDef;
      if (stop) return;
      const walker = document.createElement('canvas');
      walker.width = SLOT_W;
      walker.height = SLOT_H;
      const rig = new RigRenderer(walker, def, RIG);
      await rig.load();
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
      el.appendChild(canvas);
      const quality: Quality = q.get('q') === 'lo' ? 'lo' : 'hi';
      const manual = q.get('manual') === '1';
      const sc = await buildWalkScene(THREE, canvas, BASE, lay, WORKS, walker, { quality, adapt: !manual });
      dispose = sc.dispose;
      sc.resize(el.clientWidth, el.clientHeight);
      const ro = new ResizeObserver(() => sc.resize(el.clientWidth, el.clientHeight));
      ro.observe(el);

      const robe = ROBE_COLOURS[q.get('robe') ?? 'teal'] ?? undefined;
      let walked = 0;
      let speed = PACE;
      let want = PACE;
      let laneI = 1;
      let lane = 0;
      let stepPh = 0;
      const walk = (on: boolean) => {
        want = on ? PACE : 0;
        setPaused(!on);
      };
      const openStall = (st: StallState) => {
        want = 0;
        setPaused(true);
        setCut({ run: Date.now(), st });
      };
      api.current = { walk, openStall };

      // gestures: a horizontal swipe changes lane at once (as the finger goes); a tap opens the awake stall or stops
      let down: { x: number; y: number; t: number; moved: boolean } | null = null;
      const onDown = (e: PointerEvent) => {
        if ((e.target as HTMLElement)?.closest('button,[role=dialog]')) return;
        down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      };
      const onMove = (e: PointerEvent) => {
        if (!down || down.moved) return;
        const dx = e.clientX - down.x;
        if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(e.clientY - down.y)) {
          laneI = Math.max(0, Math.min(2, laneI + (dx > 0 ? 1 : -1)));
          down.moved = true;
        }
      };
      const onUp = (e: PointerEvent) => {
        if (!down) return;
        const d = down;
        down = null;
        if (d.moved) return;
        const r = el.getBoundingClientRect();
        const hit = sc.pick(e.clientX - r.left, e.clientY - r.top);
        if (hit) openStall(hit);
        else walk(want === 0);
      };
      el.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft') laneI = Math.max(0, laneI - 1);
        if (e.key === 'ArrowRight') laneI = Math.min(2, laneI + 1);
      };
      window.addEventListener('keydown', onKey);

      setInfo(sc.info());
      let lastShown = '';
      const frame = (t: number, dt: number) => {
        // ease the pace (start and stop are a few steps, never a jolt), the lane, the steps
        speed += (want - speed) * Math.min(1, dt * 2.4);
        walked += speed * dt;
        lane += (LANES[laneI] - lane) * Math.min(1, dt * 3.2);
        stepPh += (speed / PACE) * dt * 1.9;
        const moving = speed > 0.12;
        rig.render(
          [{ view: 'back', clip: moving ? 'walk' : 'idle', x: SLOT_W / 2, y: SLOT_H * 0.985, height: SLOT_H * 0.95, seed: 3, ink: false, robe: robe ?? undefined }],
          t,
          1,
        );
        sc.draw(t, walked, lane, (lane / 1.5) * 0.6, stepPh % 1);
        const a = sc.awake();
        const key = a ? `${a.stall.work.id}|${Math.round(a.x / 4)}|${Math.round(a.y / 4)}` : '';
        if (key !== lastShown) {
          lastShown = key;
          setShown(a ? { id: a.stall.work.id, title: a.stall.work.title, maker: a.stall.work.maker, x: a.x, y: a.y, w: a.w } : null);
        }
      };
      const t0 = performance.now();
      let last = t0;
      let frames = 0;
      let acc = 0;
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        frames++;
        const dt = Math.min(0.05, (now - last) / 1000);
        acc += now - last;
        last = now;
        if (acc > 1000) {
          setFps(Math.round((frames * 1000) / acc));
          setInfo(sc.info());
          frames = 0;
          acc = 0;
        }
        frame((now - t0) / 1000, dt);
        raf = requestAnimationFrame(tick);
      };
      (window as unknown as { __uw?: object }).__uw = {
        ready: true,
        frame: (t: number, dt = 1 / 30) => frame(t, dt),
        lane: (i: number) => (laneI = i),
        walk,
        tapAwake: () => {
          const a = sc.awake();
          if (a) openStall(a.stall);
          return !!a;
        },
        info: () => sc.info(),
      };
      if (!manual) raf = requestAnimationFrame(tick);
      else frame(0, 0);
      const prev = dispose;
      dispose = () => {
        prev();
        ro.disconnect();
        el.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('keydown', onKey);
      };
    })().catch((e) => setInfo(`error: ${String(e)}`));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      dispose();
      if (el) el.innerHTML = '';
    };
  }, [q]);

  const close = (msg: string) => {
    setCut(null);
    setToast(msg);
    window.setTimeout(() => setToast(''), 1600);
    api.current.walk(true);
  };

  return (
    <BrushUi planet="uranus" className="relative h-svh overflow-hidden" style={{ background: '#f3e6d6' }}>
      <main className="absolute inset-0" data-testid="uwalk-lab">
        <div ref={host} className="absolute inset-0" data-testid="uwalk" data-paused={paused ? '1' : '0'} />
        {/* the paper grain over everything (very light) */}
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'url(/lab/uranus-walk3d/grain.png)', backgroundSize: '256px', mixBlendMode: 'soft-light', opacity: 0.35 }} />
        {shown && !cut ? (
          <button
            type="button"
            onClick={() => {
              const st = { i: 0, z: 0, side: 1, work: WORKS.find((w) => w.id === shown.id)!, wake: 1 } as StallState;
              api.current.openStall(st);
            }}
            className="absolute -translate-x-1/2 text-center"
            style={{ left: Math.max(118, Math.min((host.current?.clientWidth ?? 400) - 118, shown.x)), top: Math.max(56, shown.y - shown.w * 0.75 - 58), fontFamily: BRUSH_FACE, color: '#3b2140', background: 'rgba(255,248,236,.86)', borderRadius: 14, padding: '6px 14px 5px', boxShadow: '0 3px 10px rgba(80,40,70,.18)', pointerEvents: 'auto', width: 'max-content', maxWidth: 228 }}
            data-testid="uwalk-tag"
          >
            <div style={{ fontSize: 'calc(15px * var(--bu, 1))', lineHeight: 1.2 }}>{shown.title}</div>
            <div style={{ fontSize: 'calc(11px * var(--bu, 1))', opacity: 0.8 }}>{shown.maker} のお店 ・ タップでみる</div>
          </button>
        ) : null}
        {cut ? (
          <InkCutIn run={cut.run} ms={9000} title={cut.st.work.title} sub={`${cut.st.work.maker} のお店`} onDone={() => close('')}>
            {/* the work itself, small, so the title keeps the band's width on a phone */}
            <img src={cut.st.work.img} alt="" className="mt-2 rounded-md" style={{ height: 'calc(84px * var(--bu, 1))', width: 'auto', boxShadow: '0 4px 10px rgba(0,0,0,.3)' }} />
            <div className="mt-3 flex gap-2" onPointerDown={(e) => e.stopPropagation()}>
              <InkButton size="sm" variant="secondary" onClick={() => close('あとで見るに入れたよ')}>
                あとで見る
              </InkButton>
              <InkButton size="sm" onClick={() => close('ひらくよ')}>
                今すぐ見る
              </InkButton>
            </div>
          </InkCutIn>
        ) : null}
        {toast ? (
          <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full px-4 py-2" style={{ background: 'rgba(59,33,64,.72)', color: '#fff4e2', fontFamily: BRUSH_FACE }}>
            {toast}
          </div>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 bottom-6 text-center" style={{ fontFamily: BRUSH_FACE, color: '#3b2140', textShadow: '0 0 6px #fff8ec' }}>
          {paused ? 'タップでまた歩く' : 'スワイプで左右のお店へ ・ タップで立ちどまる'}
        </div>
        <div className="pointer-events-none absolute left-2 top-2 font-mono text-[10px] text-black/50" style={{ display: q.get('info') === '0' ? 'none' : undefined }} data-testid="uwalk-info">
          {info} · {fps} fps
        </div>
      </main>
    </BrushUi>
  );
}
