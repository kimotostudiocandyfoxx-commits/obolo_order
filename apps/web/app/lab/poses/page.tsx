'use client';

/**
 * client 2026-12-14 — the member's pose library (lib/rig/poses.ts, design/spec/member-poses.md): ~50 painted poses played
 * on any member at ¥0 (their face pasted, their robe colour, their ears), with a brush wipe in and out and an accent.
 *   /lab/poses                     pick a category and a pose
 *   ?face=p1|p2|…                  the member (synthetic people)
 *   ?ears=fox|cat|rabbit|bear|hamster
 *   ?robe=red|teal|cobalt|…        the robe colour
 *   ?auto=1                        every pose in turn (the reel); ?view=q3 the 3/4 paintings where there are
 *   ?say=…                         a chat line: the poses its words and feeling call (posesFor)
 */
import { useEffect, useRef, useState } from 'react';
import { RigRenderer, ROBE_COLOURS, TURN_S, type Figure } from '@/lib/rig/gl';
import type { RigDef } from '@/lib/rig/rig';
import { loadPoses, mergeViewAdds, playPose, poseEars, poseFaceSwaps, posesFor, withPoses, type PoseLib, type PoseRun } from '@/lib/rig/poses';

declare global {
  interface Window {
    __poses?: { ready: boolean; pose: string; n: number };
    __poseCmd?: (id: string) => void;
  }
}

export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q ? <Lab q={q} /> : <main style={{ position: 'fixed', inset: 0, background: '#f1e8d8' }} />;
}

function Lab({ q }: { q: URLSearchParams }) {
  const base = '/rig/member-43';
  const face = q.get('face') || 'p1';
  const ears = q.get('ears') || 'fox';
  const robe = ROBE_COLOURS[q.get('robe') || 'red'] ?? undefined;
  const auto = q.get('auto') === '1';
  const view = (q.get('view') as 'front' | 'q3') || 'front';
  const ref = useRef<HTMLCanvasElement>(null);
  const [lib, setLib] = useState<PoseLib | null>(null);
  const [def, setDef] = useState<RigDef | null>(null);
  const [cat, setCat] = useState('doya');
  const [now, setNow] = useState('');
  const [err, setErr] = useState('');
  const cmd = useRef<(id: string) => void>(() => undefined);

  useEffect(() => {
    (async () => {
      const d = (await fetch(`${base}/rig.json`).then((r) => r.json())) as RigDef;
      const l = await loadPoses(base);
      const withEars = mergeViewAdds(mergeViewAdds(withPoses(d, l), await fetch(`${base}/ears/${ears}.json`).then((r) => (r.ok ? r.json() : {}))), await poseEars(base, ears));
      setLib(l);
      setDef(withEars);
    })().catch((e) => setErr(String(e)));
  }, [ears]);

  useEffect(() => {
    if (!def || !lib || !ref.current) return;
    const canvas = ref.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let r: RigRenderer;
    try {
      r = new RigRenderer(canvas, def, base);
    } catch (e) {
      setErr(String(e));
      return;
    }
    let raf = 0;
    let dead = false;
    (async () => {
      const wanted = [
        { view: 'front', part: 'face', src: `${base}/faces/${face}-front.webp` },
        ...poseFaceSwaps(lib, base, face).filter((s) => def.views[s.view]),
      ];
      const ok = await Promise.all(wanted.map((f) => fetch(f.src, { method: 'HEAD' }).then((x) => x.ok).catch(() => false)));
      try {
        const at = await fetch(`${base}/faces/${face}.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined);
        await r.load(wanted.filter((_, i) => ok[i]), at);
      } catch {
        await r.load();
      }
      if (dead) return;
      const t0 = performance.now();
      const fig: Figure = { view: 'front', clip: 'idle', x: 0, y: 0, height: 0, seed: 1, ink: true, robe };
      let run: PoseRun | null = null;
      const t = () => (performance.now() - t0) / 1000;
      cmd.current = (id: string) => {
        if (!lib.poses[id]) return;
        if (run) fig.view = 'front';
        run = playPose(fig, id, { lib, view, hold: auto ? 1.9 : 2.8 }, t());
        setNow(id);
        window.__poses = { ready: true, pose: id, n: Object.keys(lib.poses).length };
      };
      window.__poseCmd = (id) => cmd.current(id);
      const ids = Object.keys(lib.poses);
      const said = q.get('say') ? posesFor(lib, q.get('say') || '', undefined) : [];
      let next = 0;
      const loop = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        const tt = t();
        const fh = Math.min(h * 0.52, w * 1.15);
        if (!run) {
          fig.x = w / 2;
          fig.y = h * 0.72; // above the picker
          fig.height = fh;
          const list = said.length ? said : auto ? ids : [];
          if (list.length && tt > 0.6) cmd.current(list[next++ % list.length]);
        }
        if (run && !run.update(tt)) run = null;
        if (fig.from && tt - fig.from.t0 > TURN_S) fig.from = undefined;
        r.render([fig], tt, dpr);
        window.__poses = { ready: true, pose: run?.pose ?? '', n: ids.length };
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [def, lib, face]); // eslint-disable-line react-hooks/exhaustive-deps

  const ps = lib ? Object.entries(lib.poses).filter(([, m]) => m.cat === cat) : [];
  return (
    <main style={{ position: 'fixed', inset: 0, background: 'radial-gradient(ellipse at 50% 40%, #f7efe0, #e3d6bd)', overflow: 'hidden' }}>
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <div style={{ position: 'absolute', left: 12, top: 12, font: '700 15px/1.3 "Zen Maru Gothic", sans-serif', color: '#3a2618' }}>
        {now ? lib?.poses[now]?.ja : 'ポーズ集'} {err}
      </div>
      {!auto && lib && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '8px 10px calc(env(safe-area-inset-bottom) + 10px)', background: 'rgba(40,26,16,.08)' }}>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6 }}>
            {Object.entries(lib.cats).map(([k, v]) => (
              <button key={k} onClick={() => setCat(k)} style={{ flex: 'none', minHeight: 36, padding: '0 12px', borderRadius: 18, border: 'none', background: cat === k ? '#3a2618' : '#efe3cc', color: cat === k ? '#f6ecd8' : '#3a2618', font: '700 13px "Zen Maru Gothic", sans-serif' }}>
                {v}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {ps.map(([id, m]) => (
              <button key={id} data-testid={`pose-${id}`} onClick={() => cmd.current(id)} style={{ minHeight: 44, padding: '0 12px', borderRadius: 10, border: '1px solid #b89c74', background: now === id ? '#f6d9a8' : '#fbf5ea', color: '#3a2618', font: '600 13px "Zen Maru Gothic", sans-serif' }}>
                {m.ja}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
