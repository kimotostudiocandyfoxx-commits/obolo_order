'use client';

/**
 * client 2026-12-14 — planet minis, the third way (lib/rig/minis3.ts): the member's PAINTED mini (today's production
 * minis, made once per planet visited) moves as a whole picture; a tap brings the camera in, ink swirls round it and it
 * becomes the member's 4.3-head figure (lib/rig, member-43), which moves freely; 〔もどる〕 or a tap outside reverses it.
 *   /lab/minis3?p=jupiter|mars|saturn   the planet (its home painting and its sample minis)
 *   ?n=10|20|30                         how many minis (fps into window.__m3b)
 */
import { useEffect, useRef, useState } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import type { Clip } from '@/lib/rig/anim';
import { RigRenderer, ROBE_COLOURS, TURN_S, type Figure } from '@/lib/rig/gl';
import type { RigDef } from '@/lib/rig/rig';
import { mouthAt, nodAt, track, type LipTrack } from '@/lib/rig/lipsync';
import { crowd, drawSwirl, makeSwirl, MiniCrowd, MOTION, TF, tfAt, type MiniDraw, type Swirl, type TfState } from '@/lib/rig/minis3';

type Planet = 'jupiter' | 'mars' | 'saturn';
const PLANETS: Planet[] = ['jupiter', 'mars', 'saturn'];
const NAMES: Record<Planet, string> = { jupiter: '木星', mars: '火星', saturn: '土星' };
// the swirl's paints: the planet's own palette, plus the member's robe colour
const PALETTE: Record<Planet, string[]> = {
  jupiter: ['#2f5d3a', '#c9a440', '#efe4bf', '#6f8f3e', '#1f3a2a'],
  mars: ['#43275f', '#c2416b', '#f0b37e', '#22264f', '#e9d6c0'],
  saturn: ['#7d4f26', '#d9a441', '#f3e2b8', '#5b3a5e', '#2b2140'],
};
// three synthetic members (rig faces p1–p3) — their robe colour and ears
const MEMBERS = [
  { face: 'p1', robe: 'cobalt', ears: 'fox', hex: '#2d4fb8' },
  { face: 'p2', robe: 'teal', ears: 'cat', hex: '#1f8a83' },
  { face: 'p3', robe: 'violet', ears: 'hamster', hex: '#7b4fb0' },
] as const;
const LINE = { text: 'やっほー！ここが、わたしのほしだよ。いっしょにあそぼう！', dur: 3.6 };
const BASE = '/rig/member-43';

declare global {
  interface Window {
    __m3b?: { ready: boolean; fps: number; draws: number; n: number; mode: string };
    __m3cmd?: (c: { tap?: number; back?: boolean; say?: boolean; wave?: boolean; turn?: boolean }) => void;
  }
}

export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q ? <Lab q={q} /> : <main style={{ position: 'fixed', inset: 0, background: '#120f24' }} />;
}

async function loadRig(canvas: HTMLCanvasElement, m: (typeof MEMBERS)[number]): Promise<RigRenderer> {
  const def: RigDef = await fetch(`${BASE}/rig.json`).then((r) => r.json());
  const add = await fetch(`${BASE}/ears/${m.ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
    const v = def.views[vid];
    if (v) def.views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
  }
  const r = new RigRenderer(canvas, def, BASE);
  const wanted = Object.values(def.views).filter((v) => v.face).map((v) => ({ view: v.id, part: 'face', src: `${BASE}/faces/${m.face}-${v.id}.webp` }));
  const ok = await Promise.all(wanted.map((f) => fetch(f.src, { method: 'HEAD' }).then((x) => x.ok).catch(() => false)));
  const faces = wanted.filter((_, i) => ok[i]);
  try {
    const at = faces.length ? await fetch(`${BASE}/faces/${m.face}.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined) : undefined;
    await r.load(faces, at);
  } catch {
    await r.load();
  }
  return r;
}

function Lab({ q }: { q: URLSearchParams }) {
  const planet = (PLANETS.includes(q.get('p') as Planet) ? q.get('p') : 'jupiter') as Planet;
  const n = Math.max(1, Math.min(30, Number(q.get('n')) || 10));
  const stage = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLImageElement>(null);
  const miniC = useRef<HTMLCanvasElement>(null);
  const inkC = useRef<HTMLCanvasElement>(null);
  const figC = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];
  const [mode, setMode] = useState<'home' | 'in' | 'fig' | 'out'>('home');
  const [fps, setFps] = useState(0);
  const [err, setErr] = useState('');
  const cmd = useRef<NonNullable<Window['__m3cmd']>>(() => undefined);

  useEffect(() => {
    const st = stage.current;
    const mc = miniC.current;
    const ic = inkC.current;
    if (!st || !mc || !ic) return;
    let dead = false;
    let raf = 0;
    let crowdR: MiniCrowd;
    try {
      crowdR = new MiniCrowd(mc, MOTION[planet]);
    } catch (e) {
      setErr(String(e));
      return;
    }
    const ictx = ic.getContext('2d')!;
    const rigs: (RigRenderer | null)[] = [null, null, null];
    const swirls: Swirl[] = [];
    // the scene's state (kept out of React: it changes every frame)
    const S = {
      t: 0,
      mode: 'home' as 'home' | 'in' | 'fig' | 'out',
      t0: 0,
      target: -1,
      hops: [] as number[],
      cam: { x: 0, y: 0, z: 1 },
      fig: { view: 'q3', clip: 'idle' as Clip, from: undefined as Figure['from'], waveUntil: 0, line: undefined as { tr: LipTrack; t0: number } | undefined, expr: undefined as Figure['expr'] },
    };
    const turn = (v: string) => {
      if (v === S.fig.view) return;
      const order = ['back', 'side', 'q3', 'front'];
      S.fig.from = { view: S.fig.view, t0: S.t, dir: (order.indexOf(v) > order.indexOf(S.fig.view) ? 1 : -1) as 1 | -1 };
      S.fig.view = v;
    };
    const spots = crowd(n, 1, 11 + n);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let frames = 0;
    let fpsT = 0;

    const start = (i: number) => {
      if (S.mode !== 'home' || i < 0) return;
      S.target = i;
      S.hops[i] = S.t;
      S.mode = 'in';
      S.t0 = S.t + 0.12; // the hop leads, then the camera moves
      S.fig = { view: 'q3', clip: 'idle', from: undefined, waveUntil: 0, line: undefined, expr: undefined };
      setMode('in');
    };
    const back = () => {
      if (S.mode !== 'fig') return;
      S.mode = 'out';
      S.t0 = S.t;
      S.fig.line = undefined;
      if (S.fig.view !== 'q3') turn('q3');
      setMode('out');
    };
    cmd.current = (c) => {
      if (c.tap != null) start(c.tap);
      if (c.back) back();
      if (c.say && S.mode === 'fig') S.fig.line = { tr: track(LINE.text, LINE.dur, { seed: 3 }), t0: S.t };
      if (c.wave && S.mode === 'fig') {
        S.fig.clip = 'tilt';
        S.fig.expr = 'smile';
        S.fig.waveUntil = S.t + 1.8;
      }
      if (c.turn && S.mode === 'fig') turn(S.fig.view === 'front' ? 'q3' : 'front');
    };
    window.__m3cmd = (c) => cmd.current(c);

    (async () => {
      try {
        const imgs = await Promise.all(
          Array.from({ length: 8 }, (_, i) =>
            new Promise<HTMLImageElement>((res, rej) => {
              const im = new Image();
              im.onload = () => res(im);
              im.onerror = rej;
              im.src = `/ac/sample/${planet}/p${i + 1}.webp`;
            }),
          ),
        );
        const ids = imgs.map((im) => crowdR.add(im));
        const aspects = imgs.map((im) => im.naturalWidth / im.naturalHeight);
        // the swirl's strokes: brush-atlas frames tinted in the planet's palette and each member's robe colour
        try {
          const atlas = await loadBrushAtlas();
          const names = [...(atlas.byKind.dry ?? []).slice(0, 4), ...(atlas.byKind.thin ?? []).slice(0, 3), ...(atlas.byKind.feather ?? []).slice(0, 2), ...(atlas.byKind.sweep ?? []).slice(0, 2), ...(atlas.byKind.bold ?? []).slice(0, 2)];
          MEMBERS.forEach((m, mi) => {
            const cols = [...PALETTE[planet], m.hex, m.hex];
            const sprites = names.flatMap((nm, k) => atlas.tint(nm, cols[k % cols.length]) ?? []);
            swirls[mi] = makeSwirl(sprites, 130, 101 + mi);
          });
        } catch {
          /* no atlas: the swap still happens, without the ink */
        }
        // the three members' figures: loaded once, kept ready
        await Promise.all(
          MEMBERS.map(async (m, i) => {
            const c = figC[i].current;
            if (!c) return;
            rigs[i] = await loadRig(c, m);
          }),
        );
        if (dead) return;
        const T0 = performance.now();
        const loop = () => {
          const w = st.clientWidth;
          const h = st.clientHeight;
          for (const c of [mc, ic, ...figC.map((r) => r.current!)]) {
            if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
            if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
          }
          S.t = (performance.now() - T0) / 1000;
          // the transformation's time (reversed on the way back)
          const k = S.t - S.t0;
          let tf: TfState | null = null;
          if (S.mode === 'in') {
            tf = tfAt(Math.max(0, k));
            if (k > TF.out - 0.12 && S.fig.view === 'q3' && !S.fig.from) turn('front'); // the figure turns to you
            if (k > TF.end) {
              S.mode = 'fig';
              setMode('fig');
              // a greeting: a smile and a little head tilt (the painted wave pose has no ears yet — member-look round 2)
              S.fig.clip = 'tilt';
              S.fig.expr = 'smile';
              S.fig.waveUntil = S.t + 1.8;
            }
          } else if (S.mode === 'out') {
            tf = tfAt(Math.max(0, TF.end - k));
            if (k > TF.end) {
              S.mode = 'home';
              setMode('home');
              S.target = -1;
            }
          } else if (S.mode === 'fig') tf = tfAt(TF.end + 1);
          if (S.fig.waveUntil && S.t > S.fig.waveUntil) {
            S.fig.waveUntil = 0;
            S.fig.clip = 'idle';
            S.fig.expr = undefined;
          }
          if (S.fig.from && S.t - S.fig.from.t0 > TURN_S) S.fig.from = undefined;

          // the minis in world space (= the screen at camera 1)
          const draws: MiniDraw[] = spots.map((sp, i) => {
            const img = ids[i % ids.length];
            const hh = sp.h * h;
            return { img, x: sp.x * w, y: sp.y * h, w: hh * aspects[i % ids.length], h: hh, seed: sp.seed, flip: sp.flip, hop: S.hops[i] != null ? S.t - S.hops[i] : 99, alpha: 1, scale: 1 };
          });
          // the camera: toward the tapped mini (its feet low and centred), never past the painting's edge
          const tg = S.target >= 0 ? draws[S.target] : null;
          const zMax = Math.min(2.4, Math.max(1.7, (0.42 * h) / (tg?.h || 1)));
          let cx = w / 2;
          let cy = h / 2;
          let z = 1;
          if (tg && tf) {
            const zt = zMax;
            const ctx = tg.x - 0;
            const cty = tg.y - (0.86 * h - h / 2) / zt;
            const clx = Math.min(Math.max(ctx, w / (2 * zt)), w - w / (2 * zt));
            const cly = Math.min(Math.max(cty, h / (2 * zt)), h - h / (2 * zt));
            const c = tf.cam;
            z = 1 + (zt - 1) * c;
            cx = w / 2 + (clx - w / 2) * c;
            cy = h / 2 + (cly - h / 2) * c;
          }
          S.cam = { x: cx, y: cy, z };
          if (bg.current) bg.current.style.transform = `translate(${w / 2}px, ${h / 2}px) scale(${z}) translate(${-cx}px, ${-cy}px)`;
          const scr = draws.map((d, i) => {
            const sx = (d.x - cx) * z + w / 2;
            const sy = (d.y - cy) * z + h / 2;
            const isT = i === S.target && tf;
            // the others step back while the camera is in: they fade so the figure has the stage
            const back = tf && !isT ? 1 - 0.85 * tf.cam : 1;
            return { ...d, x: sx, y: sy, w: d.w * z, h: d.h * z, alpha: isT ? tf!.mini.a : back, scale: isT ? tf!.mini.s : 1 };
          });
          crowdR.render(scr, S.t, dpr);

          // the swirl and the figure
          ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ictx.clearRect(0, 0, w, h);
          const mi = S.target >= 0 ? S.target % MEMBERS.length : -1;
          figC.forEach((r, i) => {
            if (r.current && i !== mi) r.current.style.opacity = '0';
          });
          if (tf && mi >= 0) {
            const t2 = scr[S.target];
            const figH = Math.min(h * 0.6, w * 1.05);
            const gk = Math.max(tf.fig.a, 1 - tf.mini.a);
            const R = t2.h * 0.95 * (1 - gk) + figH * 0.5 * gk;
            const ccx = t2.x;
            const ccy = t2.y - t2.h * 0.5 * (1 - gk) - figH * 0.5 * gk;
            if (swirls[mi]) drawSwirl(ictx, swirls[mi], ccx, ccy, R, tf.ink, S.t, 0.9 + 0.9 * Math.max(tf.fig.a, tf.ink.burst));
            const rig = rigs[mi];
            const fc = figC[mi].current;
            if (rig && fc) {
              if (tf.fig.a > 0.002) {
                const ln = S.fig.line;
                const lt = ln ? S.t - ln.t0 : 0;
                if (ln && lt > ln.tr.dur + 0.5) S.fig.line = undefined;
                const m = MEMBERS[mi];
                const rc = ROBE_COLOURS[m.robe];
                const fy = Math.min(h * 0.95, t2.y + 0.02 * h);
                rig.render(
                  [{ view: S.fig.view, clip: S.fig.clip, x: t2.x, y: fy, height: figH, ink: true, seed: 3 + mi, from: S.fig.from, speech: ln ? mouthAt(ln.tr, lt) : undefined, nod: ln ? nodAt(ln.tr, lt) : 0, robe: rc ?? undefined, expr: ln ? undefined : S.fig.expr }],
                  S.t,
                  dpr,
                );
                fc.style.opacity = String(tf.fig.a);
                fc.style.transformOrigin = `${t2.x}px ${fy}px`;
                fc.style.transform = `translateY(${tf.fig.rise * 18}px) scale(${tf.fig.s})`;
              } else fc.style.opacity = '0';
            }
          }

          frames++;
          if (S.t - fpsT >= 0.5) {
            const f = frames / (S.t - fpsT);
            frames = 0;
            fpsT = S.t;
            setFps(f);
            window.__m3b = { ready: true, fps: f, draws: crowdR.draws, n, mode: S.mode };
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (e) {
        setErr(String(e));
      }
    })();

    // a tap: on a mini → transform; outside the figure while it's out → back
    const onTap = (ev: PointerEvent) => {
      const r = st.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const py = ev.clientY - r.top;
      if (S.mode === 'fig') {
        if ((ev.target as HTMLElement).closest('button')) return;
        const w = st.clientWidth;
        const h = st.clientHeight;
        const near = Math.abs(px - w / 2) < w * 0.28 && py > h * 0.25;
        if (!near) back();
        return;
      }
      if (S.mode !== 'home') return;
      const w = st.clientWidth;
      const h = st.clientHeight;
      let best = -1;
      let bd = Infinity;
      spots.forEach((sp, i) => {
        const hh = sp.h * h;
        const fx = sp.x * w;
        const fy = sp.y * h;
        if (px > fx - hh * 0.55 && px < fx + hh * 0.55 && py > fy - hh && py < fy + hh * 0.08) {
          const d = Math.hypot(px - fx, py - (fy - hh / 2));
          if (sp.y > (spots[best]?.y ?? -1) || d < bd) {
            best = i;
            bd = d;
          }
        }
      });
      if (best >= 0) start(best);
    };
    st.addEventListener('pointerdown', onTap);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      st.removeEventListener('pointerdown', onTap);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet, n]);

  return (
    <main style={{ position: 'fixed', inset: 0, background: '#120f24', color: '#f3ead8', fontFamily: 'serif', overflow: 'hidden', touchAction: 'manipulation' }}>
      <div ref={stage} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={bg} src={`/ac/stage/${planet}.webp`} alt="" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: 'cover', transformOrigin: '0 0', willChange: 'transform' }} />
        <canvas ref={miniC} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        <canvas ref={inkC} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
        {figC.map((r, i) => (
          <canvas key={i} ref={r} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0 }} />
        ))}
      </div>
      <div style={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 6 }}>
        {PLANETS.map((p) => (
          <a key={p} href={`/lab/minis3?p=${p}&n=${n}`} style={btn(p === planet)}>
            {NAMES[p]}
          </a>
        ))}
      </div>
      {mode === 'home' && <p style={{ position: 'absolute', bottom: 18, width: '100%', textAlign: 'center', margin: 0, fontSize: 14, opacity: 0.85, textShadow: '0 1px 4px #000' }}>ミニキャラをタップ</p>}
      {mode === 'fig' && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button style={btn(false)} onClick={() => cmd.current({ say: true })}>話す</button>
          <button style={btn(false)} onClick={() => cmd.current({ wave: true })}>にっこり</button>
          <button style={btn(false)} onClick={() => cmd.current({ turn: true })}>ふりむく</button>
          <button style={btn(true)} onClick={() => cmd.current({ back: true })}>もどる</button>
        </div>
      )}
      {err && <p style={{ position: 'absolute', top: 40, left: 8, color: '#f99' }}>{err}</p>}
      <p style={{ position: 'absolute', top: 10, right: 10, margin: 0, fontSize: 11, opacity: 0.6 }} data-fps={fps.toFixed(1)}>
        {fps.toFixed(0)} fps · {n}
      </p>
    </main>
  );
}

const btn = (on: boolean): React.CSSProperties => ({
  padding: '7px 12px',
  borderRadius: 4,
  border: '1px solid rgba(243,234,216,0.4)',
  background: on ? 'rgba(122,31,34,0.85)' : 'rgba(20,16,36,0.6)',
  color: '#f3ead8',
  fontSize: 13,
  textDecoration: 'none',
});
