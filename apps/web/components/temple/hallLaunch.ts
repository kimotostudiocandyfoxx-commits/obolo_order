import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import * as THREE from 'three';
import { getBrushCover, type BrushCover } from '@/components/moon3d/brushCover';
import { createRocketFx, type RocketFx } from '@/components/moon3d/rocketFx';
import type { RocketBuild } from '@/components/moon3d/rocketModel';
import { createLaunchSound, type LaunchSound } from '@/lib/temple/launchSound';
import { HALL_CEIL, HOLD, HOLE_FULL, LAUNCH_AT, LAUNCH_TOTAL, PUFFS, REDUCED_S, RETURN_TOTAL, T_BURST, T_IGNITE, T_TOUCH, launchCamera, launchSample, returnSample, type Cam, type HallLaunchSample } from '@/lib/temple/launch';
import { holeify, type Decorate, type HallBuild } from './hallBuild';

/**
 * THE HALL'S ROCKET LAUNCH, the play (the timeline and the camera are pure: lib/temple/launch.ts, tested). It is the Moon's rocketPlay in the hall: the rocket's own `flight` pose (components/moon3d/rocketModel.ts: lift-off
 * squash, wobble, flame, the hull only, the pad stays), the same painted puffs and trail (rocketFx.ts), the same brush cover and its seam (brushCover.ts, `onComplete` = the Moon's onLaunchComplete). What is new here:
 *  - the GLASS: the roof's painted sky has a jagged hole (hallBuild.ts holeify: one uniform, no geometry); a procedural CRACK picture (a canvas, 512 px: radial cracks with branches and web rings, one dark line and one
 *    white highlight line, no glow) lies just under the roof and grows from the tip at the touch; at the burst the hole opens and 30 SHARDS (one instanced mesh of pastel triangles) fall and scatter; the sky's light comes
 *    in as a soft open cone under the hole (alpha fades to nothing at the floor, like the hall's daylight shafts). Every effect object is hidden (0 draws) unless a launch is playing.
 *  - the hero boards (shrinks into the hull), the camera is the pure launchCamera, controls are locked by the host (`active()`), the sounds are lib/temple/launchSound.ts (synthesised).
 * Abort (unmount, tab hidden) puts everything back at once: the glass whole, the rocket on its dais, the hero visible, the cover gone, the sound faded.
 */
export const COVER_PALETTE = ['#a9d3f2', '#fff3dc', '#c9b8e8', '#f2c9dc', '#8fc0e8', '#ffe9a8'];
const SHARDS = 30;
const GLASS = ['#8cc4ee', '#f0a9c4', '#b9a4e6', '#ffffff', '#9ddccf', '#ffe08a'];
const SILENT: LaunchSound = { start() {}, ignite() {}, touch() {}, burst() {}, stop() {} };
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** the crack picture: one 512 px canvas, a web of radial cracks with branches and rings round the centre (a dark line + a white highlight line beside it) */
export function crackCanvas(): HTMLCanvasElement {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(5), C = S / 2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  type Pt = { x: number; y: number };
  const rays: Pt[][] = [], N = 15;
  const walk = (x: number, y: number, a: number, len: number, w0: number, branch: boolean, out: Pt[] | null) => {
    const pts: Pt[] = [{ x, y }]; let d = 0, w = w0;
    while (d < len) {
      const st = 12 + r() * 12; a += (r() - 0.5) * 0.34; x += Math.cos(a) * st; y += Math.sin(a) * st; d += st; pts.push({ x, y });
      w = Math.max(0.8, w0 * (1 - d / (len * 1.15)));
      if (!branch && r() < 0.3 && d > 30) walk(x, y, a + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), 26 + r() * 46, w * 0.7, true, null);
    }
    for (const pass of [0, 1]) {
      g.beginPath(); g.moveTo(pts[0].x + pass * 0.9, pts[0].y - pass * 0.9);
      pts.forEach((p, i) => i && g.lineTo(p.x + pass * 0.9, p.y - pass * 0.9));
      g.strokeStyle = pass ? 'rgba(255,255,255,0.96)' : 'rgba(78,92,128,0.88)'; g.lineWidth = pass ? Math.max(0.7, w0 * 0.5) : w0; g.stroke();
    }
    if (out) out.push(...pts);
  };
  for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2 + (r() - 0.5) * 0.25, ray: Pt[] = []; walk(C, C, a, 110 + r() * 140, 3.4, false, ray); rays.push(ray); }
  // the web: short jagged links between neighbouring cracks at a few radii
  for (const rad of [46, 92, 148, 204]) {
    for (let k = 0; k < N; k++) {
      if (r() < 0.28) continue;
      const nearest = (ray: Pt[]) => ray.reduce((b, p) => (Math.abs(Math.hypot(p.x - C, p.y - C) - rad) < Math.abs(Math.hypot(b.x - C, b.y - C) - rad) ? p : b), ray[0]);
      const a = nearest(rays[k]), b = nearest(rays[(k + 1) % N]);
      if (Math.abs(Math.hypot(a.x - C, a.y - C) - rad) > 16 || Math.abs(Math.hypot(b.x - C, b.y - C) - rad) > 16) continue;
      const mx = (a.x + b.x) / 2 + (r() - 0.5) * 12, my = (a.y + b.y) / 2 + (r() - 0.5) * 12;
      for (const pass of [0, 1]) { g.beginPath(); g.moveTo(a.x + pass * 0.8, a.y - pass * 0.8); g.lineTo(mx + pass * 0.8, my - pass * 0.8); g.lineTo(b.x + pass * 0.8, b.y - pass * 0.8); g.strokeStyle = pass ? 'rgba(255,255,255,0.9)' : 'rgba(78,92,128,0.8)'; g.lineWidth = pass ? 0.9 : 1.8; g.stroke(); }
    }
  }
  // a few pale glass flakes between the cracks (flat, low alpha)
  g.fillStyle = 'rgba(255,255,255,0.14)';
  for (let k = 0; k < 18; k++) { const a = r() * 6.28, d = 30 + r() * 190, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60); g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60); g.closePath(); g.fill(); }
  return c;
}

export type HallLaunchCtx = {
  scene: THREE.Scene; cam: THREE.PerspectiveCamera; decorate: Decorate; hall: HallBuild;
  /** the hero's root (shrinks into the hull while boarding; hidden while it flies) */
  player: THREE.Object3D;
  reduced: boolean;
  /** where the hero stands now (the boarding starts from here) */
  hero: () => { x: number; z: number };
  /** the hero is already inside the rocket (it walked in through the back door, components/temple/hallDoor.ts): the launch does not draw or move it */
  heroInside?: () => boolean;
  /** the seam (the Moon's onLaunchComplete): true = the host takes over (the chooser opens under the cover; the world waits for `restore`), anything else = the hall uncovers with the same strokes */
  onComplete?: () => boolean | void;
  /** the launch starts / ends (the host locks its buttons) */
  onState?: (active: boolean) => void;
};
type Run = { t: number; phase: 'run' | 'away' | 'return'; hold: number; puffs: number; trailT: number; ignited: boolean; touched: boolean; burst: boolean; sent: boolean; ret: boolean; paused: boolean; gap: number; tip0: number; base: Cam; sound: LaunchSound };

export function createHallLaunch(c: HallLaunchCtx) {
  const R = LAUNCH_AT;
  const decorate = c.decorate;
  const uHole = c.hall.hole;
  // ---- the effect objects (all hidden = 0 draws unless a launch is playing) ----
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  const crackTex = keep(new THREE.CanvasTexture(crackCanvas())); crackTex.colorSpace = THREE.SRGBColorSpace;
  const crackGeo = keep(new THREE.PlaneGeometry(9.2, 9.2)); crackGeo.rotateX(Math.PI / 2);
  // the crack lives in its own space (centred on the hole, in a pivot that scales it up from the tip): its hole test uses its own uniform, centre 0,0, radius divided by the pivot's scale
  const crackHole = new THREE.Uniform(new THREE.Vector4(0, 0, 0, 0));
  const crackMat = keep(holeify(decorate(new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'tcrack'), crackHole));
  const crack = new THREE.Mesh(crackGeo, crackMat); crack.frustumCulled = false; crack.renderOrder = 2; crack.visible = false;
  const crackPivot = new THREE.Group(); crackPivot.position.set(R.x, HALL_CEIL - 0.012, R.z); crackPivot.add(crack); c.scene.add(crackPivot);
  const shardGeo = keep(new THREE.BufferGeometry()); shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, -0.45, -0.3, 0, 0.4, -0.35, 0], 3));
  const shardMat = keep(decorate(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 'tshard'));
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS); shards.frustumCulled = false; shards.visible = false; c.scene.add(shards);
  type Sh = { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; ax: number; ay: number; az: number; w: number; r0: number };
  const shardList: Sh[] = (() => {
    const r = rng(23), out: Sh[] = [];
    for (let i = 0; i < SHARDS; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * HOLE_FULL * 0.95, up = r() < 0.4, v = 1.2 + r() * 3.6;
      out.push({ x: R.x + Math.cos(a) * d, y: HALL_CEIL - 0.05, z: R.z + Math.sin(a) * d, vx: Math.cos(a) * v * (up ? 1.4 : 1), vy: up ? 5 + r() * 7 : -0.5 + r() * 2.4, vz: Math.sin(a) * v * (up ? 1.4 : 1), s: 0.55 + r() * 0.8, ax: r() - 0.5, ay: r() - 0.5, az: r() - 0.5, w: 3 + r() * 6, r0: r() * 6.28 });
      shards.setColorAt(i, new THREE.Color(GLASS[i % GLASS.length]));
    }
    return out;
  })();
  const SHARD_G = 11;
  const lightGeo = keep(new THREE.CylinderGeometry(HOLE_FULL * 0.85, HOLE_FULL * 1.7, HALL_CEIL, 22, 1, true));
  { const p = lightGeo.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + HALL_CEIL / 2) / HALL_CEIL; col.set([1, 0.985, 0.9, Math.max(0, k) ** 1.6 * 0.55], i * 4); } lightGeo.setAttribute('color', new THREE.BufferAttribute(col, 4)); lightGeo.translate(R.x, HALL_CEIL / 2, R.z); }
  const lightMat = keep(decorate(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.FrontSide, opacity: 0 }), 'tskylight'));
  const light = new THREE.Mesh(lightGeo, lightMat); light.frustumCulled = false; light.renderOrder = 2; light.visible = false; c.scene.add(light);
  let fx: RocketFx | null = null;
  const getFx = () => (fx ??= createRocketFx(c.scene, (m, k) => decorate(m, k)));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  let run: Run | null = null;
  let brush: BrushCover | null = null;
  const cover = (k: number) => { brush ??= getBrushCover({ reduced: c.reduced }); if (!brush) return; if (k > 0) brush.setPalette(COVER_PALETTE); brush.set(k); };
  const skyMat = (c.hall.sky as THREE.Mesh).material as THREE.MeshBasicMaterial;
  const rocketOf = (): RocketBuild | null => c.hall.rocketBuild();

  const hideFx = () => { crackHole.value.z = 0; crack.visible = false; crackMat.opacity = 0; shards.visible = false; light.visible = false; lightMat.opacity = 0; uHole.value.z = 0; fx?.clear(); };
  /** put everything back as it was (the glass whole, the rocket on its dais, the hero in view) */
  const reset = () => {
    hideFx();
    rocketOf()?.flight.reset(); skyMat.color.setRGB(1, 1, 1);
    c.player.visible = true; c.player.scale.setScalar(1);
  };
  const end = () => { const was = !!run; run?.sound.stop(); run = null; if (was) c.onState?.(false); };

  /** one step of the play (dt seconds); also how `at(t)` scrubs */
  function step(dt: number) {
    const L = run; if (!L) return;
    if (L.phase === 'away') return;
    if (L.phase === 'return') {
      L.hold += dt; const rs = returnSample(L.hold);
      cover(rs.cover);
      if (rs.back && !L.ret) { L.ret = true; reset(); }
      if (L.hold >= RETURN_TOTAL) { cover(0); end(); }
      return;
    }
    if (!L.paused) L.t += dt;
    const s = launchSample(L.t, L.gap, c.reduced);
    cover(s.cover);
    if (!c.reduced) pose(L, s, dt);
    if (L.t >= (c.reduced ? REDUCED_S : LAUNCH_TOTAL) && !L.sent && !L.paused) {
      L.sent = true;
      const handed = c.onComplete?.() === true;
      if (handed) { L.phase = 'away'; cover(1); } else { L.phase = 'return'; L.hold = 0; L.ret = false; cover(1); }
    }
  }
  function pose(L: Run, s: HallLaunchSample, dt: number) {
    const rk = rocketOf(), baseY = c.hall.rocketBaseY();
    // the hero goes aboard
    const inside = !!c.heroInside?.();
    c.player.visible = !inside && s.board < 1;
    if (!inside && s.board > 0 && s.board < 1) { const h = c.hero(); c.player.position.x = h.x + (R.x - h.x) * s.board * 0.9; c.player.position.z = h.z + (R.z + 1.2 - h.z) * s.board * 0.9; c.player.scale.setScalar(Math.max(0.05, 1 - s.board)); }
    // the puffs round the base, as the Moon's
    const F = getFx();
    while (L.puffs < PUFFS.length && L.t >= PUFFS[L.puffs]) { F.burst(R.x, baseY + 0.1, R.z, 2.6, L.puffs >= 3); L.puffs++; }
    // the rocket
    rk?.flight.set({ offset: { x: 0, y: s.rise, z: 0 }, dir: null, squash: s.squash, wobble: s.wobble, flame: s.flame, t: L.t, size: 1 });
    if (s.rise > 0.4 && s.rise < 60 && L.t < T_BURST + 0.7) { L.trailT += dt; if (L.trailT > 0.1) { L.trailT = 0; F.trail(R.x, baseY + s.rise - 0.6, R.z, 0.55); } }
    // events: the sounds
    if (!L.ignited && L.t >= T_IGNITE) { L.ignited = true; L.sound.ignite(); }
    if (!L.touched && L.t >= T_TOUCH) { L.touched = true; L.sound.touch(); }
    if (!L.burst && L.t >= T_BURST) { L.burst = true; L.sound.burst(); const top = HALL_CEIL - 0.1; F.burst(R.x, top - 0.6, R.z, 3.4, true); }
    // the glass
    uHole.value.z = s.hole;
    { const k = 0.45 + 0.55 * s.crack; crack.visible = s.crack > 0; crackMat.opacity = Math.min(1, s.crack * 3); crackPivot.scale.setScalar(k); crackHole.value.z = s.hole / k; }
    shards.visible = s.burstT > 0;
    if (s.burstT > 0) {
      const t = s.burstT;
      for (let i = 0; i < SHARDS; i++) {
        const h = shardList[i]; let y = h.y + h.vy * t - 0.5 * SHARD_G * t * t; const x = h.x + h.vx * t, z = h.z + h.vz * t;
        const landed = y <= 0.06; if (landed) y = 0.06;
        const spin = landed ? 0 : t * h.w;
        const grow = Math.min(1, t / 0.08), s2 = h.s * grow * (y > HALL_CEIL + 30 ? 0 : 1);
        q.setFromEuler(e.set(landed ? -Math.PI / 2 + h.ax * 0.3 : h.ax * spin + h.r0, landed ? h.r0 : h.ay * spin, landed ? 0 : h.az * spin));
        shards.setMatrixAt(i, m4.compose(ps.set(x, y, z), q, sc.set(s2, s2, s2)));
      }
      shards.instanceMatrix.needsUpdate = true; if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
    }
    light.visible = s.light > 0.01; lightMat.opacity = s.light;
    // the sky's light: the sky outside is brightened (colour above 1 on the sky dome: whiter, warmer; no glow, no extra draw)
    skyMat.color.setRGB(1 + 0.5 * s.light, 1 + 0.42 * s.light, 1 + 0.2 * s.light);
    F.update(dt, c.cam);
  }

  const api = {
    /** the launch is playing (or waiting for the host after the hand-over): the host locks the buttons and the world locks the walking */
    active: () => !!run,
    /** the rocket's model is in, so a launch can play */
    ready: () => !!rocketOf() && c.hall.rocketTip() !== null,
    start(camNow: Cam, silent = false): boolean {
      if (run) return false;
      const tip = c.hall.rocketTip();
      if (tip === null) return false;
      const gap = Math.min(9, Math.max(2.5, HALL_CEIL - tip));
      run = { t: 0, phase: 'run', hold: 0, puffs: 0, trailT: 0, ignited: false, touched: false, burst: false, sent: false, ret: false, paused: false, gap, tip0: tip, base: { pos: { ...camNow.pos }, look: { ...camNow.look } }, sound: silent ? SILENT : createLaunchSound(c.reduced) };
      run.sound.start();
      c.onState?.(true);
      return true;
    },
    /** the frame step (the world calls it every frame while active) */
    frame: (dt: number) => step(dt * ROCKET_SPEED), // the live clock at the shared rocket pace (at(t) scrubs unchanged)
    /** the camera for this frame: the pure launch camera over the walking camera captured at the press (returns null when no launch is playing) */
    camera(): Cam | null {
      const L = run; if (!L || c.reduced) return null;
      return launchCamera(launchSample(L.t, L.gap, false), L.t, L.base, L.tip0, false);
    },
    /** where the bend of the floor is centred during the launch (the dais) */
    focus: (): { x: number; z: number } | null => (run && !c.reduced ? { x: R.x, z: R.z + 2 } : null),
    /** the planet chooser (or whatever took the hand-over) is done: everything back (the glass whole, the rocket on its dais), the launch is over. The host drives the cover. */
    restore() { reset(); end(); },
    /** tab hidden / unmount / any abort: back at once, the cover gone, the sound faded */
    abort() { if (!run) return; reset(); cover(0); end(); },
    /** test / still: replay from the press to `t` seconds in 1/60 s steps (deterministic), then hold there */
    at(t: number, camNow: Cam) {
      if (run) { reset(); end(); }
      if (!api.start(camNow, true)) return false;
      let n = Math.round(t * 60);
      while (n-- > 0) step(1 / 60);
      if (run) (run as Run).paused = true;
      return true;
    },
    state: () => (run ? { phase: run.phase, t: +run.t.toFixed(2), gap: +run.gap.toFixed(2), paused: run.paused } : null),
    /** compile the effect objects' programs ahead (the launch's first frame must not stall): show them for one `renderer.compile`, then hide */
    warm(on: boolean) {
      crack.visible = shards.visible = light.visible = on;
      const F = getFx(); if (on) F.burst(R.x, 1, R.z, 1, true); else F.clear();
      const rk = rocketOf(); if (rk) { if (on) rk.flight.set({ offset: { x: 0, y: 1, z: 0 }, dir: null, squash: 0, wobble: 0, flame: 1, t: 0, size: 1 }); else rk.flight.reset(); }
      if (on) { for (let i = 0; i < SHARDS; i++) shards.setMatrixAt(i, m4.makeScale(0.001, 0.001, 0.001)); shards.instanceMatrix.needsUpdate = true; F.update(0.001, c.cam); }
    },
    dispose() {
      if (run && run.phase !== 'away') cover(0);
      end(); reset();
      for (const o of [crack, shards, light, crackPivot]) o.removeFromParent();
      fx?.dispose(); fx = null; for (const d of disposables) d.dispose();
    },
  };
  // a hidden tab aborts a playing launch
  const onHide = () => { if (document.hidden) api.abort(); };
  document.addEventListener('visibilitychange', onHide);
  const dispose0 = api.dispose;
  api.dispose = () => { document.removeEventListener('visibilitychange', onHide); dispose0(); };
  void HOLD;
  return api;
}
export type HallLaunch = ReturnType<typeof createHallLaunch>;
