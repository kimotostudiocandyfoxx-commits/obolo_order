'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { lightMode } from '@/lib/perf/lightMode';
import { bend } from '@/components/meadow/look';
import { areaFor } from '@/lib/temple/areas';
import { settle, type Area } from '@/lib/temple/hall';
import { floorFrom } from './templeArt';
import { lampFrom } from './hallBuild';
import { meadowFrom } from '@/lib/temple/gate';
import { createTempleWorld, type TempleWorld } from './templeWorld';
import { FP_CFG, NO_INPUT, groundPoint, newFp, pose, stepFp, wrapPi, type FpState, type Goal, type YawLimit } from '@/lib/temple/fp/rig';
import { DEFAULT_AVATAR, areaOfStep, canSkip, initialState, isStepId, reduce, viewOf, withDefaults, type Avatar, type Ev, type StartState, type StepId } from '@/lib/temple/fp/flow';
import { load as loadSaved, save as saveSaved, clear as clearSaved, mockApi, type StartApi } from '@/lib/temple/fp/persist';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { FpControls, newInp } from './fp/FpControls';
import { FittingUi, type TabId } from './fp/FittingUi';
import { MonbanDialog } from './fp/MonbanDialog';
import { BOOTH_AT, BOOTH_FRONT, ROOM_AT, buildBooth, buildRoom, type Booth, type Room } from './fp/fittingRoom';
import { StartFallback } from './fp/StartFallback';
import { plate } from './TempleUi';
import { getBrushCover, releaseBrushCover } from '@/components/moon3d/brushCover';

/**
 * TempleStart: the real start of the story as ONE interactive scene (design/spec/moon-core/TEMPLE-START.md). First person (eye height, no avatar yet) through the gate, MONBAN's reception, the door and the hall to the
 * fitting room's curtain; inside the fitting room the avatar is made on the pedestal; stepping out, the camera rises into the overhead view and the new avatar walks to the rocket (the existing launch).
 * It is built ON the temple world (templeWorld.ts, its optional `camBlend` / `freeze` / `noBody` / `monbanAt`): the gate and the hall are the same builders as /temple; the booth and the room are components/temple/fp/fittingRoom.ts.
 * The save calls go through `api` (the lab passes a mock); the progress is kept in localStorage (lib/temple/fp/persist.ts) so a reload goes on where the member stopped.
 */
const GATE_START = { x: 0, z: 11.2 }, HALL_START = { x: 0, z: 12.6 };
const MONBAN_SPOT = { x: 0, z: 0.7, r: 0.5 };
const DOOR = { x: 0, z: -25.6 };
const TOP = new THREE.Vector3();
const HERO_FACE_WEST = (3 * Math.PI) / 2;
const ease3 = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
/** streamed while the member reads MONBAN and types (the gate is up): the hall's generated pieces, the rocket and the default animal, one after the other at low priority (the browser cache serves them to the hall's loaders) */
const HALL_PREFETCH = ['/temple/hall/column.webp', '/temple/hall/floor.webp', '/temple/hall/dais.glb', '/temple/hall/arch.glb', '/temple/hall/ped.glb', '/temple/hall/lamp.glb', '/temple/hall/banner.webp', '/temple/hall/medallion.webp', '/temple/hall/heart.glb', '/temple/hall/crystal.glb', '/temple/hall/book.webp', '/lab/moon/rocket_door.glb', '/animal3d/cat.glb', '/animal3d/cat.maskA.png', '/animal3d/cat.maskB.png', '/animal3d/cat.maskC.png', '/animal3d/cat.stats.json'];
type Mode = 'fp' | 'room' | 'blend' | 'overhead';
declare global { interface Window { __tstart?: { state: () => StartState; mode: () => Mode; rig: () => FpState; teleportRig: (x: number, z: number, yaw?: number) => void; world: () => TempleWorld | null; stats: () => Record<string, number | string | boolean>; room: () => Room | null; dispatch: (e: Ev) => void } } }

export type TempleStartProps = { api?: StartApi; storage?: Storage | null; /** QA: start at this step */ initialStep?: StepId | null; reduced?: boolean; forceFallback?: boolean; onLaunched?: () => void };

export function TempleStart({ api: apiProp, storage, initialStep, reduced: reducedProp, forceFallback, onLaunched }: TempleStartProps) {
  const params = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const reduced = useMemo(() => reducedProp ?? (params.get('reduced') === '1' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), [reducedProp, params]);
  const light = useMemo(() => lightMode(), []);
  const api = useMemo(() => apiProp ?? mockApi({ fail: params.get('fail') === 'reception' ? 'reception' : params.get('fail') === 'avatar' ? 'avatar' : null, delayMs: Number(params.get('delay') ?? 350) }), [apiProp, params]);
  const store = storage === undefined ? (typeof window === 'undefined' ? null : window.localStorage) : storage;
  const [st, setSt] = useState<StartState>(() => {
    if (params.get('fresh') === '1') clearSaved(store);
    if (initialStep && isStepId(initialStep)) return withDefaults({ ...initialState(), step: initialStep, ...(initialStep === 'fitting' ? { draft: DEFAULT_AVATAR } : {}) });
    return loadSaved(store);
  });
  const stRef = useRef(st); stRef.current = st;
  const dispatch = useCallback((e: Ev) => setSt((s) => reduce(s, e)), []);
  useEffect(() => { if (params.get('persist') !== '0') saveSaved(store, st); }, [st, store, params]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<TempleWorld | null>(null);
  const modeRef = useRef<Mode>('fp');
  const inp = useRef(newInp()).current;
  const rig = useRef<FpState>(newFp(GATE_START.x, GATE_START.z, 0));
  const goal = useRef<Goal | null>(null);
  const fpArea = useRef<Area | null>(null);
  const monSolid = useRef<{ x: number; z: number; r: number } | null>(null);
  const trans = useRef<'door' | 'curtain' | 'exit' | 'room-in' | null>(null);
  const roomRef = useRef<Room | null>(null);
  const boothRef = useRef<Booth | null>(null);
  const animalRef = useRef<Animal3d | null>(null);
  const animalCache = useRef(new Map<string, Animal3d>());
  const tRoom = useRef(0), tBlend = useRef(0);
  const blendFrom = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null>(null);
  const roomFrom = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const dragYaw = useRef(0), dragging = useRef<number | null>(null);
  const objRef = useRef<HTMLDivElement>(null);
  const hintOnce = useRef(false);
  const worldT = useRef(0);

  const [fallback, setFallback] = useState(false);
  /** the member chose 「2Dで すすむ」 (accessibility, weak devices): the simple 2D profile flow takes over; the 3D world is disposed */
  const [twoD, setTwoD] = useState(false);
  const [ready, setReady] = useState(false);
  const [fade, setFade] = useState(true);
  const [mode, setMode] = useState<Mode>('fp');
  const [prompt, setPrompt] = useState<null | 'talk' | 'enter'>(null);
  const [dialog, setDialog] = useState(false);
  const [tab, setTab] = useState<TabId>('animal');
  const [roomReady, setRoomReady] = useState(false);
  const [near, setNear] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [done, setDone] = useState(false);
  const [hint, setHint] = useState(true);
  const [loadErr, setLoadErr] = useState(0);
  const [retry, setRetry] = useState(0);
  const areaId = areaOfStep(st.step);
  const setModeBoth = (m: Mode) => { modeRef.current = m; setMode(m); };
  const dur = (s: number) => (reduced ? Math.min(s, 0.18) : s);
  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, reduced ? Math.min(ms, 120) : ms));

  // ---------------------------------------------------------------- the world of the current area
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const wgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
    if (forceFallback || !wgl || params.get('nowebgl') === '1' || params.get('flow') === '2d') { setFallback(true); return; }
    let gone = false, w: TempleWorld | null = null, iv = 0;
    setReady(false); setRoomReady(false);
    const s0 = stRef.current;
    const isGate = areaId === 'gate';
    const area = areaFor(areaId, true);
    // the first-person walking area: wider than the overhead one (the walker may go between the columns, up to the booth), MONBAN is a solid at the gate
    const monS = { ...MONBAN_SPOT, r: 0.6 };
    monSolid.current = isGate ? monS : null;
    const fpa: Area = isGate
      ? { ...area, bounds: { ...area.bounds, z0: -27.2 }, solids: [...area.solids, monS] }
      : { ...area, bounds: { x0: -3.95, x1: 5.0, z0: -12.5, z1: 13.4 }, solids: area.solids.filter((x) => !(Math.abs(x.x - 1.55) < 0.01 && Math.abs(x.z - 4.9) < 0.01)) };
    fpArea.current = fpa;
    const overhead0 = viewOf(s0.step) === 'overhead';
    const start = isGate ? GATE_START : HALL_START;
    rig.current = newFp(start.x, start.z, 0); rig.current.yawT = 0;
    goal.current = null;
    const lim: YawLimit = isGate ? null : { centre: 0, range: 2.1 };
    const meadow = meadowFrom(window.location.search);
    // created one tick later: a strict-mode remount (dev) must not build a world on a canvas whose context the first one just released
    const boot = () => {
    if (gone) return;
    try {
      w = createTempleWorld({
        canvas, area, light, dpr: Number(params.get('dpr')) || 1, member: 'p2', noBody: true, gateGen: true, hallGen: true, meadow, floor: floorFrom(params.get('floor')), lamp: lampFrom(params.get('lamp')), outline: params.get('outline') !== '0',
        monbanModel: params.get('monban') !== 'prim', reduced, intro: false,
        ...(isGate ? { monbanAt: MONBAN_SPOT } : {}),
        ...(overhead0 && !isGate ? { start: { x: -2.2, z: 3.4, face: HERO_FACE_WEST } } : {}),
        onExit: () => undefined, onArrive: () => undefined, onProject: () => undefined, onTap: () => undefined,
        blocked: () => false,
        freeze: () => modeRef.current !== 'overhead',
        viewerAt: () => (modeRef.current === 'fp' ? { x: rig.current.x, z: rig.current.z } : null),
        onNear: (n) => setNear(n),
        onLaunchState: (a) => setLaunching(a),
        // the seam: the host takes over (the Moon would open the planet chooser here); the prototype shows its closing card under the brush cover and lifts the cover onto it
        onLaunchComplete: () => { setDone(true); onLaunched?.(); void getBrushCover()?.animate(1, 0, 1500); return true; },
        camBlend: (dt, follow) => frameCam(dt, follow, fpa, lim),
      });
    } catch (e) { console.warn('templestart: the 3D scene could not start; using the 2D flow', e); setFallback(true); return; }
    worldRef.current = w;
    // the booth (outside) goes into the hall scene; the room (inside) is built once, hidden, far from the hall
    if (!isGate) {
      const booth = buildBooth({ decorate: (m, k) => bend(m, k), outline: params.get('outline') !== '0' });
      w.scene.add(booth.group); boothRef.current = booth; void booth.loadGen();
      if (!overhead0 && w.monban) w.monban.group.visible = false; // MONBAN stays at the gate while the story is first person
      const room = buildRoom({ reduced }); room.setVisible(false); w.scene.add(room.group); roomRef.current = room; void room.loadGen();
      // the hero: a figure stands in the world as soon as there is an avatar
      if (stRef.current.avatar) void putHero(w, stRef.current.avatar);
    }
    // the first-person view hides the (empty) hero; the overhead steps start at the booth
    if (overhead0) setModeBoth('overhead'); else setModeBoth('fp'); // a start in the room itself (?step=fitting) opens it once the scene is loaded
    // the scene counts as loaded when its triangle count stops changing (the generated pieces arrive one by one), at least a moment, at most a while
    let last = -1, still = 0, t0 = performance.now();
    iv = window.setInterval(() => {
      if (gone || !w) return;
      const tr = w.stats().hallTris + (w.stats().tris || 0) * 0; still = tr === last ? still + 1 : 0; last = tr;
      const el = performance.now() - t0;
      if ((still >= 4 && el > 1200) || el > 9000) { window.clearInterval(iv); setReady(true); }
    }, 200);
    window.__tstart = { state: () => stRef.current, mode: () => modeRef.current, rig: () => rig.current, teleportRig: (x, z, yaw = rig.current.yaw) => { rig.current.x = x; rig.current.z = z; rig.current.yaw = rig.current.yawT = yaw; }, world: () => worldRef.current, stats: () => ({ ...(w?.stats() ?? {}), mode: modeRef.current, step: stRef.current.step } as Record<string, number | string | boolean>), room: () => roomRef.current, dispatch };
    };
    const bootT = window.setTimeout(boot, 0);
    return () => {
      gone = true; window.clearTimeout(bootT); window.clearInterval(iv);
      for (const a of animalCache.current.values()) a.dispose();
      animalCache.current.clear(); animalRef.current = null;
      boothRef.current?.dispose(); boothRef.current = null; roomRef.current?.dispose(); roomRef.current = null;
      releaseBrushCover(); w?.dispose(); worldRef.current = null; delete window.__tstart;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaId, retry, forceFallback, twoD]);
  useEffect(() => { if (ready && stRef.current.step !== 'fitting') { const t = window.setTimeout(() => { if (!trans.current) setFade(false); }, 80); return () => window.clearTimeout(t); } }, [ready]);

  useEffect(() => {
    if (!ready || areaId !== 'gate' || light || params.get('prefetch') === '0') return;
    let stop = false;
    void (async () => { for (const u of HALL_PREFETCH) { if (stop) return; try { await fetch(u, { cache: 'force-cache', priority: 'low' } as RequestInit); } catch { /* offline: the hall loads them itself */ } } })();
    return () => { stop = true; };
  }, [ready, areaId, light, params]);

  // ---------------------------------------------------------------- the animal (the avatar): loaded once per animal, recoloured in place
  const getAnimal = useCallback(async (a: Avatar): Promise<Animal3d> => {
    let an = animalCache.current.get(a.animal);
    if (!an) { an = await loadAnimal3d(a.animal); animalCache.current.set(a.animal, an); }
    await an.setStyle(a.colour, a.look);
    return an;
  }, []);
  const putHero = useCallback(async (w: TempleWorld, a: Avatar) => {
    try {
      const an = await getAnimal(a);
      if (worldRef.current !== w) return;
      animalRef.current = an;
      roomRef.current?.setAvatar(null, 1);
      w.player.clear(); an.root.position.set(0, 0, 0); an.root.rotation.set(0, 0, 0); an.root.scale.setScalar(w.heroH); w.player.add(an.root);
    } catch (e) { console.warn('templestart: the avatar could not be loaded', e); setLoadErr((n) => n + 1); }
  }, [getAnimal]);

  // ---------------------------------------------------------------- the camera (called by the world every frame; null = the world's own follow camera)
  const aspectOf = () => { const c = canvasRef.current; return c && c.clientHeight ? c.clientWidth / c.clientHeight : 0.46; };
  const frameCam = (dt: number, follow: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }, area: Area, lim: YawLimit) => {
    const w = worldRef.current; if (!w) return null;
    worldT.current += dt;
    const m = modeRef.current, s = stRef.current;
    // the avatar's small walking motion in the overhead view
    if (animalRef.current && m !== 'room') {
      const h = w.hero(), moving = Math.min(1, h.speed / 2), root = animalRef.current.root;
      root.position.y = reduced ? 0 : Math.abs(Math.sin(worldT.current * 9)) * 0.05 * moving; root.rotation.z = reduced ? 0 : Math.sin(worldT.current * 9) * 0.05 * moving;
    }
    if (m === 'fp') {
      const r = rig.current;
      // after the reception MONBAN floats aside (x 2.1) so the path is free
      if (w.monban && monSolid.current && s.received) { const g = w.monban.group; g.position.x += (2.1 - g.position.x) * (1 - Math.exp(-dt * (reduced ? 30 : 1.6))); monSolid.current.x = g.position.x; }
      const dialogOpen = s.step === 'reception' || trans.current !== null;
      // taps: the ground (walk there) or one of the two people / things we can walk up to
      if (inp.tap && !dialogOpen) {
        const t = inp.tap; inp.tap = null;
        const rect = canvasRef.current!.getBoundingClientRect();
        const nx = ((t.x - rect.left) / rect.width) * 2 - 1, ny = -(((t.y - rect.top) / rect.height) * 2 - 1);
        const targ = s.step === 'gate' ? { x: MONBAN_SPOT.x, y: 0.8, z: MONBAN_SPOT.z } : s.step === 'hall' ? { x: BOOTH_FRONT.x, y: 1.3, z: BOOTH_FRONT.z } : null;
        const aspect = aspectOf();
        let hit = false;
        if (targ) { const sp = w.screenOf(targ.x, targ.y, targ.z); const px = (sp.x - rect.width / 2) / (rect.width / 2), py = -(sp.y - rect.height / 2) / (rect.height / 2); if (sp.z < 1 && Math.hypot((px - nx) * rect.width, (py - ny) * rect.height) < 150) { goal.current = { x: targ.x, z: targ.z, r: s.step === 'gate' ? 2.3 : 0.5 }; hit = true; } }
        if (!hit) { const g = groundPoint(r, nx, ny, pose(r, aspect).fov, aspect); if (g) { const p = settle(area, g.x, g.z, FP_CFG.radius); goal.current = { x: p.x, z: p.z, r: 0.35 }; } }
        setHint(false);
      }
      const stick = Math.hypot(inp.moveX, inp.moveY) > 0.05;
      if (stick) goal.current = null;
      const ly = inp.lookYaw, lp = inp.lookPitch; inp.lookYaw = 0; inp.lookPitch = 0;
      if (ly || lp || stick) setHint((h) => (h ? false : h));
      stepFp(area, r, { moveX: inp.moveX, moveY: inp.moveY, lookYaw: ly, lookPitch: lp }, dt, { lim, goal: goal.current, frozen: dialogOpen && trans.current === null });
      if (goal.current && Math.hypot(goal.current.x - r.x, goal.current.z - r.z) <= goal.current.r) goal.current = null;
      // the objective: MONBAN (gate), the door (path), the curtain (hall); the arrow shows when it is not in front
      const obj = s.step === 'gate' ? MONBAN_SPOT : s.step === 'path' ? DOOR : s.step === 'hall' ? BOOTH_FRONT : null;
      if (obj && objRef.current) {
        const off = wrapPi(Math.atan2(obj.x - r.x, -(obj.z - r.z)) - r.yaw);
        const show = Math.abs(off) > 0.5 && trans.current === null;
        objRef.current.style.opacity = show ? '1' : '0';
        const a = objRef.current.firstElementChild as HTMLElement | null; if (a) a.style.transform = `rotate(${(off * 180) / Math.PI}deg)`;
      }
      // triggers
      if (!trans.current) {
        if (s.step === 'gate') {
          const d = Math.hypot(MONBAN_SPOT.x - r.x, MONBAN_SPOT.z - r.z);
          setPrompt((p) => (d < 4.6 ? (p === 'talk' ? p : 'talk') : p === 'talk' ? null : p));
          if (d < 2.7) { setPrompt(null); setHint(false); goal.current = null; setDialog(true); dispatch({ t: 'near-monban' }); }
        } else if (s.step === 'path') {
          if (r.z < DOOR.z && Math.abs(r.x) < 2.4) void goDoor();
        } else if (s.step === 'hall') {
          const d = Math.hypot(BOOTH_FRONT.x - r.x, BOOTH_FRONT.z - r.z);
          setPrompt((p) => (d < 3 ? (p === 'enter' ? p : 'enter') : p === 'enter' ? null : p));
          if (d < 0.8) void goCurtain();
        }
      }
      const pz = pose(r, aspectOf(), { reduced });
      return { pos: TOP.set(...pz.pos).clone(), look: new THREE.Vector3(...pz.look), fov: pz.fov, bend: 0 };
    }
    if (m === 'room') {
      tRoom.current += dt;
      const k = ease3(tRoom.current / dur(1.5)), asp = aspectOf();
      const rest = new THREE.Vector3(ROOM_AT.x, 1.25, ROOM_AT.z + 4.9), restLook = new THREE.Vector3(ROOM_AT.x, 0.8, ROOM_AT.z);
      const from = roomFrom.current ?? { pos: new THREE.Vector3(ROOM_AT.x, 1.5, ROOM_AT.z + 6.8), look: restLook };
      const fov = asp < 0.9 ? 54 : 38;
      const cam = w.cam; const vo = Math.round((canvasRef.current?.clientHeight ?? 800) * (asp < 0.9 ? 0.16 : 0.1));
      if (!cam.view || cam.view.offsetY !== vo) cam.setViewOffset(canvasRef.current?.clientWidth ?? 390, canvasRef.current?.clientHeight ?? 844, 0, vo, canvasRef.current?.clientWidth ?? 390, canvasRef.current?.clientHeight ?? 844);
      // the avatar turns slowly (a drag turns it by hand and it eases back)
      const auto = reduced ? 0 : Math.sin(worldT.current * 0.55) * 0.55;
      dragYaw.current *= dragging.current === null ? Math.exp(-dt * 0.6) : 1;
      roomRef.current?.update(worldT.current, auto + dragYaw.current);
      return { pos: from.pos.clone().lerp(rest, k), look: from.look.clone().lerp(restLook, k), fov, bend: 0 };
    }
    if (m === 'blend') {
      tBlend.current += dt;
      const f = blendFrom.current!; const k = ease3(tBlend.current / dur(2.8));
      const pos = f.pos.clone().lerp(follow.pos, k), look = f.look.clone().lerp(follow.look, k);
      if (k >= 1) { setModeBoth('overhead'); trans.current = null; }
      return { pos, look, fov: f.fov + (follow.fov - f.fov) * k, bend: k };
    }
    return null;
  };

  // ---------------------------------------------------------------- transitions
  const goDoor = useCallback(async () => {
    if (trans.current) return; trans.current = 'door';
    goal.current = { x: DOOR.x, z: -27.0, r: 0.2 };
    await wait(500); setFade(true); await wait(600);
    trans.current = null; dispatch({ t: 'through-door' });
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps
  const goRevisit = useCallback(async () => {
    if (trans.current) return; trans.current = 'room-in'; setFade(true); await wait(450);
    dispatch({ t: 'enter-room' });
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps
  const goCurtain = useCallback(async () => {
    if (trans.current) return; trans.current = 'curtain'; setPrompt(null);
    goal.current = { x: BOOTH_FRONT.x + 0.05, z: BOOTH_FRONT.z, r: 0.1 };
    await wait(450); setFade(true); await wait(550);
    dispatch({ t: 'at-curtain' });
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps
  const enterRoomView = useCallback(async (fromOverhead: boolean) => {
    const w = worldRef.current, room = roomRef.current, booth = boothRef.current; if (!w || !room) return;
    // the avatar on the pedestal (the saved one, or the draft); a first visit starts from the default
    const a = stRef.current.draft ?? stRef.current.avatar ?? DEFAULT_AVATAR;
    try { const an = await getAnimal(a); w.player.remove(an.root); animalRef.current = an; room.setAvatar(an.root, w.heroH); } catch (e) { console.warn('templestart: the avatar could not be loaded', e); setLoadErr((n) => n + 1); }
    w.setEnvVisible(false); booth?.setVisible(false); w.player.visible = false; room.setVisible(true);
    w.scene.background = new THREE.Color('#e9e1f3');
    tRoom.current = 0; roomFrom.current = null; dragYaw.current = 0;
    setModeBoth('room'); setRoomReady(true); setTab('animal');
    void fromOverhead;
    trans.current = null; setFade(false);
  }, [getAnimal]); // eslint-disable-line react-hooks/exhaustive-deps
  const leaveRoomView = useCallback(async () => {
    const w = worldRef.current, room = roomRef.current, booth = boothRef.current; if (!w || !room) return;
    trans.current = 'exit'; setFade(true); await wait(420);
    const an = animalRef.current;
    room.setAvatar(null, 1); room.setVisible(false); w.cam.clearViewOffset(); w.scene.background = null;
    w.setEnvVisible(true); booth?.setVisible(true); w.player.visible = true;
    if (an) { w.player.clear(); an.root.position.set(0, 0, 0); an.root.rotation.set(0, 0, 0); an.root.scale.setScalar(w.heroH); w.player.add(an.root); }
    w.teleport(-2.2, BOOTH_AT.z, HERO_FACE_WEST); w.skipIntro();
    blendFrom.current = { pos: new THREE.Vector3(BOOTH_FRONT.x - 0.25, FP_CFG.eye, BOOTH_AT.z), look: new THREE.Vector3(1.5, 0.95, BOOTH_AT.z), fov: aspectOf() < 0.9 ? FP_CFG.fovPortrait : FP_CFG.fovLandscape };
    tBlend.current = 0; setRoomReady(false);
    setModeBoth('blend'); setFade(false);
    if (stRef.current.step === 'exit') { await wait(2900); dispatch({ t: 'exited' }); }
    trans.current = null;
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // react to the step: the room opens at 'fitting', the way out runs after 「きる」, a launch starts
  const prevStep = useRef<StepId>(st.step);
  useEffect(() => {
    const was = prevStep.current; prevStep.current = st.step;
    if (!ready || !worldRef.current) return;
    if (st.step === 'fitting' && modeRef.current !== 'room') void enterRoomView(was === 'rocket');
    if (was === 'fitting' && (st.step === 'exit' || st.step === 'rocket') && modeRef.current === 'room') void leaveRoomView();
    if (st.step === 'exit' && modeRef.current === 'fp') { setModeBoth('overhead'); }
  }, [st.step, ready, enterRoomView, leaveRoomView]);
  // a first visit that is loaded straight into the room (?step=fitting) or straight to the overhead steps
  useEffect(() => { if (ready && st.step === 'fitting' && modeRef.current !== 'room' && areaId === 'hall') void enterRoomView(false); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && st.step === 'rocket' && modeRef.current === 'overhead' && areaId === 'hall' && st.avatar && worldRef.current && !animalRef.current) void putHero(worldRef.current, st.avatar); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.step === 'reception' && !dialog) setDialog(true); }, [st.step, dialog]);

  // ---------------------------------------------------------------- the fitting room's changes apply at once
  const pick = useCallback((patch: Partial<Avatar>) => {
    const cur = stRef.current.draft ?? DEFAULT_AVATAR; const next = { ...cur, ...patch };
    dispatch({ t: 'draft', avatar: next });
    const w = worldRef.current, room = roomRef.current; if (!w || !room) return;
    void (async () => {
      try {
        const an = await getAnimal(next);
        if (stRef.current.draft && (stRef.current.draft.animal !== next.animal)) return; // a newer pick won
        if (animalRef.current !== an) { room.setAvatar(null, 1); animalRef.current = an; room.setAvatar(an.root, w.heroH); }
      } catch (e) { console.warn('templestart: could not load', e); }
    })();
  }, [dispatch, getAnimal]);
  const onSaveAvatar = useCallback(async () => {
    const a = stRef.current.draft; if (!a) return;
    dispatch({ t: 'save-start' });
    const r = await api.saveAvatar(a);
    if (r.ok) dispatch({ t: 'dressed' }); else dispatch({ t: 'save-fail', what: 'save_avatar' });
  }, [api, dispatch]);
  const onRevert = useCallback(() => {
    dispatch({ t: 'revert' });
    const a = stRef.current.avatar ?? DEFAULT_AVATAR; pick(a);
  }, [dispatch, pick]);
  const onSaveReception = useCallback(async (name: string, y: number, m: number) => {
    dispatch({ t: 'name', name }); dispatch({ t: 'save-start' });
    const r = await api.saveReception(name, y, m);
    if (r.ok) dispatch({ t: 'received' }); else dispatch(r.code === 'NAME' ? { t: 'invalid', what: 'name' } : r.code === 'BIRTH' ? { t: 'invalid', what: 'birth' } : { t: 'save-fail', what: 'save_reception' });
    if (!r.ok && (r.code === 'NAME' || r.code === 'BIRTH')) dispatch({ t: 'save-fail', what: 'save_reception' });
  }, [api, dispatch]);
  const skip = useCallback(() => {
    const s = stRef.current, w = worldRef.current;
    if (s.step === 'rocket') { w?.teleport(0, -5.4); return; }
    if (s.step === 'gate') { rig.current.x = MONBAN_SPOT.x; rig.current.z = 4.2; }
    if (s.step === 'reception') setDialog(false);
    if (s.step === 'path') { trans.current = null; setFade(true); }
    if (s.step === 'hall') { trans.current = null; setFade(true); }
    dispatch({ t: 'skip' });
  }, [dispatch]);
  const again = useCallback(async () => {
    const b = getBrushCover();
    await b?.animate(0, 1, 1000);
    setDone(false); dispatch({ t: 'launched' }); dispatch({ t: 'again' }); worldRef.current?.launch.restore();
    await b?.animate(1, 0, 1500);
  }, [dispatch]);
  const startLaunch = useCallback(() => { const w = worldRef.current; if (!w) return; dispatch({ t: 'launch' }); w.launch.start(); }, [dispatch]);

  // dragging the avatar in the room turns it
  const onRoomDown = (e: React.PointerEvent) => { dragging.current = e.pointerId; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const onRoomMove = (e: React.PointerEvent) => { if (dragging.current === e.pointerId) dragYaw.current += e.movementX * 0.012; };
  const onRoomUp = () => { dragging.current = null; };

  if (fallback || twoD) return <StartFallback onDone={() => { setDone(true); onLaunched?.(); }} done={done} />;
  const view = mode === 'fp' ? 'fp' : mode === 'room' ? 'room' : 'overhead';
  const showFp = mode === 'fp' && !dialog && !fade;
  const draft = st.draft ?? st.avatar ?? DEFAULT_AVATAR;
  return (
    <div ref={rootRef} data-templestart data-step={st.step} data-view={view} data-ready={ready ? '1' : '0'} data-net={st.net} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#e9e3f1', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', fontFamily: FONT }}>
      <canvas key={`${areaId}:${retry}`} ref={canvasRef} data-templestart-canvas style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
      {mode === 'fp' && <FpControls inp={inp} disabled={!showFp} reduced={reduced} />}
      {/* first-person overlays: the objective arrow, the talk / enter prompt, the hints */}
      {mode === 'fp' && (
        <>
          <div ref={objRef} aria-hidden data-fp-arrow style={{ position: 'absolute', left: '50%', top: 'max(64px, calc(env(safe-area-inset-top) + 52px))', transform: 'translateX(-50%)', zIndex: 12, opacity: 0, transition: 'opacity .25s', pointerEvents: 'none' }}>
            <svg width="44" height="44" viewBox="0 0 44 44" style={{ transition: 'transform .1s' }}><circle cx="22" cy="22" r="20" fill={`${CREAM}ee`} stroke={`${INK}77`} strokeWidth="3" /><path d="M22 9l9 18-9-4-9 4z" fill="#e0798f" stroke={INK} strokeWidth="2" strokeLinejoin="round" /></svg>
          </div>
          {prompt && !dialog && !fade && <button type="button" data-fp-prompt={prompt} onClick={() => { goal.current = prompt === 'talk' ? { x: MONBAN_SPOT.x, z: MONBAN_SPOT.z, r: 2.4 } : { x: BOOTH_FRONT.x, z: BOOTH_FRONT.z, r: 0.6 }; }} style={{ ...plate(true), position: 'absolute', left: '50%', bottom: 'max(150px, calc(env(safe-area-inset-bottom) + 130px))', transform: 'translateX(-50%)', zIndex: 15, minWidth: 110 }}>{prompt === 'talk' ? 'はなす' : 'はいる'}</button>}
          {hint && showFp && !hintOnce.current && (
            <div aria-hidden data-fp-hint style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(26px, env(safe-area-inset-bottom))', zIndex: 11, display: 'flex', justifyContent: 'space-between', padding: '0 18px', pointerEvents: 'none', fontWeight: 900, fontSize: 15, color: INK }}>
              <span style={{ ...hintPill }}>ひだり あるく</span><span style={{ ...hintPill }}>みぎ みる</span>
            </div>
          )}
        </>
      )}
      {/* 「2Dで すすむ」: always at the start corner while the story is first person (accessibility, weak devices) */}
      {mode === 'fp' && !fade && !launching && <button type="button" data-start-2d onClick={() => setTwoD(true)} style={{ ...plate(), position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 25, minWidth: 96 }}>2Dで すすむ</button>}
      {/* the skip: jumps to the next step (QA, and members in a hurry) */}
      {canSkip(st) && !dialog && !fade && mode !== 'room' && !launching && <button type="button" data-start-skip onClick={skip} style={{ ...plate(), position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 25, minWidth: 76 }}>すすむ</button>}
      {/* MONBAN's reception */}
      {dialog && (st.step === 'reception' || st.step === 'path') && <MonbanDialog initialName={st.received ? st.name : ''} net={st.net} error={st.error} onSave={(n, y, m) => void onSaveReception(n, y, m)} onClose={() => setDialog(false)} />}
      {/* the fitting room */}
      {mode === 'room' && roomReady && (
        <>
          <div data-room-drag onPointerDown={onRoomDown} onPointerMove={onRoomMove} onPointerUp={onRoomUp} onPointerCancel={onRoomUp} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 300, zIndex: 10, touchAction: 'none' }} />
          <FittingUi revisit={st.revisit} draft={draft} tab={tab} onTab={setTab} onPick={pick} onSave={() => void onSaveAvatar()} onRevert={onRevert} net={st.net} error={st.error} changed={!!st.draft && JSON.stringify(st.draft) !== JSON.stringify(st.avatar ?? DEFAULT_AVATAR)} {...(st.revisit ? { onLeave: () => { dispatch({ t: 'revert' }); dispatch({ t: 'leave-room' }); } } : {})} />
        </>
      )}
      {/* the overhead steps: 「きがえる」 over the booth, 「のる」 at the rocket */}
      {mode === 'overhead' && st.step === 'rocket' && !launching && <button type="button" data-revisit onClick={() => { void goRevisit(); }} style={{ ...plate(), position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 25, minWidth: 96 }}>きがえる</button>}
      {mode === 'overhead' && near && !launching && st.step === 'rocket' && <button type="button" data-temple-launch onClick={startLaunch} style={{ ...plate(true), position: 'absolute', left: '50%', bottom: 'max(70px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 20, minWidth: 110 }}>のる</button>}
      {done && (
        <div data-start-done style={{ position: 'absolute', inset: 0, zIndex: 60, background: '#f4eefaee', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 18, color: INK, fontWeight: 900, fontSize: 24, textAlign: 'center', padding: 24 }}>
          <div>つきに ついたよ</div>
          <button type="button" data-start-again onClick={() => void again()} style={{ ...plate(true), minWidth: 160 }}>もういちど</button>
        </div>
      )}
      {loadErr > 0 && <div data-start-loaderr style={{ position: 'absolute', left: 12, right: 12, top: 'max(60px, env(safe-area-inset-top))', zIndex: 40, textAlign: 'center' }}><button type="button" onClick={() => { setLoadErr(0); setRetry((n) => n + 1); }} style={{ ...plate(true) }}>もういちど</button></div>}
      {/* the veil: the door, the curtain, the first load; a small moon, nothing to read */}
      <div data-start-fade aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 50, background: '#f4eefa', opacity: fade ? 1 : 0, transition: reduced ? 'none' : 'opacity .45s ease', pointerEvents: fade ? 'auto' : 'none', display: 'grid', placeItems: 'center' }}>
        {fade && !ready && <Moon />}
      </div>
    </div>
  );
}
const hintPill: React.CSSProperties = { padding: '6px 12px', borderRadius: 16, background: `${CREAM}d9`, border: `2px solid ${INK}44` };
function Moon() {
  return <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden><path d="M38 8a22 22 0 1 0 8 30 18 18 0 0 1-8-30z" fill="#e3c47c" stroke="#8a6f3a" strokeWidth="2.5" strokeLinejoin="round" /></svg>;
}
void PROFILE_ANIMAL_IDS;
