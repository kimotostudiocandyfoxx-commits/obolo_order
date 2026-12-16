'use client';

/**
 * Lab (client 2026-12-16): the hooded kororin for every member and the slime motion.
 *   /lab/kororin-slime            the three trial members, both routes, next to the gatekeeper's ball
 *   ?set=home&n=30                a Saturn home's crowd (route a, any colour at no cost)
 *   ?set=one&m=0                  one kororin big: the old motion and the slime side by side
 *   ?mode=old | new | both        the old 2.6 s hop, the slime, or side by side (left old, right new)
 *   ?slow=0.25                    slow motion      ?face=dot (default)      ?still=1 no motion
 * Tap a kororin: a bouncy poke. Drag it: it stretches toward the finger and snaps back.
 */
import { useEffect, useRef, useState } from 'react';
import { drawHoodBall, type EarAtlas, type EarKind, type FaceState, type HoodDesign, type HoodMember, type HoodSprite } from '@/lib/kororin/hoodBall';
import { hold, makeSlime, oldHop, poke, poseOf, rand, stepSlime, type Slime } from '@/lib/kororin/slime';
import { drawShadow, SlimeBatch, type Cell, type SlimeItem } from '@/lib/kororin/slimeGl';

const BASE = '/lab/kororin-slime';
const MEMBERS: HoodMember[] = [
  { id: 'm1', colour: [24, 150, 150], ears: 'fox', eye: [70, 150, 140], glasses: 'round', freckles: true, brows: { col: [70, 40, 30], thick: 1, tilt: 0.2 } },
  { id: 'm2', colour: [120, 70, 190], ears: 'rabbit', sunglasses: true },
  { id: 'm3', colour: [200, 120, 40], ears: 'bear', eye: [90, 50, 30], brows: { col: [50, 30, 22], thick: 1.6, tilt: -0.3 }, mole: [-0.3, 0.1], eyeSize: 1.1 },
];
const PALETTE: [number, number, number][] = [[200, 40, 50], [24, 150, 150], [120, 70, 190], [200, 120, 40], [40, 90, 200], [230, 120, 170], [70, 160, 70], [240, 240, 240], [30, 30, 36], [220, 190, 60]];
const EARS: EarKind[] = ['fox', 'cat', 'rabbit', 'bear', 'hamster'];

const load = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(src));
    i.src = src;
  });

interface Koro {
  label: string;
  sprite: { cells: Record<FaceState, Cell>; aspect: number; body: number };
  slime: Slime;
  /** ground point 0..1 of the stage and height as a share of the stage's height */
  u: number;
  v: number;
  size: number;
  /** which motion this one shows in `both` mode */
  old: boolean;
}

export default function KororinSlimeLab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState({ fps: 0, n: 0, draws: 0, ready: false, err: '' });
  const [labelsState, setLabelsState] = useState<{ text: string; u: number; v: number }[]>([]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const set = q.get('set') ?? 'trio';
    const mode = q.get('mode') ?? 'new';
    const slow = Number(q.get('slow') ?? 1) || 1;
    const count = Math.min(60, Number(q.get('n') ?? 30) || 30);
    const still = q.get('still') === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cv = ref.current!;
    const box = wrap.current!;
    let raf = 0;
    let dead = false;
    let batch: SlimeBatch | null = null;
    const koros: Koro[] = [];
    let labels: { text: string; u: number; v: number }[] = [];

    (async () => {
      const [design, ear] = (await Promise.all([fetch(`${BASE}/design.json`).then((r) => r.json()), fetch('/rig/minis2/ears.json').then((r) => r.json())])) as [HoodDesign, EarAtlas];
      const [master, earImg, refImg, ...painted] = await Promise.all([load(`${BASE}/${design.src}`), load(`/rig/minis2/${ear.src}`), load(`${BASE}/ref.webp`), ...MEMBERS.map((m) => load(`${BASE}/b-${m.id}.webp`))]);
      if (dead) return;
      // the atlas: a shadow, then every kororin's cells
      // a cell's height: big for the trial sheet, small for a crowd (30 members × 3 face states must fit the atlas)
      const S = set === 'home' ? 128 : 224;
      const atlas = document.createElement('canvas');
      atlas.width = 2048;
      atlas.height = 2048;
      const g = atlas.getContext('2d')!;
      const shadow: Cell = [2, 2, 124, 60];
      drawShadow(g, shadow[0], shadow[1], shadow[2], shadow[3]);
      let ax = 140;
      let ay = 2;
      let rowH = 64;
      const place = (w: number, h: number): [number, number] => {
        if (ax + w > atlas.width - 2) {
          ax = 2;
          ay += rowH + 2;
          rowH = 0;
        }
        const p: [number, number] = [ax, ay];
        ax += w + 2;
        rowH = Math.max(rowH, h);
        return p;
      };
      const tmp = document.createElement('canvas');
      const routeA = (m: HoodMember): HoodSprite => {
        const [x, y] = place(Math.ceil(((design.w * S) / design.h + 2) * 3), Math.ceil(S * 1.5));
        return drawHoodBall(g, x, y, S, m, design, master, ear, earImg, tmp);
      };
      const picture = (img: HTMLImageElement, body = 0.74) => {
        const h = S;
        const w = Math.round((img.width / img.height) * h);
        const [x, y] = place(w, h);
        g.drawImage(img, x, y, w, h);
        const c: Cell = [x, y, w, h];
        return { cells: { open: c, blink: c, happy: c }, aspect: w / h, body };
      };
      const add = (label: string, sprite: Koro['sprite'], u: number, v: number, size: number, seed: number, old = false) => koros.push({ label, sprite, slime: makeSlime(seed), u, v, size, old });

      if (set === 'home') {
        const r = rand(5);
        for (let i = 0; i < count; i++) {
          const m: HoodMember = i < 3 ? MEMBERS[i] : { id: `c${i}`, colour: PALETTE[Math.floor(r() * PALETTE.length)], ears: EARS[Math.floor(r() * EARS.length)], freckles: r() > 0.7, glasses: r() > 0.8 ? 'round' : null, sunglasses: r() > 0.9, eyeSize: 0.9 + r() * 0.3 };
          const row = i % 4;
          const sp = routeA(m);
          const u = 0.07 + ((i * 0.618 + row * 0.17) % 1) * 0.86;
          const v = 0.6 + row * 0.095 + (r() - 0.5) * 0.03;
          const size = 0.06 + row * 0.013;
          if (mode === 'both') {
            add('', sp, u * 0.5, v, size * 0.8, i + 1, true);
            add('', sp, 0.5 + u * 0.5, v, size * 0.8, i + 1, false);
          } else add('', sp, u, v, size, i + 1, mode === 'old');
        }
        if (mode === 'both') labels = [{ text: 'まえの動き', u: 0.25, v: 0.5 }, { text: 'あたらしい動き', u: 0.75, v: 0.5 }];
      } else if (set === 'one') {
        // one kororin big, the old motion on the left and the slime on the right (the slow-motion strip)
        const sp = routeA(MEMBERS[Number(q.get('m') ?? 0) % 3]);
        add('', sp, 0.27, 0.66, 0.24, 3, true);
        add('', sp, 0.73, 0.66, 0.24, 3, false);
        labels = [{ text: 'まえの動き', u: 0.27, v: 0.3 }, { text: 'あたらしい動き', u: 0.73, v: 0.3 }];
      } else {
        // the three trial members: the reference, route a (code layers), route b (painted a member)
        const refS = picture(refImg, 0.78);
        const a = MEMBERS.map(routeA);
        const b = painted.map((p) => picture(p, 0.72));
        const wide = window.innerWidth > window.innerHeight;
        const size = wide ? 0.22 : 0.155;
        const rows: [string, Koro['sprite'][], number][] = [['見本（門番）', [refS], wide ? 0.4 : 0.3], ['a：共通の球＋コード（0円）', a, wide ? 0.68 : 0.55], ['b：ひとりずつ描く', b, wide ? 0.96 : 0.8]];
        rows.forEach(([text, list, v], ri) => {
          labels.push({ text, u: 0.5, v: v - size - 0.035 });
          list.forEach((sp, i) => {
            const u = list.length === 1 ? 0.5 : 0.2 + i * 0.3;
            if (mode === 'both' && ri > 0) {
              add(text, sp, u - 0.075, v, size * 0.68, ri * 10 + i, true);
              add(text, sp, u + 0.075, v, size * 0.68, ri * 10 + i, false);
            } else add(text, sp, u, v, size, ri * 10 + i, mode === 'old');
          });
        });
      }

      batch = new SlimeBatch(cv);
      if (!batch.ok) {
        setInfo((s) => ({ ...s, err: 'WebGL が使えません' }));
        return;
      }
      batch.setAtlas(atlas, atlas.width, atlas.height, shadow);
      koros.sort((p, q2) => p.v - q2.v);

      let last = performance.now();
      let frames = 0;
      let acc = 0;
      const items: SlimeItem[] = [];
      const tick = (now: number) => {
        if (dead) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = box.clientWidth;
        const H = box.clientHeight;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
          cv.width = Math.round(W * dpr);
          cv.height = Math.round(H * dpr);
        }
        items.length = 0;
        for (const k of koros) {
          if (!still && !k.old) stepSlime(k.slime, dt * slow);
          else k.slime.t += dt * slow;
          const s = k.slime;
          // the face: blink now and then, happy for a moment after a poke or a big landing
          const happy = s.t - s.pokedAt < 0.9 || (s.t - s.landedAt < 0.35 && s.landed > 2.6);
          const blink = ((s.t * 0.9 + s.seed * 0.37) % 3.1) < 0.12;
          const cell = k.sprite.cells[happy ? 'happy' : blink ? 'blink' : 'open'];
          const base: SlimeItem = { x: k.u * W, y: k.v * H, height: k.size * H, aspect: k.sprite.aspect, cell, body: k.sprite.body };
          if (still) items.push(base);
          else if (k.old) items.push({ ...base, old: oldHop(s.t, s.seed) });
          else items.push({ ...base, pose: poseOf(s) });
        }
        batch!.draw(items, dpr);
        frames++;
        acc += dt;
        if (acc >= 0.5) {
          setInfo({ fps: Math.round(frames / acc), n: koros.length, draws: batch!.draws, ready: true, err: '' });
          frames = 0;
          acc = 0;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })().catch((e) => setInfo((s) => ({ ...s, err: String(e) })));

    // touch: tap = poke, drag = stretch toward the finger
    let grabbed: Koro | null = null;
    let start: [number, number] = [0, 0];
    let moved = false;
    const hit = (px: number, py: number): Koro | null => {
      const W = box.clientWidth;
      const H = box.clientHeight;
      for (let i = koros.length - 1; i >= 0; i--) {
        const k = koros[i];
        if (k.old) continue;
        const h = k.size * H;
        const w = h * k.sprite.aspect;
        if (Math.abs(px - k.u * W) < w * 0.55 && py < k.v * H + h * 0.1 && py > k.v * H - h * 1.1) return k;
      }
      return null;
    };
    const pos = (e: PointerEvent): [number, number] => {
      const r = box.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      const [px, py] = pos(e);
      grabbed = hit(px, py);
      start = [px, py];
      moved = false;
      if (grabbed) box.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!grabbed) return;
      const [px, py] = pos(e);
      const h = grabbed.size * box.clientHeight;
      if (Math.hypot(px - start[0], py - start[1]) > 6) moved = true;
      if (moved) hold(grabbed.slime, [(px - start[0]) / h, -(py - start[1]) / h]);
    };
    const up = (e: PointerEvent) => {
      if (!grabbed) return;
      const [px, py] = pos(e);
      const H = box.clientHeight;
      const h = grabbed.size * H;
      if (moved) hold(grabbed.slime, null);
      else poke(grabbed.slime, Math.max(-1, Math.min(1, (px - grabbed.u * box.clientWidth) / (h * 0.5))), Math.max(0, Math.min(1, (grabbed.v * H - py) / h)));
      grabbed = null;
    };
    box.addEventListener('pointerdown', down);
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    setLabelsState(() => labels);
    const lt = window.setInterval(() => setLabelsState(labels.slice()), 600);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.clearInterval(lt);
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', up);
      batch?.dispose();
    };
  }, []);


  return (
    <div ref={wrap} className="fixed inset-0 overflow-hidden bg-[#1a1424]" style={{ touchAction: 'none', userSelect: 'none' }} data-testid="kororin-slime" data-ready={info.ready ? '1' : '0'} data-fps={info.fps}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ac/stage/saturn.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" draggable={false} />
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {labelsState.map((l) => (
        <div key={l.text + l.u} className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-sm bg-[#1b1326]/75 px-2 py-0.5 text-[12px] font-bold text-[#f3e6c8]" style={{ left: `${l.u * 100}%`, top: `${l.v * 100}%` }}>
          {l.text}
        </div>
      ))}
      <div className="pointer-events-none absolute left-2 top-2 rounded-sm bg-black/55 px-2 py-1 text-[11px] text-white" data-testid="kororin-slime-info">
        {info.err || `${info.n}体 ・ ${info.fps} fps ・ 描画 ${info.draws} 回`}
      </div>
    </div>
  );
}
