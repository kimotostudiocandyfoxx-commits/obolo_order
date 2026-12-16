'use client';

/**
 * client 2026-12-14 — 「服と顔をコードで自由に動かす」: the painted rig prototype. A KIMORIN-hood member painted once per view,
 * cut into parts and moved in code (lib/rig): breathing, cloth sway, blink, mouth, wave, point, walk, fly, view turns.
 *   /lab/rig                      one figure, the buttons pick the motion and the view
 *   ?char=member-a|member-b       which rig (a: about 5 heads, b: about 4 heads)
 *   ?n=5|20                       that many figures (the benchmark: fps into window.__rig)
 *   ?face=p1|p2|none              a synthetic person's face in the face window
 *   ?bg=0                         no backdrop
 *   ?head=1.15                    the head scaled in code (a bigger, cuter head at no cost)
 *   ?ears=fox|cat|rabbit|bear     animal ears on the hood (front view; their own bones twitch now and then)
 *   ?mark=star|moon               a small painted emblem on the hood (a "this is a character" marker, no ears)
 *   ?body=0.95,1.08               the body scaled in code about the feet (slimmer / longer), the head kept at ?head
 *   ?arm=1.1&hand=1.3&neck=24     longer arms / bigger hands / a shorter neck (head set down, view px) in code
 *   ?swap=p1-s2                   any parts swapped from public/rig/<char>/swaps/<id>.json ({ parts: [{ view, part, src }], at })
 *                                 — the hood-down member's own head and hair (body C, the likeness lab)
 *   ?face=p1-s2                   the likeness lab's faces: person p1|p2|p8, style s1 close … s4 full character
 */
import { useEffect, useRef, useState } from 'react';
import { loadBrushAtlas } from '@/lib/brush/atlas';
import type { Clip } from '@/lib/rig/anim';
import { RigRenderer, TURN_S, type Figure, type RigStats } from '@/lib/rig/gl';
import type { RigDef } from '@/lib/rig/rig';
import { mouthAt, nodAt, track, type LipTrack } from '@/lib/rig/lipsync';

// member look 4.3 (client 2026-12-14): two lines to watch the lip sync — a calm one and an excited one (no audio here:
// the voice's length is the line's natural Japanese pace, ~6.5 morae a second calm, ~7.5 excited)
const LINES: { label: string; text: string; dur: number }[] = [
  { label: '落ち着いて話す', text: 'こんばんは。きょうは、つきがきれいだね。いっしょに、すこしあるこうか。', dur: 4.6 },
  { label: '元気に話す', text: 'すごい！ほんとうにできたよ！みんなに、はやくみせたいな！', dur: 3.2 },
];
const EXPRS = [['smile', '笑う'], ['surprise', '驚く'], ['sad', '悲しい']] as const;

declare global {
  interface Window {
    __rig?: RigStats & { ready: boolean; n: number };
    __rigCmd?: (c: { clip?: Clip; view?: string; say?: number; expr?: Figure['expr'] | '' }) => void;
  }
}

const CLIPS: [Clip, string][] = [
  ['idle', '立つ'],
  ['talk', '話す'],
  ['tilt', '首をかしげる'],
  ['wave', '手をふる'],
  ['point', '指さす'],
  ['walk', '歩く'],
  ['fly', '飛ぶ'],
];
const VIEW_NAMES: Record<string, string> = { front: '正面', q3: 'ななめ', side: '横', back: '後ろ', fly: '飛ぶ', sit: '座る', point: '指さし', wave: '手をふる絵', reach: '指さしの絵' };

export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q ? <Lab q={q} /> : <main style={{ position: 'fixed', inset: 0, background: '#1a1530' }} />;
}

function Lab({ q }: { q: URLSearchParams }) {
  const char = q.get('char') || 'member-a';
  const n = Math.max(1, Math.min(40, Number(q.get('n')) || 1));
  const face = q.get('face') || 'p1';
  const bg = q.get('bg') !== '0';
  const head = Number(q.get('head')) || 1;
  // ?body=0.95,1.08 — a slimmer / longer body in code (the proportion lab's body C)
  const body = (q.get('body') || '1,1').split(',').map(Number).slice(0, 2) as [number, number];
  const swap = q.get('swap') || '';
  // ?arm=1.1&hand=1.3 — longer arms / bigger hands in code (body C against the measured proportions)
  const limbs = { arm: Number(q.get('arm')) || 1, hand: Number(q.get('hand')) || 1, neck: Number(q.get('neck')) || 0 };
  const ears = q.get('ears') || q.get('mark') || '';
  const base = `/rig/${char}`;
  const ref = useRef<HTMLCanvasElement>(null);
  const [def, setDef] = useState<RigDef | null>(null);
  const [clip, setClip] = useState<Clip>((q.get('clip') as Clip) || 'idle');
  const [view, setView] = useState(q.get('view') || 'front');
  const [stats, setStats] = useState<RigStats | null>(null);
  const [err, setErr] = useState('');
  const [expr, setExpr] = useState<Figure['expr']>((q.get('expr') as Figure['expr']) || undefined);
  const state = useRef<{ clip: Clip; view: string; from?: Figure['from']; t: number; line?: { tr: LipTrack; t0: number }; expr?: Figure['expr'] }>({ clip, view, t: 0 });
  const say = (i: number) => {
    const s = state.current;
    const l = LINES[i];
    s.line = { tr: track(l.text, l.dur, { seed: i + 1 }), t0: s.t };
  };
  const pickExpr = (e: Figure['expr']) => {
    state.current.expr = state.current.expr === e ? undefined : e;
    setExpr(state.current.expr);
  };

  useEffect(() => {
    fetch(`${base}/rig.json`)
      .then((r) => r.json())
      .then(async (d: RigDef) => {
        // ears / emblem: extra bones and parts merged into a view (public/rig/<char>/ears/<id>.json)
        if (ears) {
          // hood down: the member's own ears (seated in their hair, tinted to it) when made, else the shared ones
          const own = face !== 'none' ? await fetch(`${base}/faces/${face}-ears-${ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
          const add = own ?? (await fetch(`${base}/ears/${ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null));
          for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
            const v = d.views[vid];
            // `oneHead` (member-43d round 5): the member's whole head painted as one picture — it stands INSTEAD of the shared head, face window and ear parts
            const one = !!(add as { oneHead?: boolean } | null)?.oneHead;
            if (v && a && typeof a === 'object') d.views[vid] = { ...v, ...(one ? { face: undefined } : {}), bones: [...v.bones, ...(a.bones ?? [])], parts: [...(one ? v.parts.filter((p) => p.id !== 'hood' && p.id !== 'face') : v.parts), ...(a.parts ?? [])] };
          }
        }
        // ?mask=<id>: a face item painted once on the shared body (member-43/masks), laid over the member's face
        const mask = q.get('mask');
        if (mask) {
          const add = await fetch(`${base}/masks/${mask}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
            const v = d.views[vid];
            if (v) d.views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
          }
        }
        setDef(d);
      })
      .catch((e) => setErr(String(e)));
  }, [base, ears, face]); // eslint-disable-line react-hooks/exhaustive-deps

  // a view turn: remember the old view; the renderer wipes it away
  const turn = (v: string) => {
    const s = state.current;
    if (v === s.view || !def?.views[v]) return;
    const order = ['back', 'side', 'q3', 'front', 'point', 'sit', 'fly'];
    const dir = order.indexOf(v) > order.indexOf(s.view) ? 1 : -1;
    s.from = { view: s.view, t0: s.t, dir: dir as 1 | -1 };
    s.view = v;
    setView(v);
  };
  // flying is its own painted pose: the figure turns into it (and back out of it) with the same brush wipe
  const pick = (c: Clip) => {
    const s = state.current;
    // member-43: a raised arm is its own painting (the bell sleeve falls by gravity) — wave / point wipe into it
    const painted: Partial<Record<Clip, string>> = { fly: 'fly', wave: 'wave', point: 'reach' };
    const pv = painted[c];
    if (pv && def?.views[pv] && (c !== 'point' || def.views.reach)) turn(pv);
    else if (['fly', 'wave', 'reach'].includes(s.view)) turn('front');
    s.clip = c;
    setClip(c);
  };

  useEffect(() => {
    if (!def || !ref.current) return;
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
      // the member's face pictures that exist (a view without one keeps the painted face)
      const wanted = face === 'none' ? [] : [
        ...Object.values(def.views).filter((v) => v.face).map((v) => ({ view: v.id, part: 'face', src: `${base}/faces/${face}-${v.id}.webp` })),
        // member-43d (hood down): the member's own head and hair on every side
        ...Object.values(def.views).map((v) => ({ view: v.id, part: 'hood', src: `${base}/faces/${face}-${v.id}-hood.webp` })),
      ];
      const ok = await Promise.all(wanted.map((f) => fetch(f.src, { method: 'HEAD' }).then((x) => x.ok).catch(() => false)));
      let faces = wanted.filter((_, i) => ok[i]);
      const sw = swap ? await fetch(`${base}/swaps/${swap}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
      if (sw) faces = [...faces, ...sw.parts.map((p: { view: string; part: string; src: string }) => ({ ...p, src: `${base}/${p.src}` }))];
      try {
        const at = sw?.at ?? (face !== 'none' ? await fetch(`${base}/faces/${face}.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined) : undefined);
        await r.load(faces, at);
      } catch {
        await r.load(); // no face picture for this person: the painted face stays
      }
      try {
        const atlas = await loadBrushAtlas();
        const names = [...(atlas.byKind.thin ?? []), ...(atlas.byKind.dry ?? [])].slice(0, 6);
        const ink = names.flatMap((nm, i) => atlas.tint(nm, i % 2 ? '#7a1f22' : '#efe2c6') ?? []);
        r.setInk(ink);
      } catch {
        /* no ink sprites: the figure still moves */
      }
      if (dead) return;
      const t0 = performance.now();
      window.__rigCmd = (c) => {
        if (c.clip) pick(c.clip);
        if (c.view) turn(c.view);
        if (c.say != null) say(c.say);
        if (c.expr !== undefined) pickExpr(c.expr || undefined);
      };
      if (q.get('say')) say(Number(q.get('say')));
      const loop = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        const s = state.current;
        s.t = (performance.now() - t0) / 1000;
        if (s.from && s.t - s.from.t0 > TURN_S) s.from = undefined;
        const figs: Figure[] = [];
        // the walk: the painted walk frames in turn (about 6 a second) while the clip bobs
        let vw = s.view;
        if (s.clip === 'walk' && def.views.walk1 && !s.from) vw = `walk${1 + (Math.floor(s.t * 6) % 4)}`;
        const ln = s.line;
        const lt = ln ? s.t - ln.t0 : 0;
        if (ln && lt > ln.tr.dur + 0.6) s.line = undefined;
        const speech = ln ? mouthAt(ln.tr, lt) : undefined;
        const nod = ln ? nodAt(ln.tr, lt) : 0;
        if (n === 1) {
          const fh = Math.min(h * (q.get('zoom') ? 2.2 : 0.72), w * (q.get('zoom') ? 3.2 : 1.25));
          const fy = q.get('zoom') ? h * 1.75 : h * 0.88;
          figs.push({ view: vw, clip: s.clip, x: w / 2, y: fy, height: fh, ink: true, from: s.from, seed: 1, head, body, limbs, speech, nod, expr: s.expr });
        } else {
          const cols = Math.ceil(Math.sqrt(n * (w / h)));
          const rows = Math.ceil(n / cols);
          const clips: Clip[] = ['idle', 'talk', 'wave', 'tilt', 'walk', 'point'];
          for (let i = 0; i < n; i++) {
            const c = i % cols;
            const rr = Math.floor(i / cols);
            figs.push({ view: 'front', clip: clips[i % clips.length], x: ((c + 0.5) / cols) * w, y: ((rr + 0.95) / rows) * h, height: (h / rows) * 0.88, seed: i * 3 + 1, ink: true, head, body, limbs });
          }
        }
        r.render(figs, s.t, dpr);
        window.__rig = { ...r.stats, ready: true, n };
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
    const iv = setInterval(() => setStats({ ...r.stats }), 500);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, base, n, face, swap, head, body[0], body[1], limbs.arm, limbs.hand, limbs.neck]);

  const views = def ? Object.keys(def.views).filter((v) => ['front', 'q3', 'side', 'back', 'sit', 'point', 'wave', 'reach'].includes(v)) : [];
  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        background: bg ? 'radial-gradient(120% 80% at 50% 20%, #3b3566 0%, #1d1838 60%, #120f24 100%)' : 'transparent',
        color: '#f3ead8',
        fontFamily: 'serif',
        overflow: 'hidden',
      }}
    >
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      {err && <p style={{ position: 'absolute', top: 8, left: 8, color: '#f99' }}>{err}</p>}
      {n === 1 && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 12, display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', padding: '0 12px' }}>
          {CLIPS.map(([c, label]) => (
            <button key={c} onClick={() => pick(c)} style={btn(c === clip)}>
              {label}
            </button>
          ))}
          {LINES.map((l, i) => (
            <button key={l.label} onClick={() => say(i)} style={btn(false)}>
              {l.label}
            </button>
          ))}
          {EXPRS.map(([e, label]) => (
            <button key={e} onClick={() => pickExpr(e)} style={btn(expr === e)}>
              {label}
            </button>
          ))}
          {views.map((v) => (
            <button key={v} onClick={() => turn(v)} style={btn(v === view)}>
              {VIEW_NAMES[v] ?? v}
            </button>
          ))}
        </div>
      )}
      {stats && (
        <p style={{ position: 'absolute', top: 6, right: 10, margin: 0, fontSize: 11, opacity: 0.6 }} data-fps={stats.fps.toFixed(1)}>
          {stats.fps.toFixed(0)} fps · {stats.ms.toFixed(1)} ms · {stats.draws} draws
        </p>
      )}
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
});
