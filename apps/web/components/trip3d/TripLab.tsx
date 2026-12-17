'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { capture, compass, exitTrip, nearestTarget, progress, startTrip, tripSummary, type TripInput, type TripState } from '@/lib/trip3d/engine';
import * as SE from '@/lib/trip3d/engineSphere';
import { HOLD_MS, isTap, landscapeSide, steerCommand, steerFromFinger, stickVector } from '@/lib/trip3d/controls';
import { JUPITER, foliageSkin, gardenSkin, homeSkin, islandsSkin, simpleSkin, type TripSkin } from '@/lib/trip3d/skins';
import { playSe, preloadSe } from '@/lib/brushui/sound';
import { CATEGORIES, MAX_PUSHED, loadPushed, pushCategory, savePushed, unpushCategory } from '@/lib/trip3d/categoryTrees';
import { freshWorks, isOld, mockMembers, oldWorks, type Member } from '@/lib/trip3d/works';
import { InkWipe } from './InkWipe';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
const BF = { fontFamily: BRUSH_FACE } as const;
import type { TripView } from './TripCanvas';
import type { TripState as _TS } from '@/lib/trip3d/engine';
const RollCanvas = dynamic(() => import('./RollCanvas').then((m) => m.RollCanvas), { ssr: false });

/**
 * /lab/trip-jupiter — the shared trip engine on Jupiter (client 2026-12-16; design/spec/trip-engine.md).
 * You fly as yourself with butterfly wings (seen from behind) through an endless chunk-streamed world. Hold = fly and steer
 * toward the finger (its side turns you, up/down climbs), release = hover; tap another member's winged mini = Bluena flies
 * out and draws its work in. Landscape: left stick, right collect button. A soft compass points at the next landmark; a big
 * finale grove appears near the end; the exit button ends it any time.
 * At the end you simply return home with a short "collected N things" summary (client 2026-12-16: no sorting on the trip;
 * rating 1–3 stars and deleting from Bluena happen later on the Moon — st.collected already has that shape).
 * Lab switches: ?robe=teal|cobalt|… ?q=lo ?lens=fisheye,curve (0..1) ?calm=1 ?mini=1..8 ?debug=1 (fps) ?short=1 (a short trip for checks).
 */
const GALLERY_BG = '/lab/trip-jupiter/gallery/interior.webp';
const TripGallery = dynamic(() => import('./TripGallery').then((m) => m.TripGallery), { ssr: false });
const TripCanvas = dynamic(() => import('./TripCanvas').then((m) => m.TripCanvas), { ssr: false });
const SphereCanvas = dynamic(() => import('./SphereCanvas').then((m) => m.SphereCanvas), { ssr: false });
const SeaCanvas = dynamic(() => import('./SeaCanvas').then((m) => m.SeaCanvas), { ssr: false });

// the prototype carries the cast's arts as "works" (production: real Jupiter works)
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const WORKS = CASTS.map((c) => `/planets/cast/${c}/art.webp`);

type Touch = { id: number; x0: number; y0: number; x: number; y: number; t0: number; side: 'stick' | 'button' | 'any'; hold: boolean };

const FOREST_UI = { hint: '長押しで進む・ゆびの方へ曲がる・見えた子をタップで飛んでいく', hintLand: '左でうごく・右でしまう', compass: '大きな木', landmarks: '本の大きな木に会ったよ' };
const THEMES = { forest: { ink: '#3b2a12', paper: '#fff8e6', accent: '#6b8a3a', paper2: '#fff6dd', deep: '#2a1f10' }, sea: { ink: '#16315a', paper: '#eaf4ff', accent: '#3d79b8', paper2: '#eaf4ff', deep: '#0f2547' } };

/** the pushed list: the lab's ?pushed=ramen,kpop,… (for checks) or the stored one */
function labPushed() {
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pushed') : null;
  if (q) return q.split(',').filter((id) => CATEGORIES.some((c) => c.id === id)).slice(0, MAX_PUSHED).map((categoryId, i) => ({ categoryId, pushedAt: i }));
  return loadPushed();
}

export function TripLab({ skin: skin0 = JUPITER }: { skin?: TripSkin }) {
  // lab-only foliage comparison switch (?foliage=a|b|c|d, letters combine)
  // default for the sphere trips: brush-stroke crowns + the light painterly pass (the lab comparison's winner, see trip-playbook.md); ?foliage=d is the baked-model baseline
  const foliageQ = typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('foliage') ?? 'ab') : 'ab';
  const homeOn = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('home') !== '0' : true;
  const classic = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('v') === 'classic' : false;
  const skin = useMemo(() => {
    const f = foliageQ ? foliageSkin(skin0, foliageQ) : skin0;
    if (skin0.planet !== 'jupiter' || !f.sphere) return f;
    // the simple Jupiter is the default (client 2026-12-17); ?v=classic keeps the old forest / terrain / sky world, ?home=0 the older one still
    const wq = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('world') : null;
    if (wq === 'garden') return gardenSkin(f);
    if (wq === 'islands') return islandsSkin(f);
    return classic ? (homeOn ? homeSkin(f) : f) : simpleSkin(f);
  }, [skin0, foliageQ, homeOn, classic]);
  const U = { ...(skin.canvas === 'sea' ? THEMES.sea : THEMES.forest) };
  const TXT = skin.ui ?? FOREST_UI;
  // the closed-sphere skins (Jupiter: a small planet with My Tree at its centre) run on engineSphere; the flat skins on engine
  const sphere = skin.canvas === 'sphere';
  const E = (sphere
    ? { start: SE.startSphereTrip, capture: SE.captureSphere, compass: SE.compassSphere, exit: SE.exitSphereTrip, nearest: SE.nearestTargetSphere, progress: SE.sphereProgress, summary: SE.sphereSummary }
    : { start: startTrip, capture, compass, exit: exitTrip, nearest: nearestTarget, progress, summary: tripSummary }) as unknown as { start: (m: unknown, c: unknown, mini: number) => TripState; capture: typeof capture; compass: typeof compass; exit: typeof exitTrip; nearest: typeof nearestTarget; progress: typeof progress; summary: typeof tripSummary };
  const q = useMemo(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()), []);
  const robe = q.get('robe') ?? 'crimson';
  const qFixed = q.get('q') === 'lo' || q.get('q') === 'hi';
  const [quality, setQuality] = useState<'hi' | 'lo'>(q.get('q') === 'lo' ? 'lo' : 'hi');
  const debug = q.get('debug') === '1';
  const mini = Math.min(8, Math.max(1, Number(q.get('mini')) || 2));
  const [calm, setCalm] = useState(() => {
    try { return q.get('calm') === '1' || (q.get('calm') !== '0' && localStorage.getItem('trip-calm') === '1'); } catch { return q.get('calm') === '1'; }
  });
  const toggleCalm = () => setCalm((c) => { try { localStorage.setItem('trip-calm', c ? '0' : '1'); } catch { /* private window */ } return !c; });
  const motion = useMemo(() => {
    const m = q.get('short') === '1' ? { ...skin.motion, duration: 45, finale: 18 } : skin.motion;
    // calm (motion-sickness care): slower, gentler steering and turning
    // the steering scheme: ?ctl=a|b|c|legacy (the simple Jupiter's default is c, the classic worlds keep the legacy scheme)
    const cq = q.get('ctl');
    const ctl = cq === 'a' || cq === 'b' || cq === 'c' || cq === 'slow' || cq === 'legacy' ? cq : skin.sphere?.simple ? 'c' : 'legacy';
    const sq = q.get('spawn');
    const m2 = { ...m, ctl, spawn: sq === 'near' || sq === 'far' ? sq : 'mid' } as typeof m;
    return calm ? { ...m2, speed: m.speed * 0.7, steer: m.steer * 0.75, turn: m.turn * 0.72, dashScale: 1.35 } : m2;
  }, [q, skin, calm]);
  const sk = useMemo(() => {
    const l = (q.get('lens') ?? '').split(',').map(Number);
    const lens = l.length === 2 && l.every((v) => Number.isFinite(v)) ? { fisheye: Math.max(0, Math.min(1, l[0])), curve: Math.max(0, Math.min(1, l[1])) } : skin.lens;
    return { ...skin, motion, lens };
  }, [skin, motion, q]);
  const [run, setRun] = useState(0);
  // whose tree this is: the player's own (default) or a visited friend's (lab ?visit=friend1 / friend2; mock profiles)
  const members = useMemo(() => mockMembers(), []);
  const visitKey = q.get('visit');
  const visiting = !!visitKey && visitKey !== 'me' && !!members[visitKey];
  const member: Member = members[visiting ? visitKey! : 'me'];
  const ownWorkSrcs = useMemo(() => member.works.map((w) => w.src), [member]);
  const st = useMemo<TripState>(() => (sphere ? (E.start as unknown as (m: unknown, c: unknown, mini: number, o: unknown) => TripState)(motion, { ...skin.sphere!, seed: skin.sphere!.seed + run * 31, homeName: visiting ? `${member.name}のツリー` : undefined }, mini, visiting ? { pushed: member.ringPublic ? member.pushed.map((categoryId, i) => ({ categoryId, pushedAt: i })) : [], homeHost: { who: member.mini, works: member.works.map((w, i) => (isOld(w) ? -1 : i)).filter((i) => i >= 0) } } : { pushed: labPushed() }) : E.start(motion, { ...skin.world, seed: skin.world.seed + run * 31 }, mini)), [motion, run, skin, mini]); // eslint-disable-line react-hooks/exhaustive-deps
  const inp = useRef<TripInput>({ hold: false, dx: 0, dy: 0 });
  const view = useRef<TripView | null>(null);
  const touches = useRef(new Map<number, Touch>());
  const [land, setLand] = useState(false);
  // a big screen (iPad) gets a larger HUD: text and buttons ×1.45 so they read at arm's length
  const [big, setBig] = useState(false);
  const F = big ? 1.45 : 1;
  const [skyHint, setSkyHint] = useState(false);
  const skyHintSeen = useRef(false);
  const [hud, setHud] = useState<{ count: number; prog: number; fps: number; fpsMin: number; stats: { dpr: number; calls: number; tris: number; detail?: number } | null; ended: boolean; canGrab: boolean; combo: number; comp: { dist: number; bearing: number } | null }>({ count: 0, prog: 0, fps: 0, fpsMin: 0, stats: null, ended: false, canGrab: false, combo: 0, comp: null });
  const [toast, setToast] = useState('');
  const [ring, setRing] = useState<{ x: number; y: number; pivot: number; dir: number; go: number } | null>(null);
  // the simple Jupiter's category trees: the tapped tree's panel (name, a few posts, 推す), and the pushed list (shape stored per member)
  const simple = !!skin.sphere?.simple;
  const [panel, setPanel] = useState<{ uid: number; cat: number } | null>(null);
  const [pushedIds, setPushedIds] = useState<string[]>(() => (typeof window === 'undefined' ? [] : (visiting ? loadPushed() : labPushed()).map((p) => p.categoryId)));
  // inside the tree (the gallery) and the ink wipe that takes you in / out
  const [inside, setInside] = useState(false);
  const [wipeRun, setWipeRun] = useState(0);
  const wantInside = useRef(false);
  const go = (v: boolean) => { wantInside.current = v; setWipeRun((r) => r + 1); };
  const [panelNote, setPanelNote] = useState('');
  useEffect(() => {
    if (!simple || !panel) return;
    const id = window.setInterval(() => {
      if (!(st as unknown as SE.SphereTripState).trees.some((t) => t.uid === panel.uid && t.state !== 'dying')) setPanel(null);
    }, 300);
    return () => window.clearInterval(id);
  }, [simple, panel, st]);
  const togglePush = () => {
    if (!panel) return;
    const s2 = st as unknown as SE.SphereTripState;
    const id = CATEGORIES[panel.cat].id;
    if (visiting) {
      // at a friend's: the ring is theirs; 推す adds the category to MY list (it will stand in my own ring)
      const mine = loadPushed();
      if (mine.some((p) => p.categoryId === id)) unpushCategory(mine, id);
      else {
        const r = pushCategory(mine, id);
        if (!r.ok && r.reason === 'full') { setPanelNote(`推せる木は${MAX_PUSHED}本まで。ほかの木の「推すをやめる」をしてから推してね`); return; }
        playSe('confirm');
      }
      savePushed(mine);
      setPushedIds(mine.map((p) => p.categoryId));
      setPanelNote('');
      return;
    }
    if (s2.pushed.some((p) => p.categoryId === id)) {
      SE.unpushTreeCategory(s2, id);
      setPanelNote('');
    } else {
      const r = SE.pushTreeCategory(s2, panel.uid);
      if (r === 'full') { setPanelNote(`推せる木は${MAX_PUSHED}本まで。ほかの木の「推すをやめる」をしてから推してね`); return; }
      if (r === 'ok') playSe('confirm');
      setPanelNote('');
    }
    savePushed(s2.pushed);
    setPushedIds(s2.pushed.map((p) => p.categoryId));
    if (!s2.trees.some((t) => t.uid === panel.uid && t.state !== 'dying')) setPanel(null);
  };
  const fpsSamples = useRef<number[]>([]);
  const [stick, setStick] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);
  const [hint, setHint] = useState(true);
  const [phase, setPhase] = useState<'fly' | 'done'>('fly');

  useEffect(() => {
    preloadSe(['tap', 'reward', 'swipe', 'confirm', 'cancel', 'appear']);
    const on = () => (setLand(window.innerWidth > window.innerHeight * 1.15), setBig(Math.min(window.innerWidth, window.innerHeight) >= 700));
    on();
    window.addEventListener('resize', on);
    // the recorder and tests drive the same input the fingers do
    (window as unknown as { __trip?: unknown }).__trip = { st, inp, grab: () => grab(), view, motion };
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);

  // HUD at 8 Hz is plenty (the 3D runs on its own loop)
  const lastCount = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      const c = st.collected.length;
      if (c > lastCount.current) playSe(st.combo >= 4 ? 'cutin' : st.combo >= 2 ? 'confirm' : 'reward');
      lastCount.current = c;
      const fps = view.current?.fps() ?? 0;
      setHud({ count: c, prog: E.progress(st, motion), fps, fpsMin: view.current?.fpsMin() ?? 0, stats: (view.current as unknown as { stats?: () => { dpr: number; calls: number; tris: number } } | null)?.stats?.() ?? null, ended: st.ended, canGrab: !!E.nearest(st, motion), combo: st.t - st.lastCatch <= 3.2 ? st.combo : 0, comp: E.compass(st) });
      // auto quality: if the first seconds of flying run under ~27 fps, switch to the lighter look once (a ?q= in the address is respected)
      if (!qFixed && quality === 'hi' && st.t > 2.5 && st.speed > 0.5 && fps > 0) {
        fpsSamples.current.push(fps);
        if (fpsSamples.current.length >= 24) {
          const avg = fpsSamples.current.reduce((a, b) => a + b, 0) / fpsSamples.current.length;
          fpsSamples.current = [];
          if (avg < 27) setQuality('lo');
        }
      }
      if (st.ended && phase === 'fly' && st.bl.phase === 'idle') {
        inp.current = { hold: false, dx: 0, dy: 0 };
        setPhase('done');
        playSe('appear');
      }
    }, 125);
    return () => window.clearInterval(id);
  }, [st, motion, phase, quality, qFixed]);
  // the sky layer: a first-time up-arrow while you are above the forest and have not yet broken through the clouds (shown once, then remembered); an arrival note on a sky island
  useEffect(() => {
    if (!sphere) return;
    try { skyHintSeen.current = localStorage.getItem('trip-sky-hint') === '1' || q.get('skyhint') === '0'; } catch { /* private window */ }
    let lastAt: number | null = null;
    const id = window.setInterval(() => {
      const s2 = st as unknown as SE.SphereTripState;
      if (s2.sky.broke && !skyHintSeen.current) { skyHintSeen.current = true; try { localStorage.setItem('trip-sky-hint', '1'); } catch { /* private window */ } }
      setSkyHint(!skyHintSeen.current && !s2.sky.broke && s2.t > 6 && s2.y > 55 && !s2.ended);
      if (s2.sky.at !== lastAt && s2.sky.at != null) {
        lastAt = s2.sky.at;
        const nm = skin.sphere?.sky?.islands[s2.sky.at]?.name ?? '';
        setToast(`${nm}の島　もうすぐひらくよ`);
        window.setTimeout(() => setToast(''), 2600);
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st, sphere]);
  useEffect(() => {
    const id = window.setTimeout(() => setHint(false), 7000);
    return () => window.clearTimeout(id);
  }, [run]);

  const grab = useCallback(() => {
    const t = E.nearest(st, motion);
    if (t && E.capture(st, t.id, motion)) playSe('tap');
  }, [st, motion]);

  const reach = () => Math.min(window.innerWidth, window.innerHeight) * 0.42;
  const updateInput = () => {
    let hold = false;
    let dx = 0;
    let dy = 0;
    let ctlv: { fx: number; up: number } | undefined;
    let fing: { x: number; y: number } | undefined;
    for (const t of touches.current.values()) {
      if (!t.hold) continue;
      if (t.side === 'stick') {
        const v = stickVector(t.x0, t.y0, t.x, t.y, 56);
        hold = true;
        dx = v.dx;
        dy = v.dy;
        ctlv = { fx: v.dx, up: v.dy };
        setStick({ ox: t.x0, oy: t.y0, kx: v.knobX, ky: v.knobY });
      } else if (t.side === 'any') {
        const a = view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
        const v = steerFromFinger(t.x, t.y, a.x, a.y, reach());
        hold = true;
        dx = v.dx;
        dy = v.dy;
        ctlv = { fx: (t.x - a.x) / reach(), up: (a.y - t.y) / reach() };
        fing = { x: t.x, y: t.y };
      }
    }
    inp.current = { hold, dx, dy, ctl: hold ? ctlv : undefined };
    // scheme c: a small ink ring at the finger, with an arrow for what the player will do (forward / pivot left or right)
    if ((motion.ctl === 'c' || motion.ctl === 'slow') && hold && fing && ctlv) {
      const c = steerCommand(motion.ctl, ctlv.fx, ctlv.up, 1);
      setRing({ x: fing.x, y: fing.y, pivot: c.pivot, dir: Math.sign(c.turnRight), go: c.go });
    } else setRing(null);
  };

  const down = (e: React.PointerEvent) => {
    if (phase !== 'fly') return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const side = land ? landscapeSide(e.clientX, window.innerWidth) : 'any';
    const t: Touch = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), side, hold: side === 'stick' };
    touches.current.set(e.pointerId, t);
    if (side === 'button') grab();
    setHint(false);
    window.setTimeout(() => {
      const cur = touches.current.get(e.pointerId);
      if (cur && cur.side === 'any' && !cur.hold) (cur.hold = true), updateInput();
    }, HOLD_MS);
    updateInput();
  };
  const move = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    if (!t) return;
    t.x = e.clientX;
    t.y = e.clientY;
    if (!t.hold && Math.hypot(t.x - t.x0, t.y - t.y0) > 14 && t.side === 'any') t.hold = true;
    updateInput();
  };
  const up = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    touches.current.delete(e.pointerId);
    if (t && t.side !== 'button' && isTap(performance.now() - t.t0, Math.hypot(t.x - t.x0, t.y - t.y0))) {
      const id = view.current?.pick(t.x, t.y);
      const isl = id == null && sphere ? (view.current as unknown as { pickIsland?: (x: number, y: number) => number | null } | null)?.pickIsland?.(t.x, t.y) ?? null : null;
      const tu = id == null && isl == null && simple ? (view.current as unknown as { pickTree?: (x: number, y: number) => number | null } | null)?.pickTree?.(t.x, t.y) ?? null : null;
      if (tu != null) {
        const tt = (st as unknown as SE.SphereTripState).trees.find((x) => x.uid === tu);
        if (tt) { setPanel({ uid: tu, cat: tt.cat }); setPanelNote(''); playSe('tap'); }
      } else if (isl != null) {
        if (SE.flyToIsland(st as never, isl, motion)) playSe('tap');
      } else if (id == null && view.current?.pickHome?.(t.x, t.y)) {
        if (simple) {
          // the door / trunk: into the hollow-tree gallery (older works), by an ink wipe
          if (oldWorks(member).length) { playSe('appear'); go(true); }
          else { setToast('まだ中に飾られた絵はないよ'); window.setTimeout(() => setToast(''), 1800); }
        } else { setToast(sphere ? 'マイツリー：プロフィールがひらくよ（試作）' : 'マイレコード'); window.setTimeout(() => setToast(''), 1500); }
      }
      if (id != null) {
        if (E.capture(st, id, motion)) playSe('tap');
      }
    }
    if (t?.side === 'stick') setStick(null);
    updateInput();
  };

  const works = visiting ? ownWorkSrcs : WORKS;
  return (
    <main className={`fixed inset-0 overflow-hidden select-none${simple ? ' tp-paint' : ''}`} style={{ background: skin.sky, touchAction: 'none', '--ink': U.ink, '--paper': U.paper, '--accent': U.accent, '--paper2': U.paper2, '--deep': U.deep } as React.CSSProperties}>
      <div className="absolute inset-0" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="trip-stage">
        {skin.canvas === 'sphere' ? <SphereCanvas key={run} skin={sk} st={st as never} inp={inp} works={works} robe={robe} quality={quality} mini={mini} calm={calm} paused={phase === 'done' || inside} onView={(v) => (view.current = v)} /> : skin.canvas === 'roll' ? <RollCanvas key={run} skin={sk} st={st} inp={inp} works={works} quality={quality} mini={mini} calm={calm} paused={phase === 'done'} onView={(v) => (view.current = v)} /> : skin.canvas === 'sea' ? <SeaCanvas key={run} onHome={() => { setToast('マイ貝：プロフィールがひらくよ（試作）'); window.setTimeout(() => setToast(''), 2200); }} skin={sk} st={st} inp={inp} works={works} robe={robe} quality={quality} mini={mini} calm={calm} paused={phase === 'done'} onView={(v) => (view.current = v)} /> : <TripCanvas key={run} skin={sk} st={st} inp={inp} works={works} robe={robe} quality={quality} mini={mini} calm={calm} paused={phase === 'done'} onView={(v) => (view.current = v)} />}
      </div>

      {simple ? (
        <style>{`.tp-paint .tp-pill{background:linear-gradient(#f6e8bf,#e2c78f)!important;border:2px solid rgba(74,48,22,.72)!important;border-radius:15px 9px 16px 10px/10px 15px 9px 16px!important;font-family:"Hiragino Mincho ProN","Yu Mincho",serif!important;box-shadow:inset 0 0 0 1px rgba(255,244,214,.55),0 2px 0 rgba(60,40,20,.28)!important;color:#3a2814!important}`}</style>
      ) : null}
      {/* top: the trip's title and a slim progress brush; Bluena's count */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div>
          <div className="text-[color:var(--ink)] drop-shadow-[0_1px_0_var(--paper)]" style={{ ...BF, fontSize: 18 * F }}>{skin.title}</div>
          <div className="mt-1 overflow-hidden rounded-full bg-[color:color-mix(in_srgb,var(--ink)_13%,transparent)]" style={{ height: 6 * F, width: 144 * F }}>
            <div className="h-full rounded-full bg-[color:var(--accent)]" style={{ width: `${Math.round(hud.prog * 100)}%` }} />
          </div>
        </div>
        <div className="tp-pill flex items-center gap-1.5 rounded-full bg-[color:color-mix(in_srgb,var(--paper)_80%,transparent)] font-bold text-[color:var(--ink)]" style={{ fontSize: 14 * F, padding: `${4 * F}px ${12 * F}px` }} data-testid="trip-count">
          <img src="/ui/bluena/orb-closed.webp" alt="" style={{ width: 20 * F, height: 20 * F }} />
          ブルーナ {hud.count}
          {hud.combo >= 2 ? <span className="ml-1 rounded-full bg-[#c0453a] px-1.5 text-white" style={{ fontSize: 12 * F }} data-testid="trip-combo">×{hud.combo}</span> : null}
        </div>
      </div>

      {skyHint && phase === 'fly' ? (
        <svg className="pointer-events-none absolute left-1/2 animate-bounce" style={{ top: `calc(env(safe-area-inset-top) + ${70 * F}px)`, marginLeft: -22 * F, width: 44 * F, height: 56 * F, opacity: 0.85 }} viewBox="-22 -28 44 56" data-testid="trip-sky-hint">
          <path d="M0 -24 L16 2 L6 2 L6 24 L-6 24 L-6 2 L-16 2 Z" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      ) : null}

      {hint && phase === 'fly' ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-28 text-center text-[color:var(--ink)]" style={{ ...BF, fontSize: 16 * F }} data-testid="trip-hint">
          {land ? TXT.hintLand : TXT.hint}
        </div>
      ) : null}

      {land && phase === 'fly' ? (
        <>
          {stick ? (
            <div className="pointer-events-none absolute" style={{ left: stick.ox - 56, top: stick.oy - 56, width: 112, height: 112, borderRadius: 999, border: '3px solid color-mix(in srgb, var(--ink) 80%, transparent)', background: 'color-mix(in srgb, var(--paper) 53%, transparent)' }} data-testid="trip-stick">
              <div className="absolute h-12 w-12 rounded-full border-[3px] border-[color:var(--ink)] bg-[color:var(--paper)]" style={{ left: stick.kx - stick.ox + 56 - 24, top: stick.ky - stick.oy + 56 - 24 }} />
            </div>
          ) : (
            <div className="pointer-events-none absolute bottom-8 left-10 flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-[color:color-mix(in_srgb,var(--ink)_67%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_40%,transparent)]" data-testid="trip-stick-idle">
              <div className="h-12 w-12 rounded-full border-[3px] border-[color:color-mix(in_srgb,var(--ink)_67%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_67%,transparent)]" />
            </div>
          )}
          <div className={`pointer-events-none absolute bottom-8 right-10 flex h-28 w-28 items-center justify-center rounded-full border-[3px] ${hud.canGrab ? 'border-[color:var(--ink)] bg-[color:color-mix(in_srgb,var(--paper)_95%,transparent)]' : 'border-[color:color-mix(in_srgb,var(--ink)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_53%,transparent)]'}`} data-testid="trip-grab">
            <img src="/ui/bluena/orb-open.webp" alt="しまう" className={`h-16 w-16 ${hud.canGrab ? '' : 'opacity-60'}`} />
          </div>
        </>
      ) : null}
      {phase === 'fly' ? (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={toggleCalm} className="tp-pill absolute right-3 rounded-full border border-[color:color-mix(in_srgb,var(--ink)_33%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_80%,transparent)] text-[color:var(--ink)]" style={{ top: `calc(env(safe-area-inset-top) + ${56 * (big ? 1.2 : 1)}px)`, fontSize: 12 * F, padding: `${4 * F}px ${12 * F}px` }} data-testid="trip-calm" aria-pressed={calm}>
          {calm ? 'ゆったり：入' : 'ゆったり'}
        </button>
      ) : null}

      {phase === 'fly' && hud.comp && hud.comp.dist > (simple ? 20 : 34) ? (
        <div className="pointer-events-none absolute left-3 flex flex-col items-center" style={{ top: `calc(env(safe-area-inset-top) + ${92 * (big ? 1.55 : 1)}px)`, opacity: 0.85 }} data-testid="trip-compass">
          <svg width={34 * F} height={34 * F} viewBox="-17 -17 34 34" style={{ transform: `rotate(${(hud.comp.bearing * 180) / Math.PI}deg)` }}>
            <path d="M0 -13 L8 9 L0 4 L-8 9 Z" fill="var(--ink)" opacity="0.8" />
          </svg>
          <span className="tp-pill rounded-full bg-[color:color-mix(in_srgb,var(--paper)_80%,transparent)] px-2 text-[color:var(--ink)]" style={{ ...BF, fontSize: 11 * F }}>{sphere ? (visiting ? `${member.name}のツリー` : 'マイツリー') : TXT.compass} {Math.round(hud.comp.dist)}</span>
        </div>
      ) : null}
      {toast ? <div className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-[color:var(--ink)] drop-shadow-[0_1px_0_var(--paper)]" style={{ ...BF, fontSize: 18 * F }}>{toast}</div> : null}
      {phase === 'fly' ? (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => E.exit(st)} className="tp-pill absolute left-3 rounded-full border border-[color:color-mix(in_srgb,var(--ink)_33%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_80%,transparent)] text-[color:var(--ink)]" style={{ top: `calc(env(safe-area-inset-top) + ${56 * (big ? 1.2 : 1)}px)`, fontSize: 12 * F, padding: `${4 * F}px ${12 * F}px` }} data-testid="trip-exit">
          おわる
        </button>
      ) : null}

      {debug ? <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/50 px-2 py-0.5 font-mono text-white" style={{ fontSize: 12 * F }} data-testid="trip-fps">{hud.fps} fps (min {hud.fpsMin}) {quality}{hud.stats ? ` · res ${hud.stats.dpr.toFixed(2)} · ${hud.stats.calls} calls · ${Math.round(hud.stats.tris / 1000)}k tris · d${hud.stats.detail ?? 0}` : ''}</div> : null}

      {simple && visiting && phase === 'fly' && !inside ? (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => { const u = new URL(window.location.href); u.searchParams.delete('visit'); window.location.href = u.toString(); }} className="tp-pill absolute right-3 rounded-full border border-[color:color-mix(in_srgb,var(--ink)_33%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_90%,transparent)] text-[color:var(--ink)]" style={{ top: `calc(env(safe-area-inset-top) + ${96 * (big ? 1.2 : 1)}px)`, fontSize: 12 * F, padding: `${4 * F}px ${12 * F}px` }} data-testid="trip-back-home">じぶんのツリーへ</button>
      ) : null}
      {inside ? <TripGallery title={visiting ? `${member.name}のツリーのなか` : 'マイツリーのなか'} works={oldWorks(member)} big={big} bg={GALLERY_BG} onExit={() => go(false)} /> : null}
      <InkWipe run={wipeRun} onCovered={() => setInside(wantInside.current)} />
      {phase === 'fly' && skin.sphere?.garden && hud.comp ? (() => {
        // corner minimap (parchment): heading-up, you in the middle, the garden plate round My Tree
        const G = skin.sphere!.garden!;
        const sc = 38 / (G * 0.95);
        const hx = 44 + hud.comp.dist * Math.sin(hud.comp.bearing) * sc;
        const hy = 44 - hud.comp.dist * Math.cos(hud.comp.bearing) * sc;
        return (
          <svg className="pointer-events-none absolute right-3" style={{ top: `calc(env(safe-area-inset-top) + ${96 * (big ? 1.2 : 1)}px)`, width: 88 * F, height: 88 * F }} viewBox="0 0 88 88" data-testid="trip-minimap">
            <defs><clipPath id="mmclip"><circle cx="44" cy="44" r="42" /></clipPath></defs>
            <circle cx="44" cy="44" r="42" fill="#efe0bd" stroke="#6a4a2a" strokeWidth="2.5" />
            <g clipPath="url(#mmclip)">
              <circle cx={hx} cy={hy} r={G * sc} fill="#b7c98a" stroke="#e6d4b0" strokeWidth="4" />
              <circle cx={hx} cy={hy} r="4.5" fill="#8a6a48" stroke="#4a3220" strokeWidth="1.2" />
            </g>
            <path d="M44 36 L49 49 L44 46 L39 49 Z" fill="#c0453a" stroke="#4a3220" strokeWidth="1.2" />
          </svg>
        );
      })() : null}
      {ring ? (
        <svg className="pointer-events-none absolute" style={{ left: ring.x - 34 * F, top: ring.y - 34 * F, width: 68 * F, height: 68 * F, opacity: 0.85 }} viewBox="-34 -34 68 68" data-testid="trip-ring">
          <circle r="22" fill="none" stroke="var(--ink)" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="34 8 20 8" />
          {ring.pivot > 0.5 ? (
            <path d={ring.dir > 0 ? 'M-9 -2 A9 9 0 1 1 9 -2 M9 -2 l-5 -3 m5 3 l3 -5' : 'M9 -2 A9 9 0 1 0 -9 -2 M-9 -2 l5 -3 m-5 3 l-3 -5'} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          ) : (
            <path d={`M0 8 L0 -8 M-6 -3 L0 -9 L6 -3`} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" opacity={0.4 + 0.6 * ring.go} />
          )}
        </svg>
      ) : null}
      {simple && panel && phase === 'fly' && !inside ? (() => {
        const cat = CATEGORIES[panel.cat];
        const on = pushedIds.includes(cat.id);
        const posts = [0, 1, 2].map((i) => works[(panel.cat * 3 + i) % works.length]);
        return (
          <div className="absolute inset-x-0 bottom-0 flex justify-center px-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }} onPointerDown={(e) => e.stopPropagation()} data-testid="trip-tree-panel">
            <div className="w-full rounded-2xl border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--paper)_94%,transparent)] p-3 text-[color:var(--ink)]" style={{ maxWidth: 420 * Math.min(1.5, F) }}>
              <div className="flex items-center justify-between gap-2">
                <div style={{ ...BF, fontSize: 20 * F }}>{cat.name}の木</div>
                <button type="button" onClick={() => setPanel(null)} className="rounded-full px-3 py-1" style={{ fontSize: 13 * F }} aria-label="とじる">とじる</button>
              </div>
              <div className="mt-2 flex gap-2">
                {posts.map((src, i) => <img key={i} src={src} alt="" className="rounded-lg border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] object-cover" style={{ width: 64 * F, height: 64 * F }} />)}
              </div>
              {!visiting ? <button type="button" onClick={() => { const u = new URL(window.location.href); u.searchParams.set('visit', panel.cat % 2 ? 'friend2' : 'friend1'); window.location.href = u.toString(); }} className="mt-2 w-full rounded-full border border-[color:color-mix(in_srgb,var(--ink)_30%,transparent)] py-1.5" style={{ fontSize: 13 * F }} data-testid="trip-visit">この木のともだちのツリーへ（試作）</button> : null}
              <button type="button" onClick={togglePush} className="mt-3 w-full rounded-full py-2 font-bold" style={{ background: on ? 'transparent' : 'var(--accent)', color: on ? 'var(--ink)' : '#fff', border: '2px solid var(--accent)', fontSize: 16 * F }} data-testid="trip-push">
                {on ? '推すをやめる' : '推す'}
              </button>
              {panelNote ? <div className="mt-2 text-center" style={{ fontSize: 12 * F }}>{panelNote}</div> : <div className="mt-2 text-center opacity-70" style={{ fontSize: 12 * F }}>{on ? 'マイツリーのそばに立っているよ' : '推すと、いつもマイツリーのそばに立つよ'}（{pushedIds.length}/{MAX_PUSHED}）</div>}
            </div>
          </div>
        );
      })() : null}
      {phase === 'done' ? <Done lm={TXT.landmarks} stat={E.summary(st)} count={E.summary(st).count} works={E.summary(st).works.map((w) => works[w])} onAgain={() => (setRun((r) => r + 1), setPhase('fly'), (lastCount.current = 0), setHint(true))} /> : null}
    </main>
  );
}

/** the end of the trip: a short "collected N things" summary, then home (the Moon sorts them later) */
function Done({ stat, count, works, lm, onAgain }: { lm: string; stat: ReturnType<typeof tripSummary>; count: number; works: string[]; onAgain: () => void }) {
  const shown = works.slice(0, 8);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[color:color-mix(in_srgb,var(--deep)_85%,transparent)] px-6 text-[color:var(--paper2)]" data-testid="trip-done">
      <div className="text-2xl" style={BF}>旅のおわり</div>
      <div className="flex items-center gap-2 text-lg" style={BF}>
        <img src="/ui/bluena/orb-closed.webp" alt="" className="h-9 w-9" />
        ブルーナに {count}こ しまったよ
      </div>
      <div className="text-sm opacity-80" style={BF}>{Math.floor(stat.seconds / 60)}分{stat.seconds % 60}秒　{stat.landmarks}{lm}</div>
      {shown.length ? (
        <div className="flex max-w-xs flex-wrap justify-center gap-2">
          {shown.map((src, i) => <img key={i} src={src} alt="" className="h-14 w-14 rounded-lg border-2 border-[color:var(--paper2)] object-cover" />)}
        </div>
      ) : null}
      <div className="mt-2 flex gap-3">
        <a href="/" className="rounded-full bg-[color:var(--paper2)] px-6 py-3 font-bold text-[color:var(--ink)]" data-testid="trip-home">ホームへもどる</a>
        <button type="button" className="rounded-full border border-[color:color-mix(in_srgb,var(--paper2)_53%,transparent)] px-5 py-3" onClick={onAgain} data-testid="trip-again">もう一度</button>
      </div>
    </div>
  );
}
