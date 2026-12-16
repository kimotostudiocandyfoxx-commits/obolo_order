/**
 * The member's pose library (client 2026-12-14): ~50 painted poses (ドヤ, 王様, 神々しい, 決めポーズ, stylish stands,
 * reactions, greetings, feelings, comedy) painted ONCE on the shared hood body and played on any member at ¥0 — the
 * member's face is pasted onto each pose (design/style-ac/rig/m43/tools/poselib43.py), the robe takes their colour in the
 * shader, their ears are carried onto each pose's head. Additive to the member-43 rig: poses.json's views are merged in.
 *
 *   const lib = await loadPoses('/rig/member-43');           // catalogue + views
 *   const def = withPoses(rigDef, lib);                         // the rig, now with every pose as a view
 *   const run = playPose(figure, 'doya_armscross', { expression: 'smile', hold: 2.4, accent: 'bob' }, now);
 *   each frame: run.update(now)  → moves the figure (view, turn wipe, accent bob / float / pop), ends back on `back`
 */
import type { Figure } from './gl';
import type { RigDef, RigView } from './rig';

export type PoseAccent = 'bob' | 'float' | 'pop' | 'sway' | 'none';
export type PoseExpr = 'neutral' | 'smile' | 'surprise' | 'sad';

export interface PoseMeta {
  cat: string;
  /** the Japanese name shown in pickers */
  ja: string;
  mood: string[];
  /** chat words / feelings that call this pose */
  tr: string[];
  expr: PoseExpr;
  accent: PoseAccent;
  /** the views painted: `<id>` (front) and `<id>@q3` (three-quarter) */
  views: string[];
}

export interface PoseLib {
  cats: Record<string, string>;
  poses: Record<string, PoseMeta>;
  views: Record<string, RigView>;
}

export async function loadPoses(base: string): Promise<PoseLib> {
  const r = await fetch(`${base}/poses/poses.json`);
  if (!r.ok) throw new Error(`poses ${r.status}`);
  return (await r.json()) as PoseLib;
}

/** the rig with every pose added as a view (a new object; the poses' own views win over nothing — ids never clash) */
export function withPoses(def: RigDef, lib: PoseLib): RigDef {
  return { ...def, views: { ...def.views, ...lib.views } };
}

/** the member's face on every pose, in the same { view, part, src } form the lab's face swaps use */
export function poseFaceSwaps(lib: PoseLib, base: string, member: string): { view: string; part: string; src: string }[] {
  return Object.keys(lib.views).map((v) => ({ view: v, part: 'face', src: `${base}/poses/faces/${member}-${v.replace('@', '_')}.webp` }));
}

/** the member's ears on every pose (merge each view's bones and parts, like the standing views' ears) */
export async function poseEars(base: string, kind: string): Promise<Record<string, Pick<RigView, 'bones' | 'parts'>>> {
  const r = await fetch(`${base}/poses/ears/${kind}.json`);
  return r.ok ? ((await r.json()) as Record<string, Pick<RigView, 'bones' | 'parts'>>) : {};
}

export function mergeViewAdds(def: RigDef, adds: Record<string, Pick<RigView, 'bones' | 'parts'>>): RigDef {
  const views = { ...def.views };
  for (const [vid, a] of Object.entries(adds)) {
    const v = views[vid];
    if (v) views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
  }
  return { ...def, views };
}

/** the poses a chat line calls for: the trigger words first, then the mood; ties broken by a seed so it varies */
export function posesFor(lib: PoseLib, text: string, mood?: string, seed = 0): string[] {
  const t = text.toLowerCase();
  const score = (id: string, m: PoseMeta) => (m.tr.some((w) => t.includes(w.toLowerCase())) ? 2 : 0) + (mood && m.mood.includes(mood) ? 1 : 0) + ((hash(id) + seed) % 97) / 1000;
  return Object.entries(lib.poses)
    .map(([id, m]) => [id, score(id, m)] as const)
    .filter(([, s]) => s >= 1)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));

/** the accent's offset at time t into the pose: feet lift (× figure height) and a scale about the feet (tilt: for callers that can lean the figure) */
export function accentAt(a: PoseAccent, t: number): { lift: number; scale: number; tilt: number } {
  switch (a) {
    case 'bob': {
      // a confident little bounce on arrival, then a slow nod of the shoulders
      const k = Math.exp(-t * 3) * Math.sin(t * 14);
      return { lift: 0.018 * Math.max(0, k) + 0.004 * Math.sin(t * 2.2), scale: 1, tilt: 0 };
    }
    case 'float':
      // rises a little and hovers (神々しい)
      return { lift: 0.035 * ease(t / 0.8) + 0.012 * Math.sin(t * 1.4), scale: 1, tilt: 0.01 * Math.sin(t * 0.9) };
    case 'pop': {
      // a quick squash-and-stretch on arrival
      const k = Math.exp(-t * 5) * Math.sin(t * 18);
      return { lift: 0.02 * Math.max(0, k), scale: 1 + 0.05 * k, tilt: 0 };
    }
    case 'sway':
      return { lift: 0, scale: 1, tilt: 0.018 * Math.sin(t * 1.7) };
    default:
      return { lift: 0, scale: 1, tilt: 0 };
  }
}

export interface PoseRun {
  pose: string;
  /** moves the figure for this frame; false once the pose has ended and the figure is back */
  update(now: number): boolean;
}

/**
 * play a pose on a figure: the brush-wipe turn into the painted pose (gl.ts `from`), the accent while it holds, then the
 * wipe back to `back` (default the view the figure was in). `view` picks the 3/4 painting when there is one and asked.
 */
export function playPose(
  fig: Figure,
  poseId: string,
  o: { expression?: PoseExpr; hold?: number; accent?: PoseAccent; view?: 'front' | 'q3'; back?: string; lib?: PoseLib } = {},
  now: number,
): PoseRun {
  const meta = o.lib?.poses[poseId];
  const vid = o.view === 'q3' && meta?.views.includes(`${poseId}@q3`) ? `${poseId}@q3` : poseId;
  const back = o.back ?? fig.view;
  const baseY = fig.y;
  const baseH = fig.height;
  const accent = o.accent ?? meta?.accent ?? 'none';
  const hold = o.hold ?? 2.4;
  const expr = o.expression ?? meta?.expr;
  fig.from = { view: fig.view, t0: now, dir: 1 };
  fig.view = vid;
  if (expr && expr !== 'neutral') fig.expr = expr;
  const t0 = now;
  let leaving = false;
  return {
    pose: poseId,
    update(t: number) {
      const k = t - t0;
      if (!leaving && k >= hold) {
        leaving = true;
        fig.from = { view: vid, t0: t, dir: -1 };
        fig.view = back;
        fig.expr = undefined;
        fig.y = baseY;
        fig.height = baseH;
        return true;
      }
      if (leaving) return t - (t0 + hold) < 0.4;
      const a = accentAt(accent, k);
      fig.y = baseY - a.lift * baseH;
      fig.height = baseH * a.scale;
      return true;
    },
  };
}
