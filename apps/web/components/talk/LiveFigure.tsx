'use client';

/**
 * client 2026-12-14 — 「ライブ」 (design/spec/chat-v2.md): a chat member as their own moving painted figure — the 4.3-head rig
 * (lib/rig: the painting itself moves, so the brush touch stays as painted) with their face, robe colour and ears. It acts
 * the line: the mouth follows the words (lib/rig/lipsync — the read-aloud's length when there is one), the fitted face
 * shows the line's feeling, the body talks / listens / tilts, and a big line strikes a pose with the rig's brush-wipe turn
 * (lib/talk/livePose: the painted views every rig has, plus the pose library's).
 *
 * Phones: one small canvas per figure, drawn at most 30 times a second and only while something moves on it; at most
 * LIVE_MAX of them live at once on a page (the rest stay in their painted look — the caller's fallback).
 */
import { useEffect, useRef, useState } from 'react';
import type { TalkFace } from '@obolo/shared';
import type { ChatMood } from '@/lib/talk/chatFx';
import { RigRenderer, ROBE_COLOURS, TURN_S, type Figure } from '@/lib/rig/gl';
import type { RigDef } from '@/lib/rig/rig';
import { mouthAt, nodAt, track, type LipTrack } from '@/lib/rig/lipsync';
import { LIVE_MAX, libraryPoses, liveAccentAt, liveClip, liveExpr, liveStandView, pickLivePose, turnDir, type LiveAccent, type LivePose } from '@/lib/talk/livePose';

/** who the figure is: the rig, their face (a fitted face set in <base>/faces), their robe colour key and their ears */
export type LiveRigSpec = {
  base: string;
  face?: string | null;
  robe?: string | null;
  ears?: string | null;
  /** lab only: face windows for the painted poses ({ [view]: { part, face } }) merged where the rig has none */
  poseFaces?: string;
};

export type LiveFigureProps = {
  rig: LiveRigSpec;
  /** the figure's height on screen, CSS px */
  height: number;
  state: 'idle' | 'talk' | 'listen' | 'think';
  face: TalkFace;
  /** the line they are saying now: its words and how long it lasts (ms) — the mouth and the pose follow it */
  line?: { key: string; text: string; ms: number; mood: ChatMood; level: 1 | 2 | 3 } | null;
  /** the side the one they face is on */
  toward: 'left' | 'right';
  /** seen from behind (the viewer over the shoulder) */
  back?: boolean;
  reduced?: boolean;
  seed?: number;
  /** the rig could not start here (no WebGL2, too many live figures, a load error): the caller shows the painted look */
  onFail?: () => void;
  /** its first frame is drawn (the caller's painted look can go) */
  onReady?: () => void;
  /** the talk's id for them: their figure as it is now can be taken for a cut-in (liveSnapshot) */
  snapId?: string;
};

// each live figure's last standing frame, by the talk's id (a cut-in shows them as they stand: liveSnapshot) — copied
// into a 2D canvas right after it is drawn, every couple of seconds while they stand (never mid-turn or mid-pose)
const snaps = new Map<string, HTMLCanvasElement>();
/** someone in ライブ as they stood a moment ago (a PNG data URL) for the cut-in's bust-up; null when none */
export function liveSnapshot(id: string): string | null {
  const c = snaps.get(id);
  if (!c || !c.width) return null;
  try {
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

// how many are live on this page now (LIVE_MAX)
let liveCount = 0;
// the rig files, fetched once a page
const defs = new Map<string, Promise<{ def: RigDef; more: LivePose[]; libViews: string[] }>>();

async function loadRig(spec: LiveRigSpec): Promise<{ def: RigDef; more: LivePose[]; libViews: string[] }> {
  const key = `${spec.base}|${spec.face ?? ''}|${spec.ears ?? ''}|${spec.poseFaces ?? ''}`;
  let p = defs.get(key);
  if (!p) {
    p = (async () => {
      const def = (await fetch(`${spec.base}/rig.json`).then((r) => r.json())) as RigDef;
      const merge = (add: Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }> | null) => {
        for (const [vid, a] of Object.entries(add ?? {})) {
          const v = def.views[vid];
          if (v) def.views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
        }
      };
      if (spec.ears) {
        const get = (u: string) => fetch(u).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        merge((spec.face ? await get(`${spec.base}/faces/${spec.face}-ears-${spec.ears}.json`) : null) ?? (await get(`${spec.base}/ears/${spec.ears}.json`)));
      }
      if (spec.poseFaces) {
        const pf = (await fetch(spec.poseFaces).then((x) => (x.ok ? x.json() : null)).catch(() => null)) as Record<string, { part: RigDef['views'][string]['parts'][number]; face?: RigDef['views'][string]['face'] }> | null;
        for (const [vid, f] of Object.entries(pf ?? {})) {
          const v = def.views[vid];
          if (v && !v.parts.some((x) => x.id === 'face')) def.views[vid] = { ...v, parts: [...v.parts, f.part], ...(f.face && !v.face ? { face: f.face } : {}) };
        }
      }
      // the pose library (design/spec/member-poses.md, lib/rig/poses.ts): `poses/poses.json` — its views merged into the
      // rig (ids never clash), the member's ears carried onto each pose; whatever it lists is picked by livePose
      const lib = (await fetch(`${spec.base}/poses/poses.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null)) as (NonNullable<Parameters<typeof libraryPoses>[0]> & { views?: RigDef['views'] }) | null;
      const libViews: string[] = [];
      for (const [vid, v] of Object.entries(lib?.views ?? {})) if (!def.views[vid]) (def.views[vid] = v), libViews.push(vid);
      if (libViews.length && spec.ears) {
        const e = (await fetch(`${spec.base}/poses/ears/${spec.ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null)) as Parameters<typeof merge>[0];
        merge(e);
      }
      const more: LivePose[] = libraryPoses(lib).filter((p) => !!def.views[p.view]);
      return { def, more, libViews };
    })();
    defs.set(key, p);
  }
  return p;
}

export function LiveFigure(p: LiveFigureProps) {
  const ref = useRef<HTMLDivElement>(null);
  const props = useRef(p);
  props.current = p;
  const [ok, setOk] = useState(true);
  const st = useRef<{ view: string; stand: string; from?: Figure['from']; t: number; tr?: LipTrack; t0: number; poseUntil: number; lineKey: string; dirty: boolean; accent?: LiveAccent; poseT0: number }>({ view: 'q3', stand: 'q3', t: 0, t0: 0, poseUntil: 0, lineKey: '', dirty: true, poseT0: 0 });

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // a canvas of its own each time (a lost context is never reused: React may mount, unmount and mount again)
    const canvas = document.createElement('canvas');
    // it comes in softly once its first frame is drawn (no pop, no empty frame while the pictures load)
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .5s ease-out';
    box.appendChild(canvas);
    if (liveCount >= LIVE_MAX) {
      canvas.remove();
      setOk(false);
      props.current.onFail?.();
      return;
    }
    liveCount++;
    let r: RigRenderer | null = null;
    let raf = 0;
    let dead = false;
    let more: LivePose[] = [];
    let libViews: string[] = [];
    let at: Parameters<RigRenderer['load']>[1];
    // the views whose pictures are on the GPU, and those on their way (one at a time: a phone's network and memory)
    const loaded = new Set<string>();
    const loading = new Map<string, Promise<void>>();
    let chain: Promise<void> = Promise.resolve();
    const loadView = (vid: string): Promise<void> => {
      if (loaded.has(vid)) return Promise.resolve();
      let q = loading.get(vid);
      if (!q) {
        q = chain = chain.then(async () => {
          const v = def?.views[vid];
          if (dead || !r || !v) return;
          const want = spec.face
            ? [
                // the member's own face on the view's face window — the stands and the painted poses (member-look's
                // poses43 adds theirs; the pose library keeps its own in poses/faces)
                ...(v.face || v.parts.some((x) => x.id === 'face') ? [{ view: vid, part: 'face', src: libViews.includes(vid) ? `${spec.base}/poses/faces/${spec.face}-${vid.replace('@', '_')}.webp` : `${spec.base}/faces/${spec.face}-${vid}.webp` }] : []),
                ...(v.parts.some((x) => x.id === 'hood') && spec.base.endsWith('-43d') ? [{ view: vid, part: 'hood', src: `${spec.base}/faces/${spec.face}-${vid}-hood.webp` }] : []),
              ]
            : [];
          const have = await Promise.all(want.map((f) => fetch(f.src, { method: 'HEAD' }).then((x) => x.ok).catch(() => false)));
          if (dead) return;
          await r.load(want.filter((_, k) => have[k]), at, [vid]);
          if (dead) return;
          loaded.add(vid);
          st.current.dirty = true;
        }).catch((e) => console.warn('live figure view:', vid, e));
        loading.set(vid, q);
      }
      return q;
    };
    let def: RigDef | null = null;
    const spec = props.current.rig;
    (async () => {
      try {
        ({ def, more, libViews } = await loadRig(spec));
        if (dead) return;
        r = new RigRenderer(canvas, def, spec.base);
        at = spec.face ? await fetch(`${spec.base}/faces/${spec.face}.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined) : undefined;
        if (dead) return;
        // the standing view first (a few pictures): the poses come in the background / when first struck (loadView)
        await loadView(liveStandView({ back: !!props.current.back, has: (v) => !!def!.views[v] }));
      } catch (e) {
        console.warn('live figure:', e);
        if (!dead) {
          setOk(false);
          props.current.onFail?.();
        }
        return;
      }
      if (dead || !r || !def) return;
      const has = (v: string) => loaded.has(v);
      // a pose only where it carries this member's own face (a painted pose without a face window would show the shared
      // body's painted face — someone else's): until the rig has their face on it, they act standing
      const canPose = (v: string) => !!def!.views[v] && (!spec.face || v === 'back' || def!.views[v].parts.some((x) => x.id === 'face'));
      const s = st.current;
      s.stand = liveStandView({ back: !!props.current.back, has: (v) => !!def!.views[v] });
      s.view = s.stand;
      const robeKey = spec.robe && ROBE_COLOURS[spec.robe] ? ROBE_COLOURS[spec.robe] : null;
      const t0 = performance.now();
      let last = 0;
      let lastSnap = -10;
      const snap = document.createElement('canvas');
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const pr = props.current;
        // 30 a second at most while they talk, turn or hold a pose; 20 while they only breathe
        const busy = !!s.tr || !!s.from || s.poseUntil > 0;
        if (now - last < 1000 / (busy ? 30 : 20) - 2) return;
        last = now;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== Math.round(w * dpr)) (canvas.width = Math.round(w * dpr)), (s.dirty = true);
        if (canvas.height !== Math.round(h * dpr)) (canvas.height = Math.round(h * dpr)), (s.dirty = true);
        s.t = (now - t0) / 1000;
        const stand = liveStandView({ back: !!pr.back, has: (v) => !!def!.views[v] });
        if (stand !== s.stand) {
          if (!has(stand)) void loadView(stand);
          else {
            s.stand = stand;
            if (s.poseUntil <= s.t) turn(stand);
          }
        }
        // a new line: the mouth's track from its words and length, and the pose it strikes
        const ln = pr.line;
        if (ln && ln.key !== s.lineKey) {
          s.lineKey = ln.key;
          s.tr = track(ln.text, Math.max(0.6, ln.ms / 1000), { seed: (pr.seed ?? 1) + ln.key.length });
          s.t0 = s.t;
          if (!pr.back) {
            const pose = pickLivePose({ text: ln.text, mood: ln.mood, level: ln.level, seed: ln.key, has: canPose, more });
            if (pose && !pr.reduced) {
              const strike = () => {
                turn(pose.view);
                s.poseUntil = s.t + (pose.hold ?? 2600) / 1000;
                s.accent = pose.accent;
                s.poseT0 = s.t;
              };
              if (has(pose.view)) strike();
              // first time: its pictures come now — struck when they are here, if this line is still the one being said
              else
                void loadView(pose.view).then(() => {
                  if (!dead && has(pose.view) && s.lineKey === ln.key && s.t - s.t0 < 2.2) strike();
                });
            }
          }
        }
        if (s.poseUntil && s.t > s.poseUntil) {
          s.poseUntil = 0;
          s.accent = undefined;
          turn(s.stand);
        }
        if (s.from && s.t - s.from.t0 > TURN_S) s.from = undefined;
        const lt = s.tr ? s.t - s.t0 : 0;
        const talking = !!s.tr && lt < s.tr.dur + 0.3;
        if (s.tr && !talking) s.tr = undefined;
        // reduced motion: still, except a change of state (one frame each)
        if (pr.reduced && !s.dirty && !talking) return;
        s.dirty = false;
        const speech = talking && s.tr && s.view !== 'back' ? mouthAt(s.tr, lt) : undefined;
        const nod = talking && s.tr ? nodAt(s.tr, lt) : 0;
        const clip = liveClip(talking ? 'talk' : pr.state === 'talk' ? 'idle' : pr.state, pr.face);
        // flying is off the ground: the painted flying pose rises (its feet line is the floor otherwise)
        const acc = liveAccentAt(s.accent, s.t - s.poseT0);
        const lift = (s.view === 'fly' ? h * 0.22 : 0) + acc.lift * h;
        const fig: Figure = {
          view: s.view,
          clip: pr.reduced ? 'idle' : clip,
          x: w / 2,
          y: h * 0.985 - lift,
          height: h * 0.97 * acc.scale,
          seed: pr.seed ?? 1,
          ink: !pr.reduced,
          from: s.from,
          speech,
          nod,
          expr: s.view === 'back' ? undefined : liveExpr(pr.face, pr.line?.mood),
          ...(robeKey ? { robe: robeKey } : {}),
        };
        r!.render([fig], pr.reduced ? 0 : s.t, dpr);
        if (canvas.style.opacity === '0') {
          canvas.style.opacity = '1';
          box.dataset.ready = '1';
          box.dataset.view = s.view;
          pr.onReady?.();
          // now, quietly, the two poses most lines strike (the others when first struck)
          window.setTimeout(() => void (dead ? null : loadView('wave').then(() => (dead ? undefined : loadView('reach'))).then(() => (dead ? undefined : loadView('fly')))), 1200);
        }
        // the standing frame kept for a cut-in (copied now, while this frame's picture is still there)
        const id = pr.snapId;
        if (id && !pr.back && s.view === s.stand && !s.from && s.t - lastSnap > 1.6) {
          lastSnap = s.t;
          try {
            if (snap.width !== canvas.width || snap.height !== canvas.height) (snap.width = canvas.width), (snap.height = canvas.height);
            const g = snap.getContext('2d');
            if (g) {
              g.clearRect(0, 0, snap.width, snap.height);
              if (pr.toward === 'left') g.setTransform(-1, 0, 0, 1, snap.width, 0);
              g.drawImage(canvas, 0, 0);
              g.setTransform(1, 0, 0, 1, 0, 0);
              snaps.set(id, snap);
            }
          } catch {
            /* no copy: the cut-in shows their look */
          }
        }
      };
      const turn = (v: string) => {
        if (v === s.view || !has(v)) return;
        s.from = { view: s.view, t0: s.t, dir: turnDir(s.view, v) };
        s.view = v;
        box.dataset.view = v;
        s.dirty = true;
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      const id = props.current.snapId;
      if (id) snaps.delete(id);
      liveCount = Math.max(0, liveCount - 1);
      // free the GPU memory now (a phone keeps only so many WebGL contexts)
      try {
        canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        /* gone already */
      }
      canvas.remove();
    };
    // the rig itself changed (another member, another face): start again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.rig.base, p.rig.face, p.rig.ears, p.rig.robe]);

  // a state change shows at once (reduced motion draws only then)
  useEffect(() => {
    st.current.dirty = true;
  }, [p.state, p.face, p.back, p.toward]);

  if (!ok) return null;
  // the painted 3/4 view faces the viewer's right: mirrored when the one they face is on the left
  const mirror = !p.back && p.toward === 'left';
  return (
    <div
      ref={ref}
      data-testid="live-figure"
      data-face={p.face}
      data-state={p.state}
      className="relative block"
      style={{ height: p.height, width: p.height * 0.62, transform: mirror ? 'scaleX(-1)' : undefined, pointerEvents: 'none' }}
      aria-hidden
    />
  );
}
