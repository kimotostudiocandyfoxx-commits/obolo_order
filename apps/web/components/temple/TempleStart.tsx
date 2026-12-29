'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { lightMode } from '@/lib/perf/lightMode';
import { bend } from '@/components/meadow/look';
import { areaFor } from '@/lib/temple/areas';
import { settle, type Area } from '@/lib/temple/hall';
import { walkVariantOf } from '@/lib/temple/walkRig';
import { floorFrom } from './templeArt';
import { lampFrom } from './hallBuild';
import { meadowFrom } from '@/lib/temple/gate';
import { createTempleWorld, type TempleWorld } from './templeWorld';
import { detour } from '@/lib/temple/fp/route';
import { boothLift, ROCKET_AT, ROCKET_COLLIDER, ROCKET_WALK, boothEnterGeo, boothHeroFx, rocketBoardCam, rocketEnterGeo, rocketHeroFx } from '@/lib/temple/boarding';
import { ROCKET_SPEED, atRocketPace } from '@/lib/moon3d/rocketSpeed';
import { newArrival, stepArrival, type ArrivalState } from '@/lib/temple/arrival';
import { arcCamera, arcPlan, routeAround } from '@/lib/moon3d/rocket';
import { createDoorPlay, type DoorPlay } from './hallDoor';
import { FP_CFG, NO_INPUT, groundPoint, newFp, pose, stepFp, wrapPi, type FpState, type Goal, type YawLimit } from '@/lib/temple/fp/rig';
import { DEFAULT_AVATAR, areaOfStep, canSkip, initialState, isStepId, reduce, viewOf, withDefaults, type Avatar, type Ev, type StartState, type StepId } from '@/lib/temple/fp/flow';
import { load as loadSaved, save as saveSaved, clear as clearSaved, mockApi, type StartApi } from '@/lib/temple/fp/persist';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { PROFILE_ANIMAL_IDS, isProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId } from '@/lib/planet/memberColor';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { isRobeId, type RobeId } from '@/lib/profile/robePattern';
import { CREAM, FONT, INK } from '@/components/moon/art';
import { FpControls, newInp } from './fp/FpControls';
import { FittingUi, type TabId } from './fp/FittingUi';
import { MonbanDialog } from './fp/MonbanDialog';
import { BOOTH_EXIT, BOOTH_SOLIDS, ROOM_AT, buildBooth, buildRoom, type Booth, type Room } from './fp/fittingRoom';
import { HOLE_SOLID_R, SWAP_AT, SWAP_STAND, DECK_R, clearOfPit, newSwap, startSwap, stepSwap, swapLevels, type SwapAt, type SwapSolid, type SwapState } from '@/lib/temple/swap';
import { Unsupported3d } from '@/components/common/Unsupported3d';
import { browserCanvas, checkGl } from '@/lib/gl/support';
import { reportGl, reportGlOk } from '@/lib/gl/report';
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
/** one tap never walks farther than this (units): the front part of the screen = a few steps forward, tap again to go on */
const WALK_MAX = 7;
const TOP = new THREE.Vector3();
/** the hero steps out of the booth (on its deck, curtain toward the doors) and faces it: north, -z */
const HERO_FACE_BOOTH = Math.PI;
/** the first-person walker stops here to swap (in front of the pit's rim) */
const SWAP_FRONT = SWAP_STAND;
/** the dais swap's solids for the walkers: the dais (as the hall had it), the booth's three round solids, or the whole pit while it moves */
const DAIS_SOLID = { x: SWAP_AT.x, z: SWAP_AT.z, r: 4.25 };
type SolidKind = SwapSolid | 'none';
const solidsOf = (k: SolidKind) => (k === 'none' ? [] : solidsOf0(k));
const solidsOf0 = (k: SwapSolid) => (k === 'dais' ? [DAIS_SOLID] : k === 'booth' ? BOOTH_SOLIDS : [{ x: SWAP_AT.x, z: SWAP_AT.z, r: HOLE_SOLID_R }]);
const ease3 = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
/** streamed while the member reads MONBAN and types (the gate is up): the hall's generated pieces, the rocket and the default animal, one after the other at low priority (the browser cache serves them to the hall's loaders) */
const HALL_PREFETCH = ['/temple/hall/column.webp', '/temple/hall/floor.webp', '/temple/hall/dais.glb', '/temple/hall/arch.glb', '/temple/hall/ped.glb', '/temple/hall/lamp.glb', '/temple/hall/banner.webp', '/temple/hall/medallion.webp', '/temple/hall/heart.glb', '/temple/hall/crystal.glb', '/temple/hall/book.webp', '/lab/moon/rocket_door.glb', '/animal3d/cat.glb', '/animal3d/cat.maskA.png', '/animal3d/cat.maskB.png', '/animal3d/cat.maskC.png', '/animal3d/cat.stats.json'];
type Mode = 'fp' | 'room' | 'blend' | 'overhead';
declare global { interface Window { __tstart?: { state: () => StartState; mode: () => Mode; rig: () => FpState; teleportRig: (x: number, z: number, yaw?: number) => void; world: () => TempleWorld | null; stats: () => Record<string, number | string | boolean>; room: () => Room | null; dispatch: (e: Ev) => void; swap: () => { at: SwapAt; to: SwapAt | null; t: number; solid: SwapSolid }; swapTo: (to: SwapAt, now?: boolean) => Promise<void>; /** QA: hold the swap at this state (a still) */ swapSet: (at: SwapAt, to: SwapAt | null, t: number) => void; plays: () => { rocket: string; booth: string; arrival: string; boarded: boolean; daisHold: boolean; door: number; flap: number }; board: () => Promise<void>; booth: () => Booth | null; surfaceAt: (x: number, z: number) => number } } }

export type TempleStartProps = { api?: StartApi; storage?: Storage | null; /** QA: start at this step */ initialStep?: StepId | null; reduced?: boolean; forceUnsupported?: boolean; onLaunched?: () => void; /** the member arrives from another planet: the rocket lands on the dais and lets the animal out (default off; `?arrive=1` previews it) */ fromPlanet?: boolean; /** the real entry (components/temple/StartEntry.tsx): show 「すすむ」 (jump to the next step without saving)? Default: only when no api is passed (the lab) */ skippable?: boolean; /** a member who already has an avatar comes back to the fitting room (「きがえる」): the story starts overhead at the rocket with this avatar; nothing of it is stored on this device */ startAvatar?: Avatar };

export function TempleStart({ api: apiProp, storage, initialStep, reduced: reducedProp, forceUnsupported, onLaunched, fromPlanet, skippable, startAvatar }: TempleStartProps) {
  const params = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const reduced = useMemo(() => reducedProp ?? (params.get('reduced') === '1' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), [reducedProp, params]);
  const light = useMemo(() => lightMode(), []);
  const api = useMemo(() => apiProp ?? mockApi({ fail: params.get('fail') === 'reception' ? 'reception' : params.get('fail') === 'avatar' ? 'avatar' : null, delayMs: Number(params.get('delay') ?? 350) }), [apiProp, params]);
  const store = storage === undefined ? (typeof window === 'undefined' ? null : window.localStorage) : storage;
  const [st, setSt] = useState<StartState>(() => {
    if (params.get('fresh') === '1') clearSaved(store);
    // QA / recordings: ?animal=dog&colour=sky&look=soft sets the avatar of a start at a later step (the walking comparison: lib/temple/walkRig.ts)
    const qa: Avatar = { animal: isProfileAnimalId(params.get('animal')) ? (params.get('animal') as Avatar['animal']) : DEFAULT_AVATAR.animal, colour: isMemberColorId(params.get('colour')) ? (params.get('colour') as Avatar['colour']) : DEFAULT_AVATAR.colour, look: (LOOK_IDS as readonly string[]).includes(params.get('look') ?? '') ? (params.get('look') as Avatar['look']) : DEFAULT_AVATAR.look, ...(isRobeId(params.get('robe')) ? { robe: params.get('robe') as RobeId } : {}) };
    // ?arrive=1 (QA / a traveller coming from another planet): the overhead rocket step with the saved (or default) avatar, the arrival plays when the hall is up
    if (!initialStep && startAvatar) return withDefaults({ ...initialState(), step: 'rocket', avatar: startAvatar, dressed: true });
    if (!initialStep && (params.get('arrive') === '1' || fromPlanet)) return withDefaults({ ...initialState(), step: 'rocket', avatar: loadSaved(store).avatar ?? qa });
    if (initialStep && isStepId(initialStep)) return withDefaults({ ...initialState(), step: initialStep, ...(initialStep === 'fitting' ? { draft: qa } : { avatar: qa }) });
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
  const trans = useRef<'door' | 'curtain' | 'swap' | 'exit' | 'room-in' | null>(null);
  const roomRef = useRef<Room | null>(null);
  /** the dais swap (lib/temple/swap.ts): the pure state, the solids kind last applied, the arrays to keep in step, the walk-out target, the waiting callers */
  const swapRef = useRef<SwapState>(newSwap(initialStep === 'fitting' ? 'booth' : 'rocket'));
  const swapSolid = useRef<SwapSolid | null>(null);
  const solidSets = useRef<{ base: { x: number; z: number; r: number }[]; arr: { x: number; z: number; r: number }[]; skip?: (x: { x: number; z: number; r: number }) => boolean }[]>([]);
  const autoWalk = useRef<{ x: number; z: number; r: number; done: () => void } | null>(null);
  const swapWaiters = useRef<(() => void)[]>([]);
  const swapDirty = useRef(true);
  const swapHold = useRef(false);
  const fxOn = useRef(false);
  const fpLift = useRef(0);
  /** the door plays (rocket back door / booth flap, components/temple/hallDoor.ts), the arrival, and what they ask of the world */
  const rocketPlay = useRef<DoorPlay | null>(null);
  const boothPlay = useRef<DoorPlay | null>(null);
  const arrival = useRef<ArrivalState | null>(null);
  const daisHold = useRef(false);   // the hero is on the dais (after a door play): ghost solids and the walking surface until it has walked off
  const boarded = useRef(false);    // the hero is inside the rocket (the launch does not draw it)
  const arcDir = useRef<1 | -1 | null>(null);
  const [lock, setLock] = useState(false);   // a play is running: taps do nothing
  const [boarding, setBoarding] = useState(false);
  /** 0..1: the overhead camera's wide stance on the dais while a swap runs (eased in and out) */
  const swapCamK = useRef(0);
  const swapLook = useRef(0);
  const [busy, setBusyS] = useState(false);
  const busyRef = useRef(false);
  const setBusy = (b: boolean) => { busyRef.current = b; setBusyS(b); };
  const [swapUi, setSwapUi] = useState<'rocket' | 'booth' | 'moving'>(swapRef.current.at);
  const labelRef = useRef<HTMLButtonElement>(null);
  const boothRef = useRef<Booth | null>(null);
  const animalRef = useRef<Animal3d | null>(null);
  const animalCache = useRef(new Map<string, Animal3d>());
  const tRoom = useRef(0), tBlend = useRef(0);
  const blendFrom = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null>(null);
  const roomFrom = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const dragYaw = useRef(0), dragging = useRef<number | null>(null);
  const objRef = useRef<HTMLDivElement>(null);
  /** the destination marker (a soft ring on the ground where a tap sends the walker; a DOM element moved by the frame loop, no extra draw) */
  const markRef = useRef<HTMLDivElement>(null);
  const hintOnce = useRef(false);
  const worldT = useRef(0);

  /** the device cannot run the 3D story (owner 2026-12-28: no 2D way out): the one kind notice with a retry, and the reason (coarse) that was counted */
  const [unsupported, setUnsupported] = useState<string | null>(null);
  const lostCount = useRef(0);
  const reported = useRef<string | null>(null);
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
  // a file the story needs does not load, three times: the same notice (counted)
  useEffect(() => { if (loadErr >= 3) { reportGl('gl_asset_fail', 'asset', 'templestart'); setUnsupported('asset'); } }, [loadErr]);
  const areaId = areaOfStep(st.step);
  const setModeBoth = (m: Mode) => { modeRef.current = m; setMode(m); };
  const dur = (s: number) => (reduced ? Math.min(s, 0.18) : s);
  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, reduced ? Math.min(ms, 120) : ms));

  // ---------------------------------------------------------------- the dais swap (lib/temple/swap.ts): ticked by the camera callback (every frame), read by the world and the walkers
  /** the walkers pass through the dais / booth while a door play runs or the hero is still on the dais */
  const ghostNow = () => !!(rocketPlay.current?.active() || boothPlay.current?.active() || daisHold.current);
  const applySwap = (dt: number) => {
    const w = worldRef.current, booth = boothRef.current; if (!w) return;
    if (swapRef.current.to && !swapHold.current) { swapRef.current = stepSwap(swapRef.current, dt * (reduced ? 40 : 1)); swapDirty.current = true; }
    if (swapSolid.current !== (ghostNow() ? 'none' : swapLevels(swapRef.current).solid)) swapDirty.current = true;
    if (!swapDirty.current) return;
    swapDirty.current = false;
    const lv = swapLevels(swapRef.current);
    w.setSwap(lv);
    booth?.setLift(lv.boothY); booth?.setVisible(lv.showBooth && modeRef.current !== 'room');
    const kind: SolidKind = ghostNow() ? 'none' : lv.solid;
    if (swapSolid.current !== kind) { swapSolid.current = kind as SwapSolid; for (const set of solidSets.current) { set.arr.length = 0; set.arr.push(...set.base, ...solidsOf(kind)); } }
    const ui = swapRef.current.to ? 'moving' : swapRef.current.at;
    setSwapUi((u) => (u === ui ? u : ui));
    if (!swapRef.current.to && swapWaiters.current.length) { const ws = swapWaiters.current.splice(0); for (const f of ws) f(); }
  };
  /** run one swap and wait for it (resolves at once when the target is already up) */
  const runSwap = useCallback((to: SwapAt) => new Promise<void>((res) => {
    swapHold.current = false;
    const s = swapRef.current;
    if (!s.to && s.at === to) { res(); return; }
    if (!s.to) { swapRef.current = startSwap(s, to); swapDirty.current = true; }
    swapWaiters.current.push(res);
  }), []);
  /** put the swap at `at` without the motion (QA starts, a skip) */
  const forceSwap = useCallback((at: SwapAt) => { swapHold.current = false; swapRef.current = newSwap(at); swapDirty.current = true; applySwap(0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** the hero walks (the world's scripted input) to a point; resolves on arrival or after `maxMs` */
  const walkTo = useCallback((x: number, z: number, r = 0.45, maxMs = 9000) => new Promise<void>((res) => {
    const t = window.setTimeout(() => { if (autoWalk.current && autoWalk.current.x === x && autoWalk.current.z === z) { autoWalk.current = null; worldRef.current?.driveInput(null); } res(); }, maxMs);
    autoWalk.current = { x, z, r, done: () => { window.clearTimeout(t); res(); } };
  }), []);
  /** swap to `to`: first the hero leaves the pit's edge (a walker is never in the hole), then the swap runs */
  const swapTo = useCallback(async (to: SwapAt) => {
    const w = worldRef.current; if (!w) return;
    if (modeRef.current === 'overhead' || modeRef.current === 'blend') {
      for (let i = 0; i < 3; i++) { const h = w.hero(); if (clearOfPit(h.x, h.z, 0.1)) break; await walkTo(SWAP_FRONT.x, SWAP_FRONT.z, 0.5); }
      const h = w.hero(); if (!clearOfPit(h.x, h.z, 0.1)) w.teleport(SWAP_FRONT.x, SWAP_FRONT.z, HERO_FACE_BOOTH);
    }
    for (let i = 0; i < 3 && swapRef.current.at !== to; i++) await runSwap(to);
  }, [runSwap, walkTo]);

  /** the hero walks off the dais after a door play (the walking surface and the ghost solids stay until it is clear of it) */
  const leaveDais = useCallback(async () => {
    daisHold.current = true; swapDirty.current = true;
    await walkTo(SWAP_FRONT.x, SWAP_FRONT.z, 0.5, 12000);
    const w = worldRef.current; if (w) { const h = w.hero(); if (!clearOfPit(h.x, h.z, 0.1)) w.teleport(SWAP_FRONT.x, SWAP_FRONT.z, HERO_FACE_BOOTH); }
    daisHold.current = false; swapDirty.current = true;
  }, [walkTo]);
  /** the arrival (?arrive=1, lib/temple/arrival.ts): the rocket lands, the hero (hidden inside) is let out by the back door and walks off the dais; input is locked meanwhile */
  const stepArrival_ = (dt: number) => {
    const ar = arrival.current, w = worldRef.current; if (!ar || !w || ar.stage === 'out' || ar.stage === 'done') return;
    const g = rocketEnterGeo(0.32), o = stepArrival(ar, dt * (reduced ? 6 : 1) * ROCKET_SPEED, w.hero(), g, 0);
    arrival.current = o.s;
    w.teleport(g.inside.x, g.inside.z);
    const rb = w.hallBuild?.rocketBuild();
    if (rb) { if (o.rise > 0 || o.flame > 0) rb.flight.set({ offset: { x: 0, y: o.rise, z: 0 }, dir: null, squash: 0, wobble: 0, flame: o.flame, t: worldT.current, size: 1 }); else rb.flight.reset(); }
    if (o.s.stage === 'out') {
      const rp = rocketPlay.current; if (!rp) { arrival.current = null; setLock(false); return; }
      rp.startInside();
      void rp.leave().then(async () => { arrival.current = null; await leaveDais(); setLock(false); });
    }
  };
  const startArrival = useCallback(() => {
    const w = worldRef.current; if (!w || arrival.current) return;
    const g = rocketEnterGeo(0.32);
    daisHold.current = true; swapDirty.current = true; setLock(true);
    w.teleport(g.inside.x, g.inside.z); w.setHeroFx({ on: true, hide: true }); fxOn.current = true;
    arrival.current = newArrival(params.get('land') !== '0');
  }, [params]);

  // ---------------------------------------------------------------- the world of the current area
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const sup = forceUnsupported || params.get('nowebgl') === '1' ? ({ ok: false, reason: 'no_webgl' } as const) : checkGl(browserCanvas);
    if (!sup.ok) { if (reported.current !== sup.reason) { reported.current = sup.reason; reportGl('gl_unsupported', sup.reason, 'templestart'); } setUnsupported(sup.reason); return; } // counted once per notice (a dev double-run must not count twice)
    const onLost = (e: Event) => { e.preventDefault(); lostCount.current += 1; reportGl('gl_context_lost', `n${lostCount.current}`, 'templestart'); if (lostCount.current >= 2) setUnsupported('context_lost'); else setRetry((n) => n + 1); };
    canvas.addEventListener('webglcontextlost', onLost);
    let gone = false, w: TempleWorld | null = null, iv = 0;
    setReady(false); setRoomReady(false);
    const s0 = stRef.current;
    const isGate = areaId === 'gate';
    // the booth stands on the hall's axis (owner 2026-12-28): its body is a solid for the walkers, in the first-person and the overhead view
    const area0 = areaFor(areaId, true);
    const baseSolids = isGate ? area0.solids : area0.solids.filter((x) => !(Math.abs(x.x - DAIS_SOLID.x) < 0.01 && Math.abs(x.z - DAIS_SOLID.z) < 0.01));
    const area: Area = isGate ? area0 : { ...area0, solids: [...baseSolids, ...solidsOf(swapLevels(swapRef.current).solid)] };
    // the first-person walking area: wider than the overhead one (the walker may go between the columns, up to the booth), MONBAN is a solid at the gate
    const monS = { ...MONBAN_SPOT, r: 0.6 };
    monSolid.current = isGate ? monS : null;
    const fpa: Area = isGate
      ? { ...area, bounds: { ...area.bounds, z0: -27.2 }, solids: [...area.solids, monS] }
      : { ...area, bounds: { x0: -3.95, x1: 5.0, z0: -12.5, z1: 13.4 }, solids: area.solids.filter((x) => !(Math.abs(x.x - 1.55) < 0.01 && Math.abs(x.z - 4.9) < 0.01)) };
    fpArea.current = fpa;
    // the swap changes the dais' solid (dais / booth / pit): both walking areas keep the same base and swap that part in place (the world and the rig read the arrays by reference)
    const fpBase = fpa.solids.filter((x) => !solidsOf(swapLevels(swapRef.current).solid).includes(x));
    solidSets.current = isGate ? [] : [{ base: baseSolids, arr: area.solids }, { base: fpBase.filter((x) => baseSolids.includes(x)), arr: fpa.solids }];
    swapSolid.current = isGate ? null : swapLevels(swapRef.current).solid; swapDirty.current = true;
    const overhead0 = viewOf(s0.step) === 'overhead' || params.get('view') === 'overhead'; // ?view=overhead (QA): the overhead camera in the gate too (the walking comparison)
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
        monbanModel: params.get('monban') !== 'prim', reduced, intro: false, walk: walkVariantOf(window.location.search),
        ...(isGate ? { monbanAt: MONBAN_SPOT } : {}),
        ...(overhead0 && !isGate ? { start: swapRef.current.at === 'booth' ? { x: BOOTH_EXIT.x, z: BOOTH_EXIT.z, face: HERO_FACE_BOOTH } : { x: SWAP_FRONT.x, z: SWAP_FRONT.z, face: HERO_FACE_BOOTH } } : {}),
        onExit: () => undefined, onArrive: () => undefined, onProject: () => undefined,
        // the overhead view: a tap on the dais (the rocket, or the booth once it is up) swaps them (the label beside it does the same)
        onTap: (t) => { if (t.kind === 'rocket' && modeRef.current === 'overhead' && stRef.current.step === 'rocket') onDais(); },
        blocked: () => false,
        freeze: () => modeRef.current !== 'overhead' && !(rocketPlay.current?.active() || boothPlay.current?.active()),
        heroInside: () => boarded.current,
        viewerAt: () => (modeRef.current === 'fp' ? { x: rig.current.x, z: rig.current.z } : null),
        onNear: (n) => setNear(n),
        onLaunchState: (a) => setLaunching(a),
        // the seam: the host takes over (the Moon would open the planet chooser here); the prototype shows its closing card under the brush cover and lifts the cover onto it
        onLaunchComplete: () => { setDone(true); onLaunched?.(); void getBrushCover()?.animate(1, 0, atRocketPace(1500)); return true; },
        camBlend: (dt, follow) => frameCam(dt, follow, fpa, lim),
      });
    } catch (e) { console.warn('templestart: the 3D scene could not start', e); reportGl('gl_init_fail', 'world_throw', 'templestart'); setUnsupported('init_fail'); return; }
    worldRef.current = w;
    reportGlOk('templestart'); // the denominator of the GL failure share (GL-TELEMETRY.md): the 3D scene started without error (once per tab session)
    // the booth (outside) goes into the hall scene on its deck, below the floor until the swap raises it; the room (inside) is built once, hidden, far from the hall
    if (!isGate) {
      const booth = buildBooth({ decorate: (m, k) => bend(m, k), outline: params.get('outline') !== '0' });
      w.scene.add(booth.group); boothRef.current = booth; void booth.loadGen();
      swapDirty.current = true; applySwap(0);
      if (!overhead0 && w.monban) w.monban.group.visible = false; // MONBAN stays at the gate while the story is first person
      const room = buildRoom({ reduced }); room.setVisible(false); w.scene.add(room.group); roomRef.current = room; void room.loadGen();
      // the door plays: the rocket's back door and the booth's cloth flap (the Moon's enter machine, components/temple/hallDoor.ts), and the arrival (?arrive=1)
      { const hb = w.hallBuild!, W = w;
        const common = { hero: () => W.hero(), setHero: (x: number, z: number) => W.teleport(x, z), steer: (dx: number, dz: number) => W.driveInput({ dx, dz }), stop: () => W.driveInput(null), face: (x: number, z: number) => W.faceToward({ x, z }) };
        rocketPlay.current = createDoorPlay({ ...common, geo: () => rocketEnterGeo(0.32), door: { open: () => hb.rocketBuild()?.door.open(), close: () => hb.rocketBuild()?.door.close(), openness: () => hb.rocketBuild()?.door.openness() ?? 0 }, fx: (h) => rocketHeroFx(h, hb.rocketBaseY()) });
        boothPlay.current = createDoorPlay({ ...common, geo: () => boothEnterGeo(), door: { open: () => booth.door.open(), close: () => booth.door.close(), openness: () => booth.door.openness() }, fx: (h) => boothHeroFx(h) });
      }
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
    window.__tstart = { state: () => stRef.current, mode: () => modeRef.current, rig: () => rig.current, teleportRig: (x, z, yaw = rig.current.yaw) => { rig.current.x = x; rig.current.z = z; rig.current.yaw = rig.current.yawT = yaw; }, world: () => worldRef.current, stats: () => ({ ...(w?.stats() ?? {}), mode: modeRef.current, step: stRef.current.step } as Record<string, number | string | boolean>), room: () => roomRef.current, dispatch, swap: () => ({ ...swapRef.current, solid: swapLevels(swapRef.current).solid }), swapTo: async (to, now) => { if (now) forceSwap(to); else await swapTo(to); }, booth: () => boothRef.current, surfaceAt: (x, z) => (boothPlay.current?.active() ? boothHeroFx({ x, z }).lift : rocketHeroFx({ x, z }, worldRef.current?.hallBuild?.rocketBaseY() ?? 0.72).lift), plays: () => ({ rocket: rocketPlay.current?.stage() ?? 'none', booth: boothPlay.current?.stage() ?? 'none', arrival: arrival.current?.stage ?? 'none', boarded: boarded.current, daisHold: daisHold.current, door: w?.hallBuild?.rocketBuild()?.door.openness() ?? -1, flap: boothRef.current?.door.openness() ?? -1 }), board: () => startLaunch(), swapSet: (at, to, t) => { swapHold.current = true; swapRef.current = { at, to, t }; swapDirty.current = true; applySwap(0); } };
    };
    const bootT = window.setTimeout(boot, 0);
    return () => {
      gone = true; canvas.removeEventListener('webglcontextlost', onLost); window.clearTimeout(bootT); window.clearInterval(iv);
      for (const a of animalCache.current.values()) a.dispose();
      animalCache.current.clear(); animalRef.current = null;
      boothRef.current?.dispose(); boothRef.current = null; rocketPlay.current = null; boothPlay.current = null; arrival.current = null; roomRef.current?.dispose(); roomRef.current = null;
      releaseBrushCover(); w?.dispose(); worldRef.current = null; delete window.__tstart;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaId, retry, forceUnsupported, unsupported]);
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
    await an.setStyle(a.colour, a.look, a.robe);
    return an;
  }, []);
  const putHero = useCallback(async (w: TempleWorld, a: Avatar) => {
    try {
      const an = await getAnimal(a);
      if (worldRef.current !== w) return;
      animalRef.current = an;
      roomRef.current?.setAvatar(null, 1);
      w.setAnimal(an);
    } catch (e) { console.warn('templestart: the avatar could not be loaded', e); setLoadErr((n) => n + 1); }
  }, [getAnimal]);

  // ---------------------------------------------------------------- the camera (called by the world every frame; null = the world's own follow camera)
  const aspectOf = () => { const c = canvasRef.current; return c && c.clientHeight ? c.clientWidth / c.clientHeight : 0.46; };
  const frameCam = (dt: number, follow: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }, area: Area, lim: YawLimit) => {
    const w = worldRef.current; if (!w) return null;
    worldT.current += dt;
    const m = modeRef.current, s = stRef.current;
    applySwap(dt);
    // the door plays and what they ask of the hero (lift, scale, hidden, the doorway plane) and of the walkers (ghost solids, handled in applySwap)
    { const rp = rocketPlay.current, bp = boothPlay.current;
      rp?.frame(dt, { keepLift: daisHold.current }); bp?.frame(dt); boothRef.current?.door.update(dt);
      const p = rp?.active() || daisHold.current ? rp : bp?.active() ? bp : null;
      if (p) { w.setHeroFx({ on: true, lift: p.lift(), scale: p.scale(), at: p === bp ? (x, z) => boothHeroFx({ x, z }) : (x, z) => rocketHeroFx({ x, z }, w.hallBuild?.rocketBaseY() ?? 0.72), hide: p.hide() > 0.5 || (!!arrival.current && arrival.current.stage !== 'out'), clip: p.clip() }); fxOn.current = true; }
      else if (fxOn.current) { w.setHeroFx({ on: false }); w.faceToward(null); fxOn.current = false; }
      if (!(rp?.active() || bp?.active() || daisHold.current)) arcDir.current = null;
      stepArrival_(dt);
    }
    // the label on the dais' rim follows it on the screen (its text and visibility are React's)
    if (labelRef.current) { const sp = w.screenOf(SWAP_AT.x, 1.5, SWAP_AT.z); labelRef.current.style.transform = `translate(${Math.round(sp.x)}px, ${Math.round(sp.y)}px) translate(-50%, -50%)`; }
    // the scripted walk (the hero leaves the pit's edge, walks out of the booth's deck): the world's own scripted input, only in the overhead view (the world freezes the hero otherwise)
    const aw = autoWalk.current;
    if (aw && m === 'overhead') {
      const h = w.hero(), fd = Math.hypot(aw.x - h.x, aw.z - h.z);
      if (fd < aw.r) { autoWalk.current = null; w.driveInput(null); aw.done(); } else { const t = daisHold.current ? routeAround(h, aw, [ROCKET_WALK])[0] : detour(area.solids, h, aw, 0.32), ax = t.x - h.x, az = t.z - h.z, ad = Math.hypot(ax, az) || 1; w.driveInput({ dx: ax / ad, dz: az / ad }); }
    }
    // (the avatar's walking is the skeleton's: the world drives it by the walking speed, templeWorld.setAnimal / lib/temple/walkRig.ts)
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
        const targ = s.step === 'gate' ? { x: MONBAN_SPOT.x, y: 0.8, z: MONBAN_SPOT.z } : s.step === 'hall' ? { x: SWAP_AT.x, y: 2.3, z: SWAP_AT.z } : null;
        const aspect = aspectOf();
        let hit = false;
        if (targ) { const sp = w.screenOf(targ.x, targ.y, targ.z); const px = (sp.x - rect.width / 2) / (rect.width / 2), py = -(sp.y - rect.height / 2) / (rect.height / 2); if (sp.z < 1 && Math.hypot((px - nx) * rect.width, (py - ny) * rect.height) < 150) { goal.current = s.step === 'gate' ? { x: targ.x, z: targ.z, r: 2.3 } : { x: SWAP_FRONT.x, z: SWAP_FRONT.z, r: 0.5 }; hit = true; } }
        if (!hit) {
          // tap to walk like the overhead view: the ground point under the finger; the far part of the screen / the sky walks FORWARD (a few steps along the view); never farther than WALK_MAX at once
          let g = groundPoint(r, nx, ny, pose(r, aspect).fov, aspect);
          if (!g) g = { x: r.x + Math.sin(r.yaw) * WALK_MAX, z: r.z - Math.cos(r.yaw) * WALK_MAX };
          const dd = Math.hypot(g.x - r.x, g.z - r.z); if (dd > WALK_MAX) g = { x: r.x + ((g.x - r.x) / dd) * WALK_MAX, z: r.z + ((g.z - r.z) / dd) * WALK_MAX };
          const p = settle(area, g.x, g.z, FP_CFG.radius); goal.current = { x: p.x, z: p.z, r: 0.35 };
        }
        setHint(false);
      }
      const stick = Math.hypot(inp.moveX, inp.moveY) > 0.05;
      if (stick || Math.abs(inp.lookYaw) > 0.002) goal.current = null; // the member steers (keys / a drag): the tap's walk stops
      const ly = inp.lookYaw, lp = inp.lookPitch; inp.lookYaw = 0; inp.lookPitch = 0;
      if (ly || lp || stick) setHint((h) => (h ? false : h));
      // (a goal behind the hall's desks is reached by passing beside them: lib/temple/fp/route.ts)
      const gl0 = goal.current, steerGoal = gl0 && s.step === 'hall' ? { ...detour(area.solids, r, gl0, FP_CFG.radius), r: gl0.r } : gl0;
      stepFp(area, r, { moveX: inp.moveX, moveY: inp.moveY, lookYaw: ly, lookPitch: lp }, dt, { lim, goal: steerGoal, frozen: dialogOpen && trans.current === null });
      if (goal.current && Math.hypot(goal.current.x - r.x, goal.current.z - r.z) <= goal.current.r) goal.current = null;
      // the destination marker
      if (markRef.current) {
        const gl = goal.current; let on = false;
        if (gl && !trans.current) { const sp = w.screenOf(gl.x, 0.03, gl.z); if (sp.z < 1) { on = true; markRef.current.style.transform = `translate(${sp.x - 22}px, ${sp.y - 11}px)`; } }
        markRef.current.style.opacity = on ? '1' : '0';
      }
      // the objective: MONBAN (gate), the door (path), the curtain (hall); the arrow shows when it is not in front
      const obj = s.step === 'gate' ? MONBAN_SPOT : s.step === 'path' ? DOOR : s.step === 'hall' ? SWAP_FRONT : null;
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
          const d = Math.hypot(SWAP_FRONT.x - r.x, SWAP_FRONT.z - r.z);
          setPrompt((p) => (d < 3 ? (p === 'enter' ? p : 'enter') : p === 'enter' ? null : p));
          if (d < 0.8) void goCurtain();
        }
      }
      const pz = pose(r, aspectOf(), { reduced });
      // walking into the booth: the eye rides the same height field as the hero does (plinth step, the dome's inner step), so the floor never comes up through the view
      { const target = swapRef.current.at === 'booth' ? boothLift(Math.hypot(r.x - SWAP_AT.x, r.z - SWAP_AT.z)) : 0; fpLift.current += (target - fpLift.current) * Math.min(1, dt * 14); pz.pos[1] += fpLift.current; pz.look[1] += fpLift.current; }
      return { pos: TOP.set(...pz.pos).clone(), look: new THREE.Vector3(...pz.look), fov: pz.fov, bend: 0 };
    }
    if (m === 'room') {
      tRoom.current += dt;
      const k = ease3(tRoom.current / dur(1.5));
      // owner 2026-12-28: the avatar is BIG and CENTRED in the free area above the bottom panel (tabs + row + buttons): its head ~60 px under the top, its feet ~30 px over the panel (the pedestal's rim just shows),
      // whatever the screen. The camera distance follows from that height; the picture is shifted up (setViewOffset) so the avatar's centre sits in the middle of the free area.
      const cv = canvasRef.current, H = cv?.clientHeight ?? 844, W = cv?.clientWidth ?? 390;
      const panelEl = cv?.parentElement?.querySelector('[data-fitting-ui]') as HTMLElement | null, panelH = panelEl ? panelEl.getBoundingClientRect().height : 300;
      const free = Math.max(220, H - panelH), topM = Math.min(64, free * 0.12), botM = Math.min(30, free * 0.06);
      const figPx = Math.min(0.64 * H, free - topM - botM), yc = topM + figPx / 2;
      const FOV = 32, hh = w.heroH, sy = roomRef.current?.stand.y ?? 0.3;
      const D = (hh * H) / (2 * figPx * Math.tan((FOV * Math.PI) / 360));
      const cen = new THREE.Vector3(ROOM_AT.x, sy + hh * 0.5, ROOM_AT.z);
      const rest = new THREE.Vector3(ROOM_AT.x, cen.y + 0.14, ROOM_AT.z + D), restLook = cen;
      const from = roomFrom.current ?? { pos: new THREE.Vector3(ROOM_AT.x, rest.y + 0.25, ROOM_AT.z + D + 2.2), look: restLook };
      const fov = FOV;
      const cam = w.cam; const vo = Math.round(H / 2 - yc);
      if (!cam.view || cam.view.offsetY !== vo) cam.setViewOffset(W, H, 0, vo, W, H);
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
    // overhead: the boarding / arrival door at the rocket's back: the camera swings round on an arc to the north-east corner and looks at the door (the Moon's entrance camera, lib/moon3d/rocket.ts arcCamera)
    { const rp = rocketPlay.current;
      if (m === 'overhead' && rp && rp.entK() > 0.001 && !w.launch.active()) {
        const ec = rocketBoardCam(rocketEnterGeo(0.32)), e = ease3(Math.min(1, rp.entK())), st0 = { x: follow.pos.x, y: follow.pos.y, z: follow.pos.z };
        arcDir.current ??= arcPlan(st0, ec.pos, ROCKET_AT, [ROCKET_COLLIDER], 0.9);
        const pp = arcCamera(st0, ec.pos, ROCKET_AT, [ROCKET_COLLIDER], e, arcDir.current, 0.9);
        return { pos: new THREE.Vector3(pp.x, pp.y, pp.z), look: follow.look.clone().lerp(new THREE.Vector3(ec.look.x, ec.look.y, ec.look.z), e), fov: follow.fov + (ec.fov - follow.fov) * e, bend: 1 };
      }
    }
    // overhead: while a swap runs (and a moment after) the camera stands back and a little higher so the dais, the rocket and the booth are all in view; eased in and out, then the world's own follow camera again
    const want = swapRef.current.to || swapHold.current || (arrival.current && arrival.current.stage !== 'out') ? 1 : 0;
    swapCamK.current += (want - swapCamK.current) * (1 - Math.exp(-dt * (reduced ? 30 : want ? 3.2 : 2.2)));
    if (swapCamK.current < 0.002) swapCamK.current = 0;
    if (m === 'overhead' && swapCamK.current > 0) {
      const k = ease3(swapCamK.current);
      const pos = follow.pos.clone().lerp(new THREE.Vector3(SWAP_AT.x, 6.2, SWAP_AT.z + 13.8), k), look = follow.look.clone().lerp(new THREE.Vector3(SWAP_AT.x, 1.9, SWAP_AT.z), k);
      return { pos, look, fov: follow.fov, bend: 1 };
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
  /** a later visit (overhead): the hero steps back from the pit's rim, the dais sinks and the booth rises, then the veil and the room */
  const goRevisit = useCallback(async () => {
    if (trans.current || swapRef.current.to) return; trans.current = 'room-in';
    await swapTo('booth'); await wait(reduced ? 60 : 300);
    // the hero walks up onto the deck, the flap parts, it steps in and is gone behind the doorway (clipped, no pop); then the veil and the room
    setLock(true); await boothPlay.current?.enterIn(); setLock(false); await wait(reduced ? 60 : 250);
    setFade(true); await wait(450);
    dispatch({ t: 'enter-room' });
  }, [dispatch, swapTo]); // eslint-disable-line react-hooks/exhaustive-deps
  /** the first time (first person): walk up to the pit's rim, the view tilts up a little, the dais with the rocket sinks and the booth rises, a beat, then the veil and the room */
  const goCurtain = useCallback(async () => {
    if (trans.current) return; trans.current = 'swap'; setPrompt(null);
    goal.current = { x: SWAP_FRONT.x, z: SWAP_FRONT.z, r: 0.1 };
    await wait(450); rig.current.yawT = Math.atan2(SWAP_AT.x - SWAP_FRONT.x, -(SWAP_AT.z - SWAP_FRONT.z)); rig.current.pitchT = -0.3;
    await swapTo('booth'); await wait(reduced ? 60 : 350);
    // first person: the flap parts and the view walks in through it (the walkers pass through the booth meanwhile)
    daisHold.current = true; swapDirty.current = true; boothRef.current?.door.open();
    goal.current = { x: SWAP_AT.x, z: SWAP_AT.z + 0.15, r: 0.3 }; rig.current.pitchT = -0.05; rig.current.yawT = 0;
    for (let i = 0; i < 100 && goal.current; i++) await wait(100);
    goal.current = null; await wait(reduced ? 30 : 250);
    daisHold.current = false; swapDirty.current = true;
    setFade(true); await wait(550);
    rig.current.pitchT = 0;
    dispatch({ t: 'at-curtain' });
  }, [dispatch, swapTo]); // eslint-disable-line react-hooks/exhaustive-deps
  /** a tap on the dais or its label (overhead): the other one comes up (the booth -> the room, the booth up -> the rocket back) */
  const onDais = useCallback(() => {
    if (trans.current || swapRef.current.to || busyRef.current) return;
    if (swapRef.current.at === 'rocket') void goRevisit(); else void swapTo('rocket');
  }, [goRevisit, swapTo]);
  const enterRoomView = useCallback(async (fromOverhead: boolean) => {
    const w = worldRef.current, room = roomRef.current, booth = boothRef.current; if (!w || !room) return;
    // the avatar on the pedestal (the saved one, or the draft); a first visit starts from the default
    const a = stRef.current.draft ?? stRef.current.avatar ?? DEFAULT_AVATAR;
    try { const an = await getAnimal(a); w.setAnimal(null); animalRef.current = an; room.setAvatar(an.root, w.heroH); } catch (e) { console.warn('templestart: the avatar could not be loaded', e); setLoadErr((n) => n + 1); }
    // (a start in the room / a skip: the booth is up in the hall behind it, whatever was before)
    if (swapRef.current.at !== 'booth' || swapRef.current.to) forceSwap('booth');
    boothPlay.current?.cancel(); booth?.door.setOpen(0); w.setHeroFx({ on: false }); fxOn.current = false;
    w.setEnvVisible(false); booth?.setVisible(false); w.player.visible = false; room.setVisible(true);
    w.scene.background = new THREE.Color('#e9e1f3');
    tRoom.current = 0; roomFrom.current = null; dragYaw.current = 0;
    setModeBoth('room'); setRoomReady(true); setTab('animal'); swapDirty.current = true; applySwap(0);
    void fromOverhead;
    trans.current = null; setFade(false);
  }, [getAnimal]); // eslint-disable-line react-hooks/exhaustive-deps
  const leaveRoomView = useCallback(async () => {
    const w = worldRef.current, room = roomRef.current, booth = boothRef.current; if (!w || !room) return;
    trans.current = 'exit'; setBusy(true); setFade(true); await wait(420);
    const an = animalRef.current;
    room.setAvatar(null, 1); room.setVisible(false); w.cam.clearViewOffset(); w.scene.background = null;
    w.setEnvVisible(true);
    if (an) w.setAnimal(an);
    // the way out of the booth (TEMPLE-START.md section 19): the hero is inside (hidden behind the doorway), the camera starts in the doorway looking out; the flap parts, the hero steps out onto the deck, the flap closes
    booth?.door.setOpen(0); boothPlay.current?.startInside(); w.setHeroFx({ on: true, hide: true, clip: boothEnterGeo().plane, at: (x, z) => boothHeroFx({ x, z }) }); fxOn.current = true; w.skipIntro();
    blendFrom.current = { pos: new THREE.Vector3(SWAP_AT.x, FP_CFG.eye, SWAP_AT.z + 0.25), look: new THREE.Vector3(SWAP_AT.x, 1.0, SWAP_AT.z + 3), fov: aspectOf() < 0.9 ? FP_CFG.fovPortrait : FP_CFG.fovLandscape };
    tBlend.current = 0; setRoomReady(false);
    setModeBoth('blend'); swapDirty.current = true; applySwap(0); setFade(false);
    // then the hero steps back from the deck, the booth sinks and the rocket comes up again (revisits and the first time alike)
    const back = (async () => {
      await wait(reduced ? 30 : 450); await boothPlay.current?.leave();
      for (let i = 0; i < 80 && modeRef.current !== 'overhead'; i++) await wait(100);
      await wait(reduced ? 30 : 200); await swapTo('rocket'); setBusy(false);
    })();
    if (stRef.current.step === 'exit') { await wait(2900); dispatch({ t: 'exited' }); }
    await back;
    trans.current = null;
  }, [dispatch, swapTo]); // eslint-disable-line react-hooks/exhaustive-deps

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
  useEffect(() => { if (ready && (st.step === 'rocket' || params.get('view') === 'overhead') && modeRef.current === 'overhead' && (areaId === 'hall' || params.get('view') === 'overhead') && st.avatar && worldRef.current && !animalRef.current) void putHero(worldRef.current, st.avatar).then(() => undefined); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.step === 'reception' && !dialog) setDialog(true); }, [st.step, dialog]);
  // the arrival (?arrive=1 / fromPlanet): once the hall is up and the avatar stands in the world, the rocket lands and lets it out (once per mount)
  const arrivedOnce = useRef(false);
  useEffect(() => {
    if (!ready || arrivedOnce.current || areaId !== 'hall' || !(params.get('arrive') === '1' || fromPlanet) || stRef.current.step !== 'rocket') return;
    const iv = window.setInterval(() => { if (animalRef.current && worldRef.current && modeRef.current === 'overhead') { window.clearInterval(iv); arrivedOnce.current = true; startArrival(); } }, 150);
    return () => window.clearInterval(iv);
  }, [ready, areaId]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const b = getBrushCover(), w = worldRef.current;
    await b?.animate(0, 1, atRocketPace(1000));
    setDone(false); dispatch({ t: 'launched' }); dispatch({ t: 'again' }); w?.launch.restore();
    // the hero is back at the rocket's back door (outside), then walks off the dais
    boarded.current = false; setBoarding(false); rocketPlay.current?.cancel();
    if (w) { const g = rocketEnterGeo(0.32); daisHold.current = true; swapDirty.current = true; w.teleport(g.stand.x, g.stand.z); }
    await b?.animate(1, 0, atRocketPace(1500));
    void leaveDais();
  }, [dispatch, leaveDais]);
  /** 「のる」: the hero walks up the dais and round to the rocket's back door, it opens, the hero walks in, the door shuts; then the launch (lift, glass break, cover, planet picker) as before */
  const startLaunch = useCallback(async () => {
    const w = worldRef.current, rp = rocketPlay.current;
    if (!w || swapRef.current.to || swapRef.current.at !== 'rocket' || rp?.active() || boarding) return;
    setBoarding(true);
    if (rp && w.hallBuild?.rocketBuild()) { setLock(true); await rp.enterIn(); setLock(false); boarded.current = true; await wait(reduced ? 30 : 250); }
    dispatch({ t: 'launch' }); w.launch.start();
  }, [dispatch, boarding]); // eslint-disable-line react-hooks/exhaustive-deps

  // dragging the avatar in the room turns it
  const onRoomDown = (e: React.PointerEvent) => { dragging.current = e.pointerId; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const onRoomMove = (e: React.PointerEvent) => { if (dragging.current === e.pointerId) dragYaw.current += e.movementX * 0.012; };
  const onRoomUp = () => { dragging.current = null; };

  if (unsupported) return <Unsupported3d reason={unsupported} onRetry={() => { lostCount.current = 0; reported.current = null; setLoadErr(0); setUnsupported(null); setRetry((n) => n + 1); }} />;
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
          <div ref={markRef} aria-hidden data-fp-marker style={{ position: 'absolute', left: 0, top: 0, width: 44, height: 22, zIndex: 11, opacity: 0, pointerEvents: 'none', transition: 'opacity .15s' }}><svg width="44" height="22" viewBox="0 0 44 22"><ellipse cx="22" cy="11" rx="18" ry="8" fill="#ffffff55" stroke="#e0798f" strokeWidth="3" /><ellipse cx="22" cy="11" rx="5" ry="2.5" fill="#e0798f" /></svg></div>
          <div ref={objRef} aria-hidden data-fp-arrow style={{ position: 'absolute', left: '50%', top: 'max(64px, calc(env(safe-area-inset-top) + 52px))', transform: 'translateX(-50%)', zIndex: 12, opacity: 0, transition: 'opacity .25s', pointerEvents: 'none' }}>
            <svg width="44" height="44" viewBox="0 0 44 44" style={{ transition: 'transform .1s' }}><circle cx="22" cy="22" r="20" fill={`${CREAM}ee`} stroke={`${INK}77`} strokeWidth="3" /><path d="M22 9l9 18-9-4-9 4z" fill="#e0798f" stroke={INK} strokeWidth="2" strokeLinejoin="round" /></svg>
          </div>
          {prompt && !dialog && !fade && <button type="button" data-fp-prompt={prompt} onClick={() => { goal.current = prompt === 'talk' ? { x: MONBAN_SPOT.x, z: MONBAN_SPOT.z, r: 2.4 } : { x: SWAP_FRONT.x, z: SWAP_FRONT.z, r: 0.6 }; }} style={{ ...plate(true), position: 'absolute', left: '50%', bottom: 'max(150px, calc(env(safe-area-inset-bottom) + 130px))', transform: 'translateX(-50%)', zIndex: 15, minWidth: 110 }}>{prompt === 'talk' ? 'はなす' : 'きがえる'}</button>}
          {hint && showFp && !hintOnce.current && (
            <div aria-hidden data-fp-hint style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(26px, env(safe-area-inset-bottom))', zIndex: 11, display: 'flex', justifyContent: 'center', padding: '0 18px', pointerEvents: 'none', fontWeight: 900, fontSize: 15, color: INK }}>
              <span style={{ ...hintPill, margin: '0 auto' }}>タップで あるく</span>
            </div>
          )}
        </>
      )}
      {/* the skip: jumps to the next step (QA, and members in a hurry) */}
      {(skippable ?? apiProp === undefined) && canSkip(st) && !dialog && !fade && mode !== 'room' && !launching && <button type="button" data-start-skip onClick={skip} style={{ ...plate(), position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 25, minWidth: 76 }}>すすむ</button>}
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
      {mode === 'overhead' && st.step === 'rocket' && !launching && !busy && !lock && !boarding && swapUi !== 'moving' && (
        <button ref={labelRef} type="button" data-revisit={swapUi === 'rocket' ? '' : undefined} data-swap-back={swapUi === 'booth' ? '' : undefined} data-swap-label={swapUi} onClick={onDais} style={{ ...plate(), position: 'absolute', left: 0, top: 0, zIndex: 25, minWidth: 96, willChange: 'transform' }}>{swapUi === 'rocket' ? 'きがえる' : 'ロケットを だす'}</button>
      )}
      {mode === 'overhead' && near && !launching && !boarding && !lock && st.step === 'rocket' && <button type="button" data-temple-launch onClick={() => void startLaunch()} style={{ ...plate(true), position: 'absolute', left: '50%', bottom: 'max(70px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 20, minWidth: 110 }}>のる</button>}
      {lock && <div data-door-lock aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 30 }} />}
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
