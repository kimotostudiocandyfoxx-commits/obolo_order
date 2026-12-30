'use client';
// SATURN EXPLORE: the course race (SATURN-EXPLORE-DESIGN 4, phase P1). A PARALLEL copy of the home drive scene (SaturnPlay.tsx): the circle angle became the arc length, the radius became the lateral offset, the camera runs along the spline.
// The winding record course (lib/saturnplay/course/*), rows of 3 ボイス玉 along the 3 lanes, the voice card above the bike (the poster's face + the voice's TEXT + genre chip; plays at once, a second tap stores it in Bluena, swipe = skip),
// lane swipe / tap, up-swipe jump, hold = coast, endless laps (no lap counter, no end), そらへ = lift off in place (wings sprout, the trike climbs, the veil, `onLeave('sky')`). One WebGL canvas + a thin DOM overlay.
// ?manual=1 hands the clock to window.__saturn.step (deterministic e2e / videos; the same API name as the home so scripts/saturnplay/* work unchanged).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { CAM, PLAY, TRIKE_LEN, genreOf, type GenreId } from '@/lib/saturnplay/config';
import { courseFromSeed, generateCourse, specFor, specForHost, type Course } from '@/lib/saturnplay/course/generate';
import { buildSpeedProfile } from '@/lib/saturnplay/course/speed';
import { createCourseDrive, jump, nudgeLane, setLane, updateCourseDrive } from '@/lib/saturnplay/course/drive';
import { createCourseCamera, stepCourseCamera } from '@/lib/saturnplay/course/cameraDirector';
import { afterCourseCard, courseOrbWorld, createCoursePlan, pushCourseRows, returnCourseOrb, updateCoursePlan } from '@/lib/saturnplay/course/orbPlan';
import { audioPlaying, canCollect, cardAlpha, collectResult, createVoice, endVoice, failVoice, openVoice, progressOf, skipVoice, takeFx, tapCollect, tickVoice } from '@/lib/saturnplay/voiceFlow';
import { fakeAudioUrl } from '@/lib/saturnplay/fakeFeed';
import { swipeJump, swipeLaneStep, tapLaneStep } from '@/lib/saturnplay/lanes';
import { createWings, flightPose, setWings, stepWings, wheelSpinScale } from '@/lib/saturnplay/explore/wings';
import { clampStage } from '@/lib/saturnplay/explore/hall';
import { atAccess, buildPath, createPlazaState, stepPlaza, wantPlaza, wantRace, type PlazaState } from '@/lib/saturnplay/course/plazaDrive';
import type { Orb, SaturnSource } from '@/lib/saturnplay/types';
import { BluenaButton } from '@/components/moon/Bluena';
import { createBluenaFollower } from '@/components/moon3d/bluenaModel';
import { BLUENA_PICK_PX } from '@/lib/moon3d/bluena';
import { openBluena } from '@/lib/bluena/api';
import { voiceText } from '@/lib/saturnplay/voiceText';
import { BEND, bendY } from '@/components/meadow/look';
import { createCourseWorld, ROAD_Y } from './courseWorld';
import { createSaturnTextures, pickTier, rememberTier } from './saturnTextures';
import { DPR_CAP, createProbe, lowerTier, pushFrame } from '@/lib/saturnplay/perfTier';
import { createOrbField } from './orbField';
import { loadTrikeRider } from './trike';
import { createWingsMesh } from './wingsMesh';

export type CourseSceneProps = {
  source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null };
  /** a public genre course (genre + variant 0..2), a friend's course (host user id), or any seed (the lab) */
  genre?: GenreId; variant?: number; host?: string; seed?: number; courseId?: string; /** the hall's growth stage 0..8 (from the number of works; 0 = foundation only) */ hallStage?: number;
  manual?: boolean; reducedMotion?: boolean; noRider?: boolean; maxDpr?: number; skyUrl?: string;
  /** そらへ finished (the lift-off ended): the host mounts the sky; 'home' = the home token */ onLeave?: (to: 'sky' | 'home') => void;
};
type Ui = { plaza: PlazaState['mode']; phase: string; orb: Orb | null; progress: number; canCollect: boolean; alpha: number; toast: string | null; dry: boolean; closed: boolean; reduced: boolean; veil: number; hint: boolean; lifting: boolean };
const T = { plaza: 'ひろば', race: 'レースへ', hallEmpty: 'まだ なにも ないよ', leave: 'そらへ', put: 'いれる', done: 'ブルーナに入れました', full: 'ブルーナがいっぱいです', fail: 'あとで もういちど', dry: 'いまは ぜんぶ きいたよ', calm: 'ゆったり', closed: 'まだ ひらいていないよ' };
export type CourseApi = { plaza(): void; race(): void; tapHall(): void; jump(): boolean; step(sec: number, hz?: number): void; state(): Record<string, unknown>; lane(d: -1 | 1): void; setLaneTo(u: -1 | 0 | 1): void; hold(b: boolean): void; tapCard(): void; skip(): void; lift(): void; setReduced(b: boolean): void; stats(): Record<string, unknown>; log(): unknown; flush(): Promise<void>; leave(): void; run(): void };

export const courseOf = (p: Pick<CourseSceneProps, 'genre' | 'variant' | 'host' | 'seed'>): Course => (p.seed !== undefined ? courseFromSeed(p.seed, p.variant) : p.host ? generateCourse(specForHost(p.host)) : generateCourse(specFor(p.genre ?? 'food', p.variant ?? 0)));

export function CourseScene(p: CourseSceneProps) {
  const host = useRef<HTMLDivElement>(null); const cardIcon = useRef<HTMLCanvasElement>(null); const voiceEl = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ plaza: 'race', phase: 'closed', orb: null, progress: 0, canCollect: false, alpha: 1, toast: null, dry: false, closed: false, reduced: !!p.reducedMotion, veil: 1, hint: true, lifting: false });
  const api = useRef<{ press: (k: string, a?: unknown) => void; icon: () => void } | null>(null); const [showBluena, setShowBluena] = useState(false);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); const dpr = Math.min(window.devicePixelRatio || 1, p.maxDpr ?? 2); renderer.setPixelRatio(dpr); renderer.outputColorSpace = THREE.SRGBColorSpace; el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const tx = createSaturnTextures(pickTier(), { maxAnisotropy: renderer.capabilities.getMaxAnisotropy() }); // the Tier A art through the shared module
    const course = courseOf(p), prof = buildSpeedProfile(course), courseId = p.courseId ?? (p.host ? 'host:' + p.host : `${p.genre ?? 'seed'}:${p.variant ?? p.seed ?? 0}`);
    const world = createCourseWorld(course, p.genre ?? null, tx, clampStage(p.hallStage)); const camera = new THREE.PerspectiveCamera(CAM.chase.fov, 0.46, 0.3, 1600); const orbs = createOrbField(); world.scene.add(orbs.group);
    const tr = loadTrikeRider(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); tr.root.rotation.order = 'YXZ'; world.scene.add(tr.root);
    const wings = createWingsMesh(); tr.lean.add(wings.group); // the wings exist only in flight / take-off / landing: hidden at u = 0 (zero draw cost)
    const bluena = createBluenaFollower({ light: false }); world.scene.add(bluena.group); setShowBluena(true);
    const drive = createCourseDrive(course); const pz = createPlazaState(); const plan0 = world.plan; const cam = createCourseCamera(); const plan = createCoursePlan(); const voice = createVoice(); const wing = createWings(false);
    const G = { drive, cam, plan, voice, wing, time: 0, hold: false, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, cursor: null as string | null, feedDone: false, feedBusy: false, toast: null as null | { text: string; until: number }, hint: true, audio: null as HTMLAudioElement | null, audioOn: false, uiAt: 0, lastOut: null as ReturnType<typeof stepCourseCamera> | null, closed: false, lean: 0, gate: 0, bl: null as THREE.Vector3 | null, lift: null as null | { t: number }, liftDone: false, pathS0: 0, pathD0: 0, pOrbs: [] as { orb: Orb; ang: number; state: 'idle' | 'taken' | 'gone'; t: number; appear: number }[], hallPos: new THREE.Vector3(course.plaza.cx, 0, course.plaza.cz), veil: 1, riseY: 0, flapDrive: 0, intro: 0 };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0, minClear: Infinity };
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const feedArgs = (cursor: string | null) => ({ genre: p.host ? undefined : p.genre, host: p.host, course: courseId, cursor, rows: 3 });
    const refill = () => { if (G.feedBusy || G.feedDone || disposed) return; if (plan.queue.length + plan.rows.length * 3 >= 4) return; G.feedBusy = true; void p.source.exploreRows(feedArgs(G.cursor)).then((pg) => { pushCourseRows(plan, pg.rows); G.cursor = pg.cursor; if (!pg.cursor) G.feedDone = true; }).catch((e: { code?: string }) => { G.feedDone = true; if (e?.code === 'PLANET_NOT_OPEN' || e?.code === 'FEATURE_DISABLED') G.closed = true; }).finally(() => { G.feedBusy = false; }); };
    // one audio element, unlocked by the first touch (iOS)
    const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    const unlock = () => { if (p.manual || G.audio) return; const a = new Audio(); a.preload = 'auto'; a.src = SILENT; void a.play().then(() => a.pause()).catch(() => undefined); a.addEventListener('playing', () => { if (G.audioOn) audioPlaying(voice); }); a.addEventListener('ended', () => { if (G.audioOn) endVoice(voice); }); a.addEventListener('error', () => { if (G.audioOn) failVoice(voice); }); G.audio = a; };
    const playOrb = (o: Orb) => { if (p.manual) return; unlock(); const a = G.audio!; G.audioOn = true; a.src = p.source.mode === 'fake' ? fakeAudioUrl(o) : o.mediaUrl; a.currentTime = 0; void a.play().catch(() => { if (G.audioOn) failVoice(voice); }); };
    const stopAudio = () => { G.audioOn = false; G.audio?.pause(); };
    const runFx = () => { for (const f of takeFx(voice)) {
      if (f.kind === 'play') playOrb(f.orb); else if (f.kind === 'stop') stopAudio();
      else if (f.kind === 'seen-picked') void p.source.seen(f.orb.workId, 'picked').catch(() => undefined); else if (f.kind === 'seen-finished') void p.source.seen(f.orb.workId, 'finished').catch(() => undefined); else if (f.kind === 'seen-skipped') void p.source.seen(f.orb.workId, 'skipped').catch(() => undefined);
      else if (f.kind === 'collect') void p.source.collect(f.orb.workId).then((r) => { collectResult(voice, { ok: true, ...r }); G.toast = { text: r.collected || r.already ? T.done : T.full, until: G.time + PLAY.confirmSecs }; }).catch(() => { collectResult(voice, { ok: false }); G.toast = { text: T.fail, until: G.time + PLAY.confirmSecs }; });
      else if (f.kind === 'closed') afterCourseCard(plan); else if (f.kind === 'returned') returnCourseOrb(plan, f.orb);
    } };
    const v3 = new THREE.Vector3(); let lastUi = ''; let bluenaScreen: { x: number; y: number } | null = null;
    const pushUi = (dry: boolean) => { const u: Ui = { plaza: pz.mode, phase: voice.phase, orb: voice.orb, progress: progressOf(voice), canCollect: canCollect(voice), alpha: cardAlpha(voice), toast: G.toast?.text ?? null, dry: dry && G.feedDone && voice.phase === 'closed' && !G.lift, closed: G.closed, reduced: G.reduced, veil: G.veil, hint: G.hint && !G.lift, lifting: !!G.lift };
      const key = JSON.stringify([u.plaza, u.phase, u.orb?.workId, Math.round(u.progress * 50), u.canCollect, Math.round(u.alpha * 20), u.toast, u.dry, u.closed, u.reduced, Math.round(u.veil * 20), u.hint, u.lifting]); if (key !== lastUi) { lastUi = key; setUi(u); } };
    const icon = () => { if (cardIcon.current && voice.orb) { const g = cardIcon.current.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.drawImage(orbs.iconOf(voice.orb), 0, 0); } };
    const placeVoice = () => { if (!voiceEl.current) return; const d = G.drive; const hd = new THREE.Vector3(d.x, ROAD_Y + G.riseY + d.jy + bendY(d.x, d.z) + 3.1, d.z).project(camera); const r = el.getBoundingClientRect(); const sx = Math.max(170, Math.min(r.width - 170, (hd.x * 0.5 + 0.5) * r.width)), sy = Math.max(120, (-hd.y * 0.5 + 0.5) * r.height - 60); voiceEl.current.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`; };
    const LIFT = { secs: 2.2, climb: 15 };
    const tick = (dt: number) => {
      G.time += dt; const d = G.drive; G.intro = Math.min(1, G.intro + dt / 0.8); // the scene opens from a veil (the wipe in from the sky / the home)
      // the race drive, or the plaza path controller while the trike is in the plaza (in / parked / out)
      if (pz.mode === 'race' || pz.mode === 'toAccess') {
        if (pz.mode === 'toAccess') setLane(d, plan0.lane); updateCourseDrive(d, dt, course, prof, { hold: G.hold, reduced: G.reduced });
        if (pz.mode === 'toAccess' && !G.lift && atAccess(course, plan0, d.s, d.d)) { pz.path = buildPath(plan0, { x: d.x, z: d.z, heading: d.heading, speed: d.speed, s: d.s, d: d.d }); G.pathS0 = d.s; G.pathD0 = d.d; pz.mode = 'in'; pz.tau = 0; G.hint = false; }
      } else {
        const r = stepPlaza(pz, dt); d.yawRate = 0; d.laneVel = 0;
        if (r) { d.x = r.x; d.z = r.z; d.heading = r.heading; d.speed = Math.abs(r.speed); if (r.done === 'road') { d.s = G.pathS0; d.d = G.pathD0; d.vd = 0; d.sdot = 1.6; d.enterT = 0; d.lane = plan0.lane; d.jt = -1; d.jy = 0; G.pOrbs = []; } }
        if (pz.mode === 'parked') d.speed = 0;
      }
      pz.cam += ((pz.mode === 'in' || pz.mode === 'parked' || pz.mode === 'out' ? 1 : 0) - pz.cam) * (1 - Math.exp(-dt / 0.45));
      if (d.gate !== G.gate) { G.gate = d.gate; world.dipGate(); }
      const inPlaza = pz.mode === 'in' || pz.mode === 'parked' || pz.mode === 'out'; const paused = voice.phase !== 'closed' || inPlaza; const ev = updateCoursePlan(plan, { dt, course, s: d.s, laneCur: d.laneCur, jy: d.jy, paused });
      if (ev.picked && voice.phase === 'closed') { openVoice(voice, ev.picked.orb); G.hint = false; }
      tickVoice(voice, dt, G.audioOn && G.audio && !G.audio.paused ? G.audio.currentTime : undefined, G.audioOn && G.audio ? G.audio.duration : undefined); runFx(); refill();
      // lift-off in place: the trike keeps its line, the wings sprout (0.9 s), it climbs along an arc over the wall, the camera pulls up, the veil, then `onLeave`
      let pull = 0; if (G.lift) { G.lift.t += dt; const lt = G.lift.t; const k = Math.max(0, Math.min(1, (lt - 0.7) / (LIFT.secs - 0.9))); G.riseY = LIFT.climb * k * k * (3 - 2 * k) + 1.2 * k; pull = Math.min(1, lt / LIFT.secs); G.veil = lt > LIFT.secs - 0.7 ? Math.min(1, (lt - (LIFT.secs - 0.7)) / 0.7) : 0; if (lt >= LIFT.secs && !G.liftDone) { G.liftDone = true; p.onLeave?.('sky'); } } else G.veil = 1 - G.intro;
      setWings(G.wing, !!G.lift && G.lift.t > 0.05); stepWings(G.wing, dt, G.reduced);
      const leanT = Math.max(-1, Math.min(1, -d.yawRate / 0.45)) * (8 * Math.PI / 180); G.lean += (leanT - G.lean) * Math.min(1, dt * 4);
      const fp = flightPose(G.lift ? G.riseY / LIFT.climb : 0, 0);
      tr.root.rotation.y = d.heading; tr.root.rotation.x = fp.pitch; tr.lean.rotation.z = G.lean; tr.update(dt, (d.speed / TRIKE_LEN) * wheelSpinScale(G.wing.u));
      G.flapDrive += ((G.lift ? 1 : 0) - G.flapDrive) * Math.min(1, dt * 3); const bulge = wings.update(G.wing, G.time, G.flapDrive, G.reduced); tr.lean.scale.set(TRIKE_LEN * (1 + bulge), TRIKE_LEN, TRIKE_LEN);
      const out = stepCourseCamera(G.cam, { dt, course, s: d.s, d: d.d, yawRate: d.yawRate, reduced: G.reduced }); G.lastOut = out;
      if (pz.cam > 0.001) { // the plaza pose: behind the trike, looking at the hall; blended in / out softly
        const k = pz.cam * pz.cam * (3 - 2 * pz.cam), fx = Math.sin(d.heading), fz = Math.cos(d.heading), px = d.x - fx * 6.4, pzz = d.z - fz * 6.4, py = ROAD_Y + 3.6; const lx = d.x + (G.hallPos.x - d.x) * 0.55, lz = d.z + (G.hallPos.z - d.z) * 0.55;
        out.pos.x += (px - out.pos.x) * k; out.pos.y += (py - out.pos.y) * k; out.pos.z += (pzz - out.pos.z) * k; out.look.x += (lx - out.look.x) * k; out.look.y += (ROAD_Y + 1.8 - out.look.y) * k; out.look.z += (lz - out.look.z) * k; }
      if (pull > 0) { const k = pull * pull * (3 - 2 * pull); out.pos.y += 7 * k + G.riseY * 0.35; out.pos.x -= (out.look.x - out.pos.x) * 0.25 * k; out.pos.z -= (out.look.z - out.pos.z) * 0.25 * k; out.look.y += G.riseY * 0.8; out.fov = CAM.chase.fov - 10 * k; }
      camera.position.set(out.pos.x, out.pos.y, out.pos.z); camera.lookAt(out.look.x, out.look.y, out.look.z); if (out.roll) camera.rotateZ(out.roll); if (Math.abs(camera.fov - out.fov) > 1e-3) { camera.fov = out.fov; camera.updateProjectionMatrix(); }
      world.fog.near = out.fogNear; world.fog.far = out.fogFar; BEND.uBend.value = out.bend; BEND.uFocus.value.set(d.x, d.z); /* the bend is centred on the trike (the chase camera keeps its clearance) */
      tr.root.position.set(d.x, ROAD_Y + d.y + G.riseY + d.jy + bendY(d.x, d.z), d.z);
      // Bluena: behind-left of the trike on the road, rear-right once winged (a per-scene constant in the camera's frame: lib/follower has no flight-offset hook); floats up with it
      { const camD = camera.position.distanceTo(v3.set(d.x, 0, d.z)); const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const back = new THREE.Vector3(camera.position.x - d.x, 0, camera.position.z - d.z).normalize(); const k = Math.min(2.2, Math.max(1, camD / 17)); const sw = THREE.MathUtils.lerp(-1, 1, Math.min(1, G.wing.u));
        const tgt = new THREE.Vector3(d.x, ROAD_Y + G.riseY * 0.96 + d.jy * 0.6 + bendY(d.x, d.z) + 1.5 * k, d.z).addScaledVector(right, 1.1 * k * sw).addScaledVector(back, 1.0 * k); if (!G.bl) G.bl = tgt.clone(); G.bl.lerp(tgt, 1 - Math.exp(-5 * dt)); bluena.update(dt, { x: d.x, y: ROAD_Y, z: d.z, yaw: d.heading, scale: 2.0 }); bluena.group.position.copy(G.bl); bluena.group.scale.setScalar(Math.min(6.5, Math.max(2.0, camD / 8)));
        bluenaScreen = (() => { const c = bluena.centre(); const v = new THREE.Vector3(c.x, c.y, c.z).project(camera); const r = el.getBoundingClientRect(); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height } : null; })(); }
      placeVoice(); world.update(G.time, camera, { x: d.x, z: d.z }); for (const o of G.pOrbs) { if (o.state === 'taken') { o.t += dt; if (o.t > PLAY.pickSecs) o.state = 'gone'; } else o.appear = Math.min(1, o.appear + dt / 0.5); } G.pOrbs = G.pOrbs.filter((o) => o.state !== 'gone');
      const plazaItems = G.pOrbs.map((o, i) => { const sz = PLAY.orbSizes[o.orb.sizeClass], k = o.state === 'taken' ? Math.min(1, o.t / PLAY.pickSecs) : 0; return { orb: o.orb, lane: i, state: o.state, w: { x: course.plaza.cx + Math.sin(o.ang) * 5.4, y: ROAD_Y + 1.25 + sz * 0.1 + k * 1.2 + Math.sin(G.time * 1.8 + i) * 0.07, z: course.plaza.cz + Math.cos(o.ang) * 5.4, scale: sz * (1 - 0.6 * k), alpha: o.appear * (1 - k) } }; });
      orbs.updateItems([...plazaItems, ...plan.rows.flatMap((r) => r.orbs.filter((o) => o.state !== 'gone').map((o) => ({ orb: o.orb, lane: o.lane, state: o.state, w: courseOrbWorld(course, r, o, G.time) })))]);
      if (G.toast && G.time > G.toast.until) G.toast = null; icon();
      // the camera-to-other-stretch clearance, tracked for the QA stats (the walls are 4.1 u from the line)
      { let mn = Infinity; const L = course.length; for (let j = 0; j < course.n; j += 2) { const sj = j * course.ds; let ds = Math.abs(sj - d.s) % L; ds = Math.min(ds, L - ds); if (ds <= 25) continue; mn = Math.min(mn, Math.hypot(course.x[j] - out.pos.x, course.z[j] - out.pos.z)); } stats.minClear = Math.min(stats.minClear, mn); }
      G.uiAt += dt; if (G.uiAt > 0.08 || ev.picked) { G.uiAt = 0; pushUi(ev.dry); }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const probe = createProbe(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const raw = (now - prev) / 1000, dt = Math.min(0.05, Math.max(0, raw)); prev = now; if (pushFrame(probe, raw) === 'down') { const lo = lowerTier(tx.tier); if (lo) { tx.setTier(lo); rememberTier(lo); renderer.setPixelRatio(Math.min(dpr, DPR_CAP[lo])); resize(); } } tick(dt); draw(); }; /* the FPS probe steps the texture tier and the pixel ratio DOWN on slow frames (never up) */
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    // ---- input: tap the left / right third of the lower half or swipe = lane; up-swipe = jump; hold = coast; tap an orb = lane assist ----
    let down: { x: number; y: number } | null = null; let holdTimer = 0; let moved = false; const rect = () => el.getBoundingClientRect();
    const onDown = (e: PointerEvent) => { unlock(); if ((e.target as HTMLElement).closest('[data-ui]')) return; down = { x: e.clientX, y: e.clientY }; window.clearTimeout(holdTimer); holdTimer = window.setTimeout(() => { if (down) G.hold = true; }, 300); };
    const onMove = (e: PointerEvent) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) { window.clearTimeout(holdTimer); G.hold = false; moved = true; } };
    const onUp = (e: PointerEvent) => {
      window.clearTimeout(holdTimer); const wasHold = G.hold && !moved; G.hold = false; moved = false; if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null; if (wasHold || G.lift) return; const r = rect();
      if (bluenaScreen && Math.hypot(e.clientX - r.left - bluenaScreen.x, e.clientY - r.top - bluenaScreen.y) < BLUENA_PICK_PX * 1.6 && Math.hypot(dx, dy) < 12) { openBluena(); return; }
      if (pz.mode === 'in' || pz.mode === 'out') return;
      if (pz.mode === 'parked') { // in the plaza: tap an orb (plays) or the hall (the next voices come out); no lane / jump input
        const hit = orbs.pick(camera, e.clientX - r.left, e.clientY - r.top, r.width, r.height, 48); if (hit && voice.phase === 'closed') { const po = G.pOrbs.find((o) => o.orb.workId === hit.workId && o.state === 'idle'); if (po) { po.state = 'taken'; po.t = 0; openVoice(voice, po.orb); runFx(); return; } }
        v3.set(G.hallPos.x, ROAD_Y + 2.2, G.hallPos.z).project(camera); if (v3.z < 1 && Math.hypot((v3.x * 0.5 + 0.5) * r.width - (e.clientX - r.left), (-v3.y * 0.5 + 0.5) * r.height - (e.clientY - r.top)) < 90) openHallOrbs(); return; }
      if (swipeJump(dx, dy)) { jump(course, G.drive, G.reduced); return; }
      const sw = swipeLaneStep(dx, dy); if (sw) { nudgeLane(G.drive, sw); return; } if (Math.hypot(dx, dy) > 12 || voice.phase !== 'closed') return;
      const hit = orbs.pick(camera, e.clientX - r.left, e.clientY - r.top, r.width, r.height, 44); if (hit) { setLane(G.drive, hit.lane as -1 | 0 | 1); return; } nudgeLane(G.drive, tapLaneStep(e.clientX - r.left, e.clientY - r.top, r.width, r.height));
    };
    const onCancel = () => { down = null; G.hold = false; };
    const noScroll = (e: TouchEvent) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }; el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel);
    // the hall: tap it while parked = the next few voices stand round it as orbs (no menu); tap an orb = it plays (a second tap stores it in Bluena)
    const openHallOrbs = () => { if (pz.mode !== 'parked' || G.pOrbs.length || voice.phase !== 'closed') return; const take: Orb[] = []; while (take.length < 5 && plan.queue.length) { const r = plan.queue[0]; const o = r.orbs.shift(); if (!r.orbs.length) plan.queue.shift(); if (o) take.push(o); } refill();
      if (!take.length) { G.toast = { text: T.dry, until: G.time + 2.2 }; return; } const f = Math.atan2(-plan0.u.x, -plan0.u.z), offs = [0, -0.55, 0.55, -1.1, 1.1]; G.pOrbs = take.map((o, i) => ({ orb: o, ang: f + offs[i], state: 'idle' as const, t: 0, appear: 0 })); G.hint = false; };
    const startLift = () => { if (!G.lift) { G.lift = { t: 0 }; G.hold = false; } };
    const press = (k: string, a?: unknown) => { if (k === 'plaza') { if (!G.lift) wantPlaza(pz); } else if (k === 'race') wantRace(pz); else if (k === 'hall') openHallOrbs(); else if (k === 'leave') startLift(); else if (k === 'collect') { if (tapCollect(voice)) runFx(); } else if (k === 'skip') { skipVoice(voice); runFx(); } else if (k === 'reduced') G.reduced = !!a; pushUi(false); };
    api.current = { press, icon: () => { icon(); placeVoice(); } };
    const w = window as unknown as { __saturn?: CourseApi; __saturnScene?: THREE.Scene }; if (p.manual) w.__saturnScene = world.scene;
    w.__saturn = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); pushUi(false); },
      state: () => ({ kind: 'course', course: courseId, name: course.name, length: course.length, seed: course.seed, s: G.drive.s, d: G.drive.d, lap: G.drive.lap, speed: G.drive.speed, sdot: G.drive.sdot, jy: G.drive.jy, yawRate: G.drive.yawRate, lane: G.drive.lane, laneCur: G.drive.laneCur, x: G.drive.x, z: G.drive.z, heading: G.drive.heading, camX: G.lastOut?.pos.x ?? 0, camY: G.lastOut?.pos.y ?? 0, camZ: G.lastOut?.pos.z ?? 0, camYaw: G.lastOut?.yaw ?? 0, roll: G.lastOut?.roll ?? 0, fov: G.lastOut?.fov ?? 0, phase: voice.phase, orb: voice.orb?.workId ?? null, elapsed: voice.elapsed, duration: voice.duration, canCollect: canCollect(voice), result: voice.result, rows: plan.rows.length, queue: plan.queue.length, feedDone: G.feedDone, toast: G.toast?.text ?? null, reduced: G.reduced, time: G.time, plazaMode: pz.mode, plazaTau: pz.tau, plazaCam: pz.cam, hallStage: world.hall.stage(), plazaOrbs: G.pOrbs.length, plazaAt: [course.plaza.cx, course.plaza.cz, course.plaza.r], ring: [plan0.ring.x, plan0.ring.z], riderReady: !!tr.rider, trike: tr.kind(), wingU: G.wing.u, lifting: !!G.lift, liftT: G.lift?.t ?? 0, riseY: G.riseY, veil: G.veil, gate: G.gate, minClear: stats.minClear, icons: orbs.stats(), bluena: true, bluenaScreen }),
      plaza: () => press('plaza'), race: () => press('race'), tapHall: () => press('hall'), run: () => undefined, leave: () => press('leave'), lane: (d) => { nudgeLane(G.drive, d); }, jump: () => jump(course, G.drive, G.reduced), setLaneTo: (u) => setLane(G.drive, u), hold: (b) => { G.hold = b; }, tapCard: () => press('collect'), skip: () => press('skip'), lift: () => press('leave'), setReduced: (b) => press('reduced', b),
      stats: () => ({ top: (() => { const l: [string, number][] = []; world.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3; l.push([m.name || m.type, Math.round(n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1))]); } }); return l.sort((a, b) => b[1] - a[1]).slice(0, 14); })(), ...stats, orbs: orbs.stats(), draws: renderer.info.render.calls, tris: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr }),
      log: () => (p.source as unknown as { log?: unknown }).log ?? null, flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    return () => { disposed = true; cancelAnimationFrame(raf); window.clearTimeout(holdTimer); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel); stopAudio(); bluena.dispose(); tr.dispose(); wings.dispose(); orbs.dispose(); world.dispose(); tx.dispose(); renderer.dispose(); cv.remove(); delete w.__saturn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { api.current?.icon(); }, [ui.orb?.workId, ui.phase]);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const orb = ui.orb; const mem = orb?.author.avatarSpec ? MEMBER_COLORS[orb.author.avatarSpec.colour].hex : '#d7c8ee'; const og = orb ? genreOf(orb.genre) : null; const cg = p.genre ? genreOf(p.genre) : null;
  const btn = 'pointer-events-auto select-none rounded-full px-6 py-3 text-[17px] font-bold tracking-wide shadow-[0_6px_18px_rgba(90,60,120,0.25)] active:scale-95 transition-transform'; const pill = { background: 'rgba(255,250,236,0.94)', color: '#6a5384', border: '2px solid #e8d3a0' } as const;
  return (
    <div ref={host} data-testid="saturn-course" className="relative h-full w-full overflow-hidden" style={{ touchAction: 'none', background: '#f6d6bf', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: '#fff4e0', opacity: ui.veil }} aria-hidden />
      {cg && <div className="pointer-events-none absolute left-3 rounded-full px-4 py-1 text-[14px] font-bold" style={{ ...pill, border: `2px solid ${cg.hex}`, top: 'max(14px, env(safe-area-inset-top))' }} data-testid="course-genre">{cg.label}</div>}
      <div className="pointer-events-none absolute right-3 flex gap-2" style={{ top: 'max(12px, env(safe-area-inset-top))' }}><button data-ui data-testid="calm" className={`${btn} !px-4 !py-2 !text-[14px]`} style={{ ...pill, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}{ui.reduced ? ' ✓' : ''}</button></div>
      {ui.phase === 'closed' && !ui.lifting && <div className="pointer-events-none absolute inset-x-0 flex justify-center gap-3" style={{ bottom: 'max(24px, env(safe-area-inset-bottom))' }}>
        {ui.plaza === 'race' ? <button data-ui data-testid="plaza" className={`${btn} !px-6 !py-2 !text-[15px]`} style={pill} onClick={() => P('plaza')}>{T.plaza}</button> : <button data-ui data-testid="race" className={`${btn} !px-6 !py-2 !text-[15px]`} style={{ ...pill, opacity: ui.plaza === 'out' ? 0.5 : 1 }} onClick={() => P('race')}>{T.race}</button>}
        <button data-ui data-testid="leave" className={`${btn} !px-6 !py-2 !text-[15px]`} style={pill} onClick={() => P('leave')}>{T.leave}</button></div>}
      {ui.closed && <div className="absolute inset-x-6 top-1/3 rounded-3xl p-5 text-center text-[16px]" style={pill} data-testid="closed">{T.closed}</div>}
      {ui.hint && ui.phase === 'closed' && <div className="pointer-events-none absolute inset-x-0 flex justify-between px-6 text-[34px]" style={{ bottom: '16%', color: 'rgba(255,248,230,0.75)', textShadow: '0 2px 8px rgba(90,60,120,0.4)' }} aria-hidden><span>‹</span><span>›</span></div>}
      {ui.dry && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: '18%' }}><div className="rounded-2xl px-5 py-2 text-[15px]" style={pill} data-testid="dry">{T.dry}</div></div>}
      {orb && ui.phase !== 'closed' && (
        <div ref={voiceEl} data-ui data-testid="voice-card" style={{ position: 'absolute', left: 0, top: 0, opacity: ui.alpha, willChange: 'transform', pointerEvents: 'auto', touchAction: 'none' }}
          onPointerDown={(e) => { const t = e.currentTarget as HTMLElement; t.dataset.sx = String(e.clientX); t.dataset.sy = String(e.clientY); }}
          onPointerUp={(e) => { const t = e.currentTarget as HTMLElement; const dx = e.clientX - Number(t.dataset.sx ?? e.clientX), dy = e.clientY - Number(t.dataset.sy ?? e.clientY); if (Math.abs(dx) > 50 || Math.abs(dy) > 50) P('skip'); else P('collect'); }}>
          <div className="flex items-center gap-2" style={{ maxWidth: 330 }}>
            <div className="shrink-0 rounded-full p-[3px]" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${mem}66 75%)`, border: `3px solid ${og?.hex ?? '#e8d3a0'}`, width: 62, height: 62, animation: ui.phase === 'playing' && !ui.reduced ? 'satspeak 0.85s ease-in-out infinite' : undefined }}><canvas ref={cardIcon} width={128} height={128} style={{ width: 50, height: 50, display: 'block' }} /></div>
            <div className="min-w-0 rounded-2xl px-3 py-2" style={{ background: 'rgba(255,250,236,0.94)', border: '2px solid #e8d3a0', color: '#6a5384', boxShadow: '0 4px 14px rgba(90,60,120,0.22)' }}>
              <div className="flex items-center gap-2 text-[12px]"><span className="truncate font-bold" data-testid="card-name">{orb.author.displayName}</span><span className="shrink-0 rounded-full px-2" style={{ background: og?.hex ?? '#eee' }}>{og?.label}</span></div>
              <div className="mt-1 text-[14px] leading-snug" data-testid="voice-text" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{voiceText(orb)}</div>
              <div className="mt-1 flex h-[20px] items-center gap-2"><div className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: '#eadfc6' }}><div data-testid="card-bar" style={{ width: `${ui.progress * 100}%`, height: '100%', background: '#c9a85a' }} /></div>
                {ui.toast ? <span data-testid="toast" className="text-[12px] font-bold" style={{ color: '#5d8a58' }}>{ui.toast}</span> : ui.canCollect ? <span data-testid="put" className="rounded-full px-2 text-[12px] font-bold" style={{ background: '#f4a6c0', color: '#fff' }}>{T.put}</span> : null}</div>
            </div>
          </div>
        </div>)}
      {!orb && ui.toast && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'max(40px, env(safe-area-inset-bottom))' }}><div className="rounded-full px-5 py-2 text-[15px] font-bold" style={pill} data-testid="toast">{ui.toast}</div></div>}
      {showBluena && <BluenaButton shared hideButton />}
      <style>{`@keyframes satspeak { 0%,100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-2px) scale(1.06); } }`}</style>
    </div>
  );
}
