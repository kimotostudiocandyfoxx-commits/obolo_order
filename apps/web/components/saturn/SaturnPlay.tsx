'use client';
// My Saturn v1 (SATURN-DESIGN b1-b8, d5): the round My Record world, the user's animal on the Bati-trike, the sky <-> race camera, rows of 3 ボイス玉 along the groove lanes, the voice card (plays at once, a second tap
// stores it in Bluena, no tap = it fades away), the 推し (favourite genre) records. Behind the closed flag (SATURN_ENABLED / ?saturn=1); the lab (/lab/saturn) runs it on the FAKE feed.
// One WebGL canvas + a thin DOM overlay. The game state is pure (lib/saturnplay/*) and advanced by `tick(dt)`; ?manual=1 hands the clock to window.__saturn.step (deterministic e2e / videos).
import { houseStage } from '@/lib/saturnplay/houseGrowth';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { ALL_PLATES, CAM, MY_PLATE, SEAT, SEAT_PARK, OSHI_PLATES, PLAY, START_POS, TRIKE_LEN, bridgeAt, cameraCeiling, deckHeightAt, genreOf, type GenreId, type Plate } from '@/lib/saturnplay/config';
import { createDrive, driveTo, driveToDoor, driveToHouse, driveToSeat, jump, leave, nudgeLane, setLane, updateDrive } from '@/lib/saturnplay/drive';
import { createCamera, stepCamera } from '@/lib/saturnplay/cameraDirector';
import { afterCard, createPlan, pushRows, queuedFor, returnOrb, updatePlan } from '@/lib/saturnplay/orbPlan';
import { audioPlaying, canCollect, cardAlpha, collectResult, createVoice, endVoice, failVoice, openVoice, progressOf, skipVoice, takeFx, tapCollect, tickVoice } from '@/lib/saturnplay/voiceFlow';
import { fakeAudioUrl } from '@/lib/saturnplay/fakeFeed';
import { swipeJump, swipeLaneStep, tapLaneStep } from '@/lib/saturnplay/lanes';
import type { Orb, SaturnSource } from '@/lib/saturnplay/types';
import { BluenaButton } from '@/components/moon/Bluena';
import { createBluenaFollower } from '@/components/moon3d/bluenaModel';
import { BLUENA_PICK_PX } from '@/lib/moon3d/bluena';
import { openBluena } from '@/lib/bluena/api';
import { voiceText } from '@/lib/saturnplay/voiceText';
import { BEND, bendY } from '@/components/meadow/look';
import { mountPlanetFurniture } from '@/components/planet/planetFurniture';
import { bend } from '@/components/meadow/look';
import { createWorld, groupOf, PLATE_TOP } from './world';
/** where the Moon furniture group sits in the My Saturn world: slot (-5, 5) * (1.7 / 2.9) = (-2.9, 2.9) + this = (-5.0, 17.5): left of the road (wall at x -2), right of nothing else, the tonearm is on the other side */
const FURN_SHIFT = { x: -2.1, z: 14.6 };
import { createOrbField } from './orbField';
import { createSaturnSeat } from './seatPiece';
import { createSaturnTextures, pickTier, rememberTier } from './saturnTextures';
import { DPR_CAP, createProbe, lowerTier, pushFrame } from '@/lib/saturnplay/perfTier';
import { reportGlOk } from '@/lib/gl/report';
import { createShowRing } from './showRing';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { avatarThumb } from '@/lib/avatar/thumb';
import { SHOW_BLEND, armPose, blendStep, createPlayer, endPlay, feedPlayer, needsFeed, setCalm, showCamera, sitPlayer, standPlayer, stepPlayer, type Player } from '@/lib/saturnplay/showplayer';
import { dateLabel } from '@/lib/saturnplay/interiorLayout';
import { drawSilhouette } from './paint';
import { HouseInterior } from './HouseInterior';
import { HousePainted } from './HousePainted';
import { loadTrikeRider } from './trike';
import { createTakeoffAddon } from './takeoffAddon'; // SATURN EXPLORE (P2): hook 1/5

export type SaturnPlayProps = { source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; mood?: 'day' | 'evening'; reducedMotion?: boolean; onExit?: () => void; skyUrl?: string; maxDpr?: number; /** QA: skip the rider load */ noRider?: boolean; /** lab / tests: show Bati + Bluena without the core (also ?followers=1) */ followers?: boolean; /** SATURN EXPLORE (P2, lab / cutover `saturnExplore`): the cliff, the 3 take-off ramps, とびたつ and the take-off / landing cutscenes */ explore?: boolean; /** coming back from the sky: start with the landing cutscene on this ramp */ exploreLanding?: 'left' | 'centre' | 'right'; /** a friend visit: take off at once */ exploreAuto?: boolean; onTakeoffDone?: () => void; onLanded?: () => void };
type Ui = { onPlate: boolean; plateId: string | null; mode: 'parked' | 'roam' | 'plate'; phase: string; orb: Orb | null; progress: number; elapsed: number; canCollect: boolean; alpha: number; toast: string | null; sheet: GenreId | null; dry: boolean; closed: boolean; reduced: boolean; veil: number; hint: boolean; at: string | null; houseSheet: boolean };
const T = { stand: 'たつ', sit: 'すわる', showEmpty: 'まだ こえが ないよ', run: 'はしる', leave: 'おりる', next: 'つぎへ', put: 'いれる', done: 'ブルーナに入れました', full: 'ブルーナがいっぱいです', fail: 'あとで もういちど', dry: 'いまは ぜんぶ きいたよ', calm: 'ゆったり', go: 'そこへいく', follow: '推しにする', unfollow: '推しをやめる', closed: 'まだ ひらいていないよ', house: 'いえ', houseTitle: 'つぶやきの てんじ', houseSoon: 'じゅんびちゅう', back: 'もどる' };
export type SaturnApi = { jump(): boolean; sit(): void; stand(): void; show(): Record<string, unknown>; house(): void; door(g: GenreId): void; step(sec: number, hz?: number): void; state(): Record<string, unknown>; run(): void; leave(): void; lane(d: -1 | 1): void; setLaneTo(u: -1 | 0 | 1): void; hold(b: boolean): void; tapCard(): void; skip(): void; openSheet(g: GenreId): void; goOshi(g: GenreId): void; setReduced(b: boolean): void; stats(): Record<string, unknown>; log(): unknown; flush(): Promise<void> };

export function SaturnPlay(p: SaturnPlayProps) {
  const host = useRef<HTMLDivElement>(null); const cardIcon = useRef<HTMLCanvasElement>(null); const showEl = useRef<HTMLDivElement>(null); const showFace = useRef<HTMLCanvasElement | null>(null); const faceDraw = useRef<(() => void) | null>(null); const showIconCv = useRef<HTMLCanvasElement | null>(null);
  type ShowUi = { on: boolean; w: number; phase: string; text: string; genre: string | null; label: string; empty: boolean; loading: boolean; toast: string | null; cur: boolean }; const [showUi, setShowUi] = useState<ShowUi>({ on: false, w: 0, phase: 'off', text: '', genre: null, label: '', empty: false, loading: false, toast: null, cur: false });
  /* the inside of the house: TWO patterns, equal choices until the owner picks. A = the trike ride up the helix (HouseInterior, the default); B = the painted record room (HousePainted, ?room=1). One switch: this state. */ const [roomMode] = useState<'painted' | 'ride'>(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('room') === '1' ? 'painted' : 'ride'));
  const [ui, setUi] = useState<Ui>({ onPlate: false, plateId: null, mode: 'parked', phase: 'closed', orb: null, progress: 0, elapsed: 0, canCollect: false, alpha: 1, toast: null, sheet: null, dry: false, closed: false, reduced: !!p.reducedMotion, veil: 0, hint: false, at: null, houseSheet: false });
  const api = useRef<{ press: (k: string, a?: unknown) => void; icon: () => void } | null>(null);
  const [oshi, setOshi] = useState<GenreId[]>([]); const [showBluena, setShowBluena] = useState(false); const voiceEl = useRef<HTMLDivElement>(null);
  /** where the rider is on screen (CSS px, h = its height): the follower layer (Bati chip at the trike's flank, Bluena over the shoulder) trails it */
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); const dpr = Math.min(window.devicePixelRatio || 1, p.maxDpr ?? 2); renderer.setPixelRatio(dpr); renderer.outputColorSpace = THREE.SRGBColorSpace; el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const tier = pickTier(); const tx = createSaturnTextures(tier, { maxAnisotropy: renderer.capabilities.getMaxAnisotropy() }); const skyTex: THREE.Texture | null = null; /* Tier A art through the shared module (saturnTextures.ts); p.skyUrl / the old saturn-sky.webp are no longer used */
    const world = createWorld(skyTex, tx); if (p.mood === 'evening') world.setMood('evening'); void world.useGlb(); { const q = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').get('stage'); if (q !== null && p.manual) world.setHouseStage(Number(q)); else void p.source.ownVoices().then((v) => { if (!disposed) world.setHouseStage(houseStage(v.length)); }).catch(() => undefined); } /* the garden grows with the member's own works (?stage=n overrides in the manual lab) */
    // the member's Moon furniture linked to Saturn stands left of My Record's entrance (decoration only; follows the Moon's layout). The slot is in plaza units (hero 2.9): drawn at 1.7/2.9 here.
    const furn = mountPlanetFurniture({ scene: world.scene, planet: 'saturn', released: () => true, material: () => bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'furn') }); furn.group.scale.setScalar(TRIKE_LEN / 2.9); furn.group.position.set(FURN_SHIFT.x, 0, FURN_SHIFT.z); // PLANET_SLOTS.saturn stays (-5, 5) (its own rules keep slots near the origin); this scene shifts the whole group so the piece stands left of the entrance road, just outside the record's rim
    const camera = new THREE.PerspectiveCamera(CAM.sky.fov, 0.46, 0.3, 1600); const orbs = createOrbField(); world.scene.add(orbs.group);
    const seatPiece = createSaturnSeat(); world.scene.add(seatPiece.group); const ring = createShowRing(); world.scene.add(ring.group); const myPlate = world.plates.get('my');
    /* SHOWTIME = a record player (owner 2026-12-30): seated beside the tonearm, the needle drops on the outer lane ring, the plate turns, the home feed's orbs ride past the needle and the one that touches it plays by itself */
    const SH = { on: false, w: 0, p: createPlayer(!!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), cursor: undefined as string | null | undefined, busy: false, exhausted: false, empty: false, audio: null as HTMLAudioElement | null, cur: null as null | { k: number; orb: Orb; t: number; collected: boolean }, text: '', lastKey: '', toast: null as null | { text: string; until: number }, loops: 0 };
    faceDraw.current = () => { const f = showFace.current, cur = SH.cur; if (f && cur) { const fg = f.getContext('2d')!; fg.clearRect(0, 0, 128, 128); fg.drawImage(ring.iconOf(cur.k), 0, 0); } };
    const stopShowAudio = () => { if (SH.audio) { try { SH.audio.pause(); } catch { /* */ } SH.audio = null; } };
    const feedShow = () => { if (SH.busy || disposed) return; SH.busy = true; void p.source.nextRows(SH.exhausted ? null : SH.cursor ?? null, 3).then((pg) => { SH.busy = false; const got = pg.rows.flatMap((r) => r.orbs); feedPlayer(SH.p, got); SH.cursor = pg.cursor; if (!pg.cursor) { if (SH.p.assigned === 0 && SH.p.pending.length === 0 && !got.length) { SH.empty = true; setCalm(SH.p, true); } SH.exhausted = true; SH.loops++; SH.cursor = undefined; /* the feed is out: it starts again from the top (loops) */ SH.exhausted = false; } }).catch(() => { SH.busy = false; }); };
    const sitDown = () => { if (SH.on) return; SH.on = true; SH.empty = false; SH.cursor = undefined; SH.exhausted = false; G.sheet = null; sitPlayer(SH.p); feedShow(); };
    const finishShow = () => { if (!SH.cur) return; const c = SH.cur; SH.cur = null; stopShowAudio(); endPlay(SH.p); void p.source.seen(c.orb.workId, 'finished'); };
    const standUp = () => { SH.on = false; if (SH.cur) { const c = SH.cur; SH.cur = null; stopShowAudio(); endPlay(SH.p); void p.source.seen(c.orb.workId, 'finished'); } standPlayer(SH.p); SH.text = ''; };
    const tr = loadTrikeRider(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); tr.root.rotation.order = 'YXZ'; world.scene.add(tr.root);
    const bluena = createBluenaFollower({ light: false }); world.scene.add(bluena.group); // the Moon's own 3D Bluena (a cloud with the moonstone), following the rider; Bati is the ride, so no Bati follower here
    const drive = createDrive(START_POS, Math.PI); const cam = createCamera(); const plan = createPlan(); const voice = createVoice();
    const G = { cap: 30, pitch: 0, bl: null as THREE.Vector3 | null, drive, cam, plan, voice, time: 0, hold: false, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, lastPlate: null as Plate | null, y: 0, lean: 0, cursor: null as string | null, feedDone: false, feedBusy: false, toast: null as null | { text: string; until: number }, sheet: null as GenreId | null, hint: true, houseSheet: false, atSeen: false, audio: null as HTMLAudioElement | null, audioOn: false, uiAt: 0, lastOut: null as ReturnType<typeof stepCamera> | null, closed: false, oshi: [] as GenreId[], followers: false };
    const xp = p.explore ? createTakeoffAddon({ tx, landing: p.exploreLanding, auto: p.exploreAuto, scene: world.scene, host: el, tr, drive, camera, bluena: bluena.group, reduced: () => G.reduced, onTakeoffDone: p.onTakeoffDone, onLanded: p.onLanded }) : null; /* SATURN EXPLORE hook 2/5 */
    const pickSeat = (cx: number, cy: number) => { const r = el.getBoundingClientRect(); const v = new THREE.Vector3(SEAT.x, 0.9, SEAT.z).project(camera); return Math.hypot(cx - r.left - (v.x * 0.5 + 0.5) * r.width, cy - r.top - (-v.y * 0.5 + 0.5) * r.height) < 64 && v.z < 1; };
    G.followers = true; /* owner: Bluena follows on every planet, always visible (the lab no longer needs ?followers=1) */ bluena.group.visible = G.followers; setShowBluena(true);
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 };
    const byId = (id: string | null) => ALL_PLATES.find((x) => x.id === id) ?? null;
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const refill = () => { if (G.feedBusy || G.feedDone || disposed) return; const need = plan.plate?.genre ? queuedFor(plan, plan.plate.genre) + plan.rows.length * 3 : plan.queue.length + plan.rows.length; if (need >= 4) return; G.feedBusy = true; void p.source.nextRows(G.cursor, 3).then((pg) => { pushRows(plan, pg.rows); G.cursor = pg.cursor; if (!pg.cursor) G.feedDone = true; }).catch((e: { code?: string }) => { G.feedDone = true; if (e?.code === 'PLANET_NOT_OPEN' || e?.code === 'FEATURE_DISABLED') G.closed = true; }).finally(() => { G.feedBusy = false; }); };
    void p.source.getOshi().then((g) => { G.oshi = g; setOshi(g); }).catch(() => undefined);
    // one audio element, unlocked by the first touch so iOS lets the later automatic plays through
    const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    const unlock = () => { if (p.manual || G.audio) return; const a = new Audio(); a.preload = 'auto'; a.src = SILENT; void a.play().then(() => a.pause()).catch(() => undefined); a.addEventListener('playing', () => { if (G.audioOn) audioPlaying(voice); }); a.addEventListener('ended', () => { if (G.audioOn) endVoice(voice); }); a.addEventListener('error', () => { if (G.audioOn) failVoice(voice); }); G.audio = a; };
    const playOrb = (o: Orb) => { if (p.manual) return; unlock(); const a = G.audio!; G.audioOn = true; a.src = p.source.mode === 'fake' ? fakeAudioUrl(o) : o.mediaUrl; a.currentTime = 0; void a.play().catch(() => { if (G.audioOn) failVoice(voice); }); };
    const stopAudio = () => { G.audioOn = false; G.audio?.pause(); };
    const runFx = () => {
      for (const f of takeFx(voice)) {
        if (f.kind === 'play') playOrb(f.orb); else if (f.kind === 'stop') stopAudio();
        else if (f.kind === 'seen-picked') void p.source.seen(f.orb.workId, 'picked').catch(() => undefined);
        else if (f.kind === 'seen-finished') void p.source.seen(f.orb.workId, 'finished').catch(() => undefined);
        else if (f.kind === 'seen-skipped') void p.source.seen(f.orb.workId, 'skipped').catch(() => undefined);
        else if (f.kind === 'collect') void p.source.collect(f.orb.workId).then((r) => { collectResult(voice, { ok: true, ...r }); G.toast = { text: r.collected || r.already ? T.done : T.full, until: G.time + PLAY.confirmSecs }; }).catch(() => { collectResult(voice, { ok: false }); G.toast = { text: T.fail, until: G.time + PLAY.confirmSecs }; });
        else if (f.kind === 'closed') afterCard(plan); else if (f.kind === 'returned') returnOrb(plan, f.orb);
      }
    };
    const v3 = new THREE.Vector3(); let lastUi = ''; let bluenaScreen: { x: number; y: number } | null = null;
    const pushUi = (dry: boolean) => {
      const d = G.drive; const u: Ui = { onPlate: d.mode === 'plate' && !d.leaving, plateId: d.plateId, mode: d.mode, phase: voice.phase, orb: voice.orb, progress: progressOf(voice), elapsed: voice.elapsed, canCollect: canCollect(voice), alpha: cardAlpha(voice), toast: G.toast?.text ?? null, sheet: G.sheet, dry: dry && G.feedDone && d.mode === 'plate' && voice.phase === 'closed', closed: G.closed, reduced: G.reduced, veil: G.lastOut?.veil ?? 0, hint: G.hint && d.mode === 'plate', at: d.at, houseSheet: G.houseSheet };
      const key = JSON.stringify([u.onPlate, u.plateId, u.mode, u.phase, u.orb?.workId, Math.round(u.progress * 50), u.canCollect, Math.round(u.alpha * 20), u.toast, u.sheet, u.dry, u.closed, u.reduced, Math.round(u.veil * 20), u.hint, u.at, u.houseSheet]); if (key !== lastUi) { lastUi = key; setUi(u); }
    };
    const icon = () => { if (cardIcon.current && voice.orb) { const g = cardIcon.current.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.drawImage(orbs.iconOf(voice.orb), 0, 0); } };
    const placeVoice = () => { if (!voiceEl.current) return; const d = G.drive; const hd = new THREE.Vector3(d.x, G.y + bendY(d.x, d.z) + 3.1, d.z).project(camera); const r = el.getBoundingClientRect(); const sx = Math.max(150, Math.min(r.width - 150, (hd.x * 0.5 + 0.5) * r.width)), sy = Math.max(120, (-hd.y * 0.5 + 0.5) * r.height - 60); const placeView = !!d.plateId && d.plateId.startsWith('oshi-') && G.cam.pw! > 0.5; /* at a favourite record the card sits BELOW the rider: it never covers the cottage or its name plate */ if (placeView) { const by = Math.min(r.height - 170, (-hd.y * 0.5 + 0.5) * r.height + 70); voiceEl.current.style.transform = `translate3d(${sx}px,${by}px,0) translate(-50%,0)`; } else voiceEl.current.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`; };
    const tick = (dt: number) => {
      G.time += dt; const d = G.drive; const paused = voice.phase !== 'closed';
      updateDrive(d, dt, ALL_PLATES, { hold: G.hold, reduced: G.reduced }); /* owner: the trike keeps its speed while a voice plays (no pause, no coast on pick) */ const onPlate = d.mode === 'plate' && !d.leaving; const plate = byId(d.plateId); if (plate) G.lastPlate = plate;
      const ev = updatePlan(plan, { jy: d.jy, dt, plate: onPlate ? plate : null, onPlate, theta: d.theta, laneCur: d.laneCur, paused });
      if (ev.picked && voice.phase === 'closed') { openVoice(voice, ev.picked.orb); G.hint = false; }
      tickVoice(voice, dt, G.audioOn && G.audio && !G.audio.paused ? G.audio.currentTime : undefined, G.audioOn && G.audio ? G.audio.duration : undefined); runFx(); refill();
      if (d.at && !G.atSeen) { G.atSeen = true; if (d.at === 'house') G.houseSheet = true; else if (d.at === 'seat') sitDown(); else { const q = ALL_PLATES.find((x) => x.id === d.at); if (q?.genre) G.sheet = q.genre; } } if (!d.at) G.atSeen = false; /* the enter hook: My Record's door -> the exhibition placeholder, a favourite cottage's door -> its genre sheet */
      if (d.at === 'seat' && d.mode === 'parked') { let dh = Math.PI - d.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); d.heading += dh * Math.min(1, dt * 2.5); } /* parked at the listening seat: turn to face the house */
      const inside = ALL_PLATES.some((q) => Math.hypot(d.x - q.cx, d.z - q.cz) < q.R); const dh = d.mode !== 'plate' ? deckHeightAt(d.x, d.z) : null; const gy = dh ?? (inside ? PLATE_TOP : 0); G.y += (gy - G.y) * Math.min(1, dt * 12);
      { const fx = Math.sin(d.heading), fz = Math.cos(d.heading); const h1 = d.mode !== 'plate' ? deckHeightAt(d.x + fx * 0.6, d.z + fz * 0.6) : null, h0 = d.mode !== 'plate' ? deckHeightAt(d.x - fx * 0.6, d.z - fz * 0.6) : null; const pitch = h1 !== null && h0 !== null ? -Math.atan2(h1 - h0, 1.2) : 0; G.pitch += (pitch - G.pitch) * Math.min(1, dt * 8); } /* nose up on a ramp, nose down on the descent */
      const leanT = Math.max(-1, Math.min(1, -d.yawRate / 0.45)) * (8 * Math.PI / 180); G.lean += (leanT - G.lean) * Math.min(1, dt * 4);
      { const pen = world.scene.getObjectByName('pennants'); if (pen) pen.visible = SH.w < 0.5; /* first person: the bunting would hang across the view */ } tr.root.visible = SH.w < 0.8; /* first-person showtime: the rider and the trike are hidden (no head or body in view) */ tr.root.position.set(d.x, G.y, d.z); tr.root.rotation.y = d.heading; tr.root.rotation.x = G.pitch; tr.lean.rotation.z = G.lean; tr.update(dt, d.speed / TRIKE_LEN);
      const rr = plate ? Math.hypot(d.x - plate.cx, d.z - plate.cz) : 0; const out = stepCamera(G.cam, { dt, onPlate, plate: G.lastPlate, reduced: G.reduced, trike: { x: d.x, z: d.z, heading: d.heading, yawRate: d.yawRate, r: rr, lateral: G.lastPlate ? rr - G.lastPlate.rMid : 0 } }); G.lastOut = out;
      { const ce = out.t > 0.5 ? cameraCeiling(out.pos.x, out.pos.z) : Infinity; G.cap += ((Number.isFinite(ce) ? ce : 30) - G.cap) * (1 - Math.exp(-6 * dt)); out.pos.y = Math.min(out.pos.y, G.cap); } /* under a deck the chase camera ducks below its underside (a tunnel) */
      { /* Showtime: the camera eases to the slow cinematic view behind the seat; the show runs while seated */
        SH.w = blendStep(SH.w, SH.on, dt, G.reduced); const pl = SH.p; const pe = pl.phase !== 'off' ? stepPlayer(pl, dt) : {}; if (pl.phase !== 'off' && SH.on && needsFeed(pl) && !SH.busy) feedShow(); /* the arm, the plate and the ring keep running while the needle lifts after standing */
        if (pe.contact !== undefined) { const orb = pl.slots[pe.contact].orb!; SH.cur = { k: pe.contact, orb, t: 0, collected: false }; SH.text = voiceText(orb); void p.source.seen(orb.workId, 'picked'); stopShowAudio(); try { SH.audio = new Audio(orb.mediaUrl.startsWith('fake:') ? fakeAudioUrl(orb) : orb.mediaUrl); void SH.audio.play().catch(() => {}); } catch { /* the clock below still runs */ } }
        if (SH.cur) { SH.cur.t += dt; if (SH.cur.t >= Math.max(1.2, SH.cur.orb.durationSec) + 0.3) finishShow(); }
        { const ap = armPose(pl.arm); world.armPivot.rotation.y = ap.yaw; world.armPivot.rotation.x = ap.pitch; if (myPlate) myPlate.rotation.y = -pl.phi; if (SH.toast && G.time > SH.toast.until) SH.toast = null; }
        if (SH.w > 0) { const sc = showCamera(G.time, G.reduced), k = SH.w * SH.w * (3 - 2 * SH.w); out.pos.x += (sc.pos.x - out.pos.x) * k; out.pos.y += (sc.pos.y - out.pos.y) * k; out.pos.z += (sc.pos.z - out.pos.z) * k; out.look.x += (sc.look.x - out.look.x) * k; out.look.y += (sc.look.y - out.look.y) * k; out.look.z += (sc.look.z - out.look.z) * k; out.fov += (sc.fov - out.fov) * k; if (out.roll) out.roll *= 1 - k; } }
      camera.position.set(out.pos.x, out.pos.y, out.pos.z); camera.lookAt(out.look.x, out.look.y, out.look.z); if (out.roll) camera.rotateZ(out.roll); if (Math.abs(camera.fov - out.fov) > 1e-3) { camera.fov = out.fov; camera.updateProjectionMatrix(); } { const qc = (window as unknown as { __satCam?: number[] }).__satCam; if (p.manual && qc) { camera.position.set(qc[0], qc[1], qc[2]); camera.lookAt(qc[3], qc[4], qc[5]); } } /* QA only (manual clock): ?manual=1 + window.__satCam = [x,y,z,lx,ly,lz] frames the scenery */
      world.fog.near = out.fogNear; world.fog.far = out.fogFar; BEND.uBend.value = out.bend; BEND.uFocus.value.set(out.look.x + (d.x - out.look.x) * out.t, out.look.z + (d.z - out.look.z) * out.t); /* race: the bend is centred on the trike, so the chase camera and the deck above the lanes keep their clearance */ /* the trike and rider keep their own materials: the ground bend is added by hand */ tr.root.position.y = G.y + d.jy + bendY(d.x, d.z);
      const dist = camera.position.distanceTo(v3.set(d.x, 0, d.z)); world.locator.visible = out.t < 0.3 && dist > 70; world.locator.position.set(d.x, 4 + Math.sin(G.time * 3) * 0.5 + dist * 0.012, d.z); world.locator.scale.setScalar(Math.min(2.6, Math.max(1, dist / 55)));
      bluena.update(dt, { x: d.x, y: G.y + d.jy * 0.6 + bendY(d.x, d.z), z: d.z, yaw: d.heading, scale: 2.0 });
      { /* owner: Bluena must be SEEN following: placed left-behind-above the rider in the CAMERA's frame (not the Moon's follow offset), sized by the camera distance so it reads from the sky view and the race view */ const camD = camera.position.distanceTo(v3.set(d.x, G.y, d.z)); const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const back = new THREE.Vector3(camera.position.x - d.x, 0, camera.position.z - d.z).normalize(); const k = Math.min(2.2, Math.max(1, camD / 17)); const tgt = new THREE.Vector3(d.x, G.y + d.jy * 0.6 + bendY(d.x, d.z) + 1.5 * k, d.z).addScaledVector(right, -1.1 * k).addScaledVector(back, 1.0 * k); if (!G.bl) G.bl = tgt.clone(); G.bl.lerp(tgt, 1 - Math.exp(-5 * dt)); bluena.group.position.copy(G.bl); bluena.group.scale.setScalar(Math.min(6.5, Math.max(2.0, camD / 8))); } bluenaScreen = (() => { const c = bluena.centre(); const v = new THREE.Vector3(c.x, c.y, c.z).project(camera); const r = el.getBoundingClientRect(); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height } : null; })();
      xp?.after(dt, { pos: camera.position }); /* SATURN EXPLORE hook 3/5: cutscenes override the trike / camera / Bluena */
      placeVoice();
      { ring.update(SH.p, camera, G.time, G.reduced); const cur = SH.cur; const playing = !!cur && SH.p.phase !== 'off';
        if (showEl.current) { if (playing && cur) { const op = ring.posOf(SH.p, cur.k); const q = new THREE.Vector3(op.x, op.y + 2.1, op.z).project(camera); const r = el.getBoundingClientRect(); const bw = showEl.current.offsetWidth || 300, bh = showEl.current.offsetHeight || 80; const x = Math.max(8, Math.min(r.width - bw - 8, (q.x * 0.5 + 0.5) * r.width - bw / 2)), y = Math.max(8, (-q.y * 0.5 + 0.5) * r.height - bh); showEl.current.style.transform = `translate(${x}px,${y}px)`; showEl.current.style.opacity = String(Math.min(1, cur.t / 0.4)); const bar = showEl.current.querySelector('[data-testid="show-bar"]') as HTMLElement | null; if (bar) bar.style.width = `${Math.min(100, (cur.t / Math.max(0.1, cur.orb.durationSec)) * 100)}%`; const f = showFace.current; if (f && cur) { const fg = f.getContext('2d')!; fg.clearRect(0, 0, 128, 128); fg.drawImage(ring.iconOf(cur.k), 0, 0); } } else showEl.current.style.opacity = '0'; }
        const key = JSON.stringify([SH.on, Math.round(SH.w * 20), SH.p.phase, cur?.orb.workId ?? null, SH.empty, SH.toast?.text ?? null]); if (key !== SH.lastKey) { SH.lastKey = key; setShowUi({ on: SH.on || SH.p.phase !== 'off', w: SH.w, phase: SH.p.phase, text: SH.text, genre: cur?.orb.genre ?? null, label: cur ? dateLabel(cur.orb.postedAt) : '', empty: SH.empty && SH.on, loading: false, toast: SH.toast?.text ?? null, cur: !!cur }); } }
      furn.group.visible = out.t < 0.6; /* the member's furniture is sand-side decoration: hidden in the race view */ world.update(G.time, camera, { laneCur: d.laneCur, onPlate, plate, t: out.t, focus: (() => { const qf = p.manual ? (window as unknown as { __satCam?: number[] }).__satCam : undefined; return qf ? { x: qf[3], z: qf[5] } : { x: out.look.x, z: out.look.z }; })() }); orbs.update(plan, G.time);
      if (G.toast && G.time > G.toast.until) G.toast = null;
      icon();
      G.uiAt += dt; if (G.uiAt > 0.08 || ev.picked) { G.uiAt = 0; pushUi(ev.dry); }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now();
    const probe = createProbe(); let okSent = false;
    const loop = (now: number) => { raf = requestAnimationFrame(loop); const raw = (now - prev) / 1000; const dt = Math.min(0.05, Math.max(0, raw)); prev = now; if (!okSent) { okSent = true; reportGlOk('saturn'); } if (!G.houseSheet && pushFrame(probe, raw) === 'down') { const lo = lowerTier(tx.tier); if (lo) { tx.setTier(lo); rememberTier(lo); renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), DPR_CAP[lo])); window.dispatchEvent(new CustomEvent('obolo:saturn-tier', { detail: { tier: lo } })); } } /* slow frames: step the quality tier down (never up on its own) */ if (G.houseSheet) return; /* inside the house: the outdoor scene rests */ tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    // ---- input: tap the left / right third of the lower half or swipe = lane; hold = coast; tap an orb = jump-assist; in the sky view tap a record ----
    let down: { x: number; y: number } | null = null; let holdTimer = 0;
    const rect = () => el.getBoundingClientRect();
    const groundAt = (cx: number, cy: number) => { const r = rect(); const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); const t = -rc.ray.origin.y / rc.ray.direction.y; return t > 0 ? { x: rc.ray.origin.x + rc.ray.direction.x * t, z: rc.ray.origin.z + rc.ray.direction.z * t } : null; };
    let ignoreUp = false;
    const onDown = (e: PointerEvent) => { unlock(); if ((e.target as HTMLElement).closest('[data-ui]')) return; if (SH.on) { standUp(); ignoreUp = true; return; } /* any tap stands up */ down = { x: e.clientX, y: e.clientY }; window.clearTimeout(holdTimer); holdTimer = window.setTimeout(() => { if (down && G.drive.mode === 'plate') G.hold = true; }, 300); };
    const onMove = (e: PointerEvent) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) { window.clearTimeout(holdTimer); G.hold = false; moved = true; } }; let moved = false;
    const onUp = (e: PointerEvent) => {
      if (ignoreUp) { ignoreUp = false; down = null; return; }
      window.clearTimeout(holdTimer); const wasHold = G.hold && !moved; G.hold = false; const wasMoved = moved; moved = false; void wasMoved; if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null; if (wasHold || G.sheet) return; const r = rect();
      if (bluenaScreen && Math.hypot(e.clientX - r.left - bluenaScreen.x, e.clientY - r.top - bluenaScreen.y) < BLUENA_PICK_PX * 1.6 && Math.hypot(dx, dy) < 12) { if (G.followers) openBluena(); return; }
      if (pickSeat(e.clientX, e.clientY) && Math.hypot(dx, dy) < 12 && G.drive.mode !== 'plate') { press('sit'); return; }
      if (swipeJump(dx, dy)) { jump(G.drive, G.reduced); return; }
      const sw = swipeLaneStep(dx, dy); if (sw) { nudgeLane(G.drive, sw); return; } if (Math.hypot(dx, dy) > 12 || voice.phase !== 'closed') return;
      if (G.drive.mode === 'plate' && !G.drive.leaving) { const hit = orbs.pick(camera, e.clientX - r.left, e.clientY - r.top, r.width, r.height, 44); if (hit) { setLane(G.drive, hit.lane as -1 | 0 | 1); return; } nudgeLane(G.drive, tapLaneStep(e.clientX - r.left, e.clientY - r.top, r.width, r.height)); return; }
      const gp = groundAt(e.clientX, e.clientY); if (!gp) return; for (const q of OSHI_PLATES) if (Math.hypot(gp.x - q.cx, gp.z - q.cz) < q.R + 4) { G.sheet = q.genre; pushUi(false); return; } { const bh = bridgeAt(gp.x, gp.z, 0.6); if (Math.hypot(gp.x, gp.z) < 7.5 || bh?.b.plate.id === 'my') { driveToHouse(G.drive); return; } } if (Math.hypot(gp.x, gp.z) < MY_PLATE.R + 3) driveTo(G.drive, MY_PLATE);
    };
    const onCancel = () => { down = null; G.hold = false; };
    const noScroll = (e: TouchEvent) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }; el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel);
    const press = (k: string, a?: unknown) => {
      if (k === 'sit') { G.sheet = null; G.houseSheet = false; if (G.drive.at === 'seat' && G.drive.mode === 'parked') { G.drive.at = null; G.atSeen = true; sitDown(); } else driveToSeat(G.drive); } else if (k === 'stand') standUp(); else if (k === 'showCollect') { const c = SH.cur; if (c && !c.collected) { c.collected = true; void p.source.collect(c.orb.workId).then((r) => { SH.toast = { text: r.collected || r.already ? T.done : r.reason === 'BAG_FULL' ? T.full : T.fail, until: G.time + 2.2 }; }).catch(() => { SH.toast = { text: T.fail, until: G.time + 2.2 }; }); } } else if (k === 'run') { G.sheet = null; G.houseSheet = false; const here = G.drive.at ? ALL_PLATES.find((q) => q.id === G.drive.at) : null; /* parked at a favourite record's door: はしる races ON that record */ driveTo(G.drive, here ?? MY_PLATE); } else if (k === 'door') { const q = ALL_PLATES.find((x) => x.genre === (a as string)); if (q) { G.sheet = null; G.houseSheet = false; driveToDoor(G.drive, q); } } else if (k === 'house') { G.sheet = null; G.houseSheet = false; driveToHouse(G.drive); } else if (k === 'closeHouse') { G.houseSheet = false; } else if (k === 'leave') leave(G.drive); else if (k === 'collect') { if (tapCollect(voice)) runFx(); } else if (k === 'skip') { skipVoice(voice); runFx(); }
      else if (k === 'closeSheet') G.sheet = null; else if (k === 'goOshi') { const q = byId('oshi-' + (a as string)); if (q) { G.sheet = null; driveTo(G.drive, q); } }
      else if (k === 'reduced') G.reduced = !!a; else if (k === 'oshi') { const g = a as GenreId; const next = G.oshi.includes(g) ? G.oshi.filter((x) => x !== g) : [...G.oshi, g]; G.oshi = next; setOshi(next); void p.source.putOshi(next).then((r) => { G.oshi = r; setOshi(r); }).catch(() => undefined); }
      pushUi(false);
    };
    api.current = { press, icon: () => { icon(); placeVoice(); } };
    const w = window as unknown as { __saturn?: SaturnApi };
    if (p.manual) (w as unknown as { __saturnScene?: THREE.Scene }).__saturnScene = world.scene; if (p.manual && new URLSearchParams(window.location.search).get('view') === 'top') (w as unknown as { __satCam?: number[] }).__satCam = [0, 150, 0.5, 0, 0, 0]; /* QA: ?view=top shows the whole ring of records from above */ /* QA only: the scene for geometry probes in the harness */ if (p.manual) (w as unknown as { __saturnCamera?: THREE.Camera }).__saturnCamera = camera;
    w.__saturn = {
      step(sec, hz = 60) { if (G.houseSheet) return; const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); pushUi(false); },
      state: () => ({ mode: G.drive.mode, plateId: G.drive.plateId, theta: G.drive.theta, r: G.drive.r, speed: G.drive.speed, jy: G.drive.jy, pickedAir: plan.picked?.po.air ?? null, air: (() => { const r = plan.rows.find((x) => x.orbs.some((o) => o.air && o.state === 'idle')); if (!r || !plan.plate) return null; const o = r.orbs.find((q) => q.air)!; const a = Math.atan2(Math.sin(r.alpha - G.drive.theta), Math.cos(r.alpha - G.drive.theta)); return { d: a * plan.plate.rMid, lane: o.lane }; })(), yawRate: G.drive.yawRate, lane: G.drive.lane, laneCur: G.drive.laneCur, x: G.drive.x, z: G.drive.z, heading: G.drive.heading, camT: G.lastOut?.t ?? 0, camY: G.lastOut?.pos.y ?? 0, camX: G.lastOut?.pos.x ?? 0, camZ: G.lastOut?.pos.z ?? 0, lookX: G.lastOut?.look.x ?? 0, lookZ: G.lastOut?.look.z ?? 0, camYaw: G.cam.yaw, fov: G.lastOut?.fov ?? 0, roll: G.lastOut?.roll ?? 0, veil: G.lastOut?.veil ?? 0, phase: voice.phase, orb: voice.orb?.workId ?? null, elapsed: voice.elapsed, duration: voice.duration, canCollect: canCollect(voice), result: voice.result, rows: plan.rows.length, queue: plan.queue.length, feedDone: G.feedDone, toast: G.toast?.text ?? null, reduced: G.reduced, oshi: G.oshi, time: G.time, riderReady: !!tr.rider, ty: tr.root.position.y, furniture: furn.theme(), at: G.drive.at, houseSheet: G.houseSheet, bluena: true, bluenaScreen, trike: tr.kind(), house: world.glb(), icons: orbs.stats(), sheet: G.sheet }),
      run: () => press('run'), sit: () => press('sit'), stand: () => press('stand'), show: () => ({ on: SH.on, w: SH.w, phase: SH.p.phase, arm: SH.p.arm, omega: SH.p.omega, phi: SH.p.phi, playing: SH.cur ? { k: SH.cur.k, id: SH.cur.orb.workId, t: SH.cur.t, text: SH.text, genre: SH.cur.orb.genre } : null, played: SH.p.played, assigned: SH.p.assigned, pending: SH.p.pending.length, empty: SH.empty, loops: SH.loops, slots: SH.p.slots.map((q) => ({ state: q.state, alpha: q.alpha })), armYaw: world.armPivot.rotation.y, armPitch: world.armPivot.rotation.x, plateRot: myPlate ? myPlate.rotation.y : 0 }), house: () => press('house'), door: (g) => press('door', g), leave: () => press('leave'), lane: (d) => { nudgeLane(G.drive, d); }, jump: () => jump(G.drive, G.reduced), setLaneTo: (u) => setLane(G.drive, u), hold: (b) => { G.hold = b; }, tapCard: () => press('collect'), skip: () => press('skip'), openSheet: (g) => { G.sheet = g; pushUi(false); }, goOshi: (g) => press('goOshi', g), setReduced: (b) => press('reduced', b),
      stats: () => ({ groups: (() => { const g: Record<string, { meshes: number; tris: number }> = {}; world.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) { let vis = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return; const ge = m.geometry; const n = ((ge.index ? ge.index.count : ge.attributes.position.count) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); const k = groupOf(m.name || m.type); (g[k] ??= { meshes: 0, tris: 0 }).meshes++; g[k].tris += Math.round(n); } }); return g; })(), texMB: Math.round(tx.memMB() * 10) / 10, tier: tx.tier, top: (() => { const l: [string, number][] = []; world.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3; l.push([m.name || m.type, Math.round(n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1))]); } }); return l.sort((a, b) => b[1] - a[1]).slice(0, 12); })(), ...stats, orbs: orbs.stats(), draws: renderer.info.render.calls, tris: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr }),
      log: () => (p.source as unknown as { log?: unknown }).log ?? null,
      flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    if (xp) Object.assign(w.__saturn, { takeoff: () => xp.takeoff(), land: (id?: 'left' | 'centre' | 'right') => xp.land(id), explore: () => xp.state() }); /* SATURN EXPLORE hook 5/5 */
    return () => { disposed = true; cancelAnimationFrame(raf); window.clearTimeout(holdTimer); stopShowAudio(); tx.dispose(); seatPiece.dispose(); ring.dispose(); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel); stopAudio(); xp?.dispose(); furn.dispose(); bluena.dispose(); tr.dispose(); orbs.dispose(); world.dispose(); renderer.dispose(); renderer.forceContextLoss(); cv.remove(); delete w.__saturn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { api.current?.icon(); }, [ui.orb?.workId, ui.phase]);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const oshiRoomOpen = roomMode === 'painted' && !!ui.at && ui.at.startsWith('oshi-') && !!ui.sheet; /* pattern B at a favourite record: its cottage opens the smaller painted room */
  const g = ui.sheet ? genreOf(ui.sheet) : null; const orb = ui.orb; const mem = orb?.author.avatarSpec ? MEMBER_COLORS[orb.author.avatarSpec.colour].hex : '#d7c8ee'; const og = orb ? genreOf(orb.genre) : null;
  const btn = 'pointer-events-auto select-none rounded-full px-6 py-3 min-h-[46px] text-[17px] font-bold tracking-[0.06em] shadow-[0_6px_18px_rgba(90,60,120,0.22)] active:scale-95 transition-[transform,box-shadow] duration-150';
  const pill = { background: 'linear-gradient(180deg, rgba(255,252,242,0.96), rgba(255,244,222,0.94))', color: '#6a5384', border: '2px solid #e8d3a0', boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.85), 0 5px 14px rgba(120,80,130,0.16)', backdropFilter: 'blur(6px)' } as const;
  return (
    <div ref={host} data-testid="saturn-play" className="relative h-full w-full overflow-hidden" style={{ touchAction: 'none', background: '#f6d6bf', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: '#fff4e0', opacity: ui.veil }} aria-hidden />
      {p.onExit && <button data-ui className={`${btn} absolute left-3 !px-4 !py-2 text-[15px]`} style={{ ...pill, top: 'max(12px, env(safe-area-inset-top))' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      <div className="pointer-events-none absolute right-3 flex gap-2" style={{ top: 'max(12px, env(safe-area-inset-top))' }}>
        {!ui.onPlate && <button data-ui data-testid="calm" className={`${btn} !px-4 !py-2 !text-[14px]`} style={{ ...pill, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}{ui.reduced ? ' ✓' : ''}</button>}
        </div>
      {ui.onPlate && ui.phase === 'closed' && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'max(24px, env(safe-area-inset-bottom))' }}><button data-ui data-testid="leave" className={`${btn} !px-6 !py-2 !text-[15px]`} style={pill} onClick={() => P('leave')}>{T.leave}</button></div>}
      {ui.closed && <div className="absolute inset-x-6 top-1/3 rounded-3xl p-5 text-center text-[16px]" style={pill} data-testid="closed">{T.closed}</div>}
      {!ui.onPlate && ui.mode !== 'roam' && !ui.sheet && !ui.closed && !ui.houseSheet && !['sit', 'down', 'run'].includes(showUi.phase) && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'max(28px, env(safe-area-inset-bottom))' }}><div className="flex gap-3"><button data-ui data-testid="run" className={btn} style={{ background: '#f4a6c0', color: '#fff', border: '3px solid #fff4e0' }} onClick={() => P('run')}>{T.run}</button><button data-ui data-testid="house" className={btn} style={pill} onClick={() => P('house')}>{T.house}</button><button data-ui data-testid="sit" className={btn} style={pill} onClick={() => P('sit')}>{T.sit}</button></div></div>}
      {ui.hint && ui.onPlate && ui.phase === 'closed' && <div className="pointer-events-none absolute inset-x-0 flex justify-between px-6 text-[34px]" style={{ bottom: '16%', color: 'rgba(255,248,230,0.75)', textShadow: '0 2px 8px rgba(90,60,120,0.4)' }} aria-hidden><span>‹</span><span>›</span></div>}
      {ui.dry && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: '18%' }}><div className="rounded-2xl px-5 py-2 text-[15px]" style={pill} data-testid="dry">{T.dry}</div></div>}
      {orb && ui.phase !== 'closed' && (
        <div ref={voiceEl} data-ui data-testid="voice-card" style={{ position: 'absolute', left: 0, top: 0, opacity: ui.alpha, willChange: 'transform', pointerEvents: 'auto', touchAction: 'none' }}
          onPointerDown={(e) => { const t = e.currentTarget as HTMLElement; t.dataset.sx = String(e.clientX); t.dataset.sy = String(e.clientY); }}
          onPointerUp={(e) => { const t = e.currentTarget as HTMLElement; const dx = e.clientX - Number(t.dataset.sx ?? e.clientX), dy = e.clientY - Number(t.dataset.sy ?? e.clientY); if (Math.abs(dx) > 50 || Math.abs(dy) > 50) P('skip'); else P('collect'); }}>
          {/* a round face above the bike, speaking (a gentle pulse + bob, no glow), the voice's text beside it (always) */}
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
      {g && !oshiRoomOpen && (
        <div data-ui data-testid="genre-sheet" className="absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
          <div className="w-[344px] max-w-[94vw] rounded-[28px] p-4" style={{ background: 'rgba(255,250,236,0.97)', border: `3px solid ${g.hex}`, color: '#6a5384', boxShadow: '0 10px 28px rgba(90,60,120,0.3)' }}>
            <div className="flex items-center justify-between"><span className="text-[19px] font-bold">{g.label}</span><button className="px-2 text-[20px]" onClick={() => P('closeSheet')} aria-label="とじる">×</button></div>
            <div className="mt-3 flex gap-2">
              <button data-testid="oshi-toggle" aria-pressed={oshi.includes(ui.sheet!)} className={`${btn} flex-1 !px-3 !py-2 !text-[15px]`} style={oshi.includes(ui.sheet!) ? { background: g.hex, color: '#5a4570', border: '2px solid #fff' } : pill} onClick={() => P('oshi', ui.sheet)}>{oshi.includes(ui.sheet!) ? T.unfollow : T.follow}</button>
              <button data-testid="go-oshi" className={`${btn} flex-1 !px-3 !py-2 !text-[15px]`} style={{ background: '#f4a6c0', color: '#fff', border: '2px solid #fff4e0' }} onClick={() => P('goOshi', ui.sheet)}>{T.go}</button>
              <button data-testid="door-oshi" className={`${btn} !px-4 !py-2 !text-[15px]`} style={pill} onClick={() => P('door', ui.sheet)}>{T.house}</button>
            </div>
          </div>
        </div>)}
      <div ref={showEl} data-ui data-testid="show-bubble" onClick={() => P('showCollect')} style={{ position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: showUi.cur ? 'auto' : 'none', willChange: 'transform', maxWidth: 330, display: showUi.cur ? 'block' : 'none', touchAction: 'none' }}>
        {showUi.cur && (
          <div className="flex items-center gap-2">
            <div className="shrink-0 rounded-full p-[3px]" style={{ background: 'radial-gradient(circle at 35% 30%, #fff, #e8d3a066 75%)', border: `3px solid ${genreOf(showUi.genre ?? '')?.hex ?? '#e8d3a0'}`, width: 62, height: 62 }}><canvas ref={(c) => { showFace.current = c; faceDraw.current?.(); }} width={128} height={128} style={{ width: 50, height: 50, display: 'block' }} /></div>
            <div className="min-w-0 rounded-2xl px-3 py-2" style={{ background: 'rgba(255,250,236,0.95)', border: '2px solid #e8d3a0', color: '#6a5384', boxShadow: '0 4px 14px rgba(90,60,120,0.22)' }}>
              <div className="flex items-center gap-2 text-[12px]"><span className="shrink-0 rounded-full px-2" style={{ background: genreOf(showUi.genre ?? '')?.hex ?? '#eee' }}>{genreOf(showUi.genre ?? '')?.label}</span><span className="opacity-70">{showUi.label}</span></div>
              <div className="mt-1 text-[14px] leading-snug" data-testid="show-text" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{showUi.text}</div>
              <div className="mt-1 flex h-[20px] items-center gap-2"><div className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: '#eadfc6' }}><div data-testid="show-bar" style={{ width: 0, height: '100%', background: '#c9a85a' }} /></div>{showUi.toast && <span data-testid="show-toast" className="text-[12px] font-bold" style={{ color: '#5d8a58' }}>{showUi.toast}</span>}</div>
            </div>
          </div>)}
      </div>
      {showUi.on && ['sit', 'down', 'run'].includes(showUi.phase) && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'max(28px, env(safe-area-inset-bottom))' }}><button data-ui data-testid="stand" className={btn} style={pill} onClick={() => P('stand')}>{T.stand}</button></div>}
      {showUi.on && showUi.empty && <div data-testid="show-empty" className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: '32%' }}><div className="rounded-2xl px-5 py-3 text-[16px] font-bold" style={pill}>{T.showEmpty}</div></div>}
      {showBluena && <BluenaButton shared hideButton />}
      <style>{`@keyframes satspeak { 0%,100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-2px) scale(1.06); } }`}</style>
      {oshiRoomOpen && ui.sheet && <HousePainted source={p.source} manual={p.manual} oshi={ui.sheet} onExit={() => P('closeSheet')} />}
      {ui.houseSheet && roomMode !== 'ride' && <HousePainted source={p.source} manual={p.manual} onExit={() => P('closeHouse')} />}
      {ui.houseSheet && roomMode === 'ride' && <HouseInterior source={p.source} avatar={p.avatar} noRider={p.noRider} manual={p.manual} reducedMotion={ui.reduced} maxDpr={p.maxDpr} onExit={() => P('closeHouse')} />}
    </div>
  );
}
