// A standalone copy of /lab/rig's loop for recording without the Next app (bundled with esbuild, served from
// apps/web/public). Same lib/rig code as the app. ?char=member-43&face=p1&ears=fox&view=front&clip=idle&say=0&expr=smile&zoom=1
import { RigRenderer, ROBE_COLOURS, TURN_S, type Figure } from '../../../../../../apps/web/lib/rig/gl';
import type { Clip } from '../../../../../../apps/web/lib/rig/anim';
import type { RigDef } from '../../../../../../apps/web/lib/rig/rig';
import { mouthAt, nodAt, track, type LipTrack } from '../../../../../../apps/web/lib/rig/lipsync';

const LINES = [
  { text: 'こんばんは。きょうは、つきがきれいだね。いっしょに、すこしあるこうか。', dur: 4.6 },
  { text: 'すごい！ほんとうにできたよ！みんなに、はやくみせたいな！', dur: 3.2 },
];
const q = new URLSearchParams(location.search);
const char = q.get('char') || 'member-43';
const base = `/rig/${char}`;
const face = q.get('face') || 'none';
const ears = q.get('ears') || '';
const zoom = Number(q.get('zoom') || 0);
const st: { clip: Clip; view: string; from?: Figure['from']; t: number; line?: { tr: LipTrack; t0: number }; expr?: Figure['expr']; pose?: Record<string, unknown> } = {
  clip: (q.get('clip') as Clip) || 'idle', view: q.get('view') || 'front', t: 0, expr: (q.get('expr') as Figure['expr']) || undefined,
};
declare global { interface Window { __rig?: unknown; __cmd?: (c: { clip?: Clip; view?: string; say?: number; expr?: string; t?: number }) => void; __ready?: boolean } }

(async () => {
  const def: RigDef = await fetch(`${base}/rig.json`).then((r) => r.json());
  const mask = q.get('mask') || '';
  if (ears) {
    // hood down: the member's own ears (seated in their hair, tinted to it) when made, else the shared ones
    const own = face !== 'none' ? await fetch(`${base}/faces/${face}-ears-${ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
    const add = own ?? (await fetch(`${base}/ears/${ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null));
    for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
      const v = def.views[vid];
      // `oneHead` (member-43d round 5): the member's whole head painted as one picture — it stands INSTEAD of the shared head, face window and ear parts
      const one = !!(add as { oneHead?: boolean } | null)?.oneHead;
      if (v && a && typeof a === 'object') def.views[vid] = { ...v, ...(one ? { face: undefined } : {}), bones: [...v.bones, ...(a.bones ?? [])], parts: [...(one ? v.parts.filter((p) => p.id !== 'hood' && p.id !== 'face') : v.parts), ...(a.parts ?? [])] };
    }
  }
  if (mask) {
    // a face item (mask / sunglasses): painted once on the shared body, laid over the member's face
    const add = await fetch(`${base}/masks/${mask}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
      const v = def.views[vid];
      if (v) def.views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
    }
  }
  const canvas = document.querySelector('canvas')!;
  const r = new RigRenderer(canvas, def, base);
  let faces: { view: string; part: string; src: string }[] = [];
  let at: Record<string, Partial<RigDef['views'][string]['face']>> | undefined;
  if (face !== 'none') {
    at = await fetch(`${base}/faces/${face}.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined);
    faces = Object.values(def.views).filter((v) => v.face).map((v) => ({ view: v.id, part: 'face', src: `${base}/faces/${face}-${v.id}.webp` }));
    // hood down: the member's own head and hair replace the head part on every side (the back too)
    faces = [...faces, ...Object.values(def.views).map((v) => ({ view: v.id, part: 'hood', src: `${base}/faces/${face}-${v.id}-hood.webp` }))];
    const ok = await Promise.all(faces.map((f) => fetch(f.src, { method: 'HEAD' }).then((x) => x.ok)));
    faces = faces.filter((_, i) => ok[i]);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await r.load(faces, at as any);
  const dpr = Number(q.get('dpr') || 2);
  let fixedT: number | null = q.get('t') != null ? Number(q.get('t')) : null;
  const t0 = performance.now();
  window.__cmd = (c) => {
    if (c.clip) {
      st.clip = c.clip;
      const pv = ({ fly: 'fly', wave: 'wave', point: 'reach' } as Record<string, string>)[c.clip];
      const to = pv && def.views[pv] ? pv : ['fly', 'wave', 'reach'].includes(st.view) ? 'front' : '';
      if (to && to !== st.view) { st.from = { view: st.view, t0: st.t, dir: 1 }; st.view = to; }
    }
    if (c.view && c.view !== st.view) { st.from = { view: st.view, t0: st.t, dir: 1 }; st.view = c.view; }
    if (c.say != null) st.line = { tr: track(LINES[c.say].text, LINES[c.say].dur, { seed: c.say + 1 }), t0: st.t };
    if (c.expr !== undefined) st.expr = (c.expr || undefined) as Figure['expr'];
    if (c.t != null) fixedT = c.t;
  };
  if (q.get('say')) window.__cmd({ say: Number(q.get('say')) });
  if (q.get('clip')) { const c = q.get('clip') as Clip; st.clip = 'idle'; window.__cmd({ clip: c }); st.from = undefined; }
  const loop = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    st.t = fixedT ?? (performance.now() - t0) / 1000;
    if (st.from && st.t - st.from.t0 > TURN_S) st.from = undefined;
    let vw = st.view;
    if (st.clip === 'walk' && def.views.walk1 && !st.from) vw = `walk${1 + (Math.floor(st.t * 6) % 4)}`;
    const ln = st.line;
    const lt = ln ? st.t - ln.t0 : 0;
    if (ln && lt > ln.tr.dur + 0.6) st.line = undefined;
    const speech = ln ? mouthAt(ln.tr, lt) : undefined;
    const nod = ln ? nodAt(ln.tr, lt) : 0;
    // zoom: the front face window ~55 % of the width, its centre at 45 % of the height
    const fv = def.views.front;
    const fb = fv.parts.find((p) => p.id === 'face');
    let fh = Math.min(h * 0.8, w * 1.6);
    let fy = h * 0.93;
    if (zoom && fb) {
      const s = (w * 0.55) / fb.w;
      fh = def.height * s;
      fy = h * 0.45 + (fv.ground - (fb.y + fb.h / 2)) * s;
    }
    const n = Number(q.get('n') || 1);
    const figs: Figure[] = [];
    if (n === 1) figs.push({ view: vw, clip: st.clip, x: w / 2, y: fy, height: fh, ink: false, from: st.from, seed: 1, speech, nod, expr: st.expr, robe: ROBE_COLOURS[q.get('robe') || 'red'] ?? undefined });
    else for (let i = 0; i < n; i++) figs.push({ view: 'front', clip: (['idle', 'talk', 'wave', 'tilt'] as Clip[])[i % 4], x: ((i % 5) + 0.5) / 5 * w, y: (Math.floor(i / 5) + 0.95) / Math.ceil(n / 5) * h, height: h / Math.ceil(n / 5) * 0.88, seed: i + 1 });
    r.render(figs, st.t, dpr);
    window.__rig = { ...r.stats, speech, view: vw };
    window.__ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();
