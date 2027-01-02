// SATURN EXPLORE, phase P2: everything the HOME scene needs for the take-off, in ONE new file so SaturnPlay.tsx only gets a few guarded hook lines (see the report): the cliff at My Saturn's edge (rails + a sea of clouds, no falling), the THREE permanent
// take-off ramps (record-road ramps jutting out of the cliff, centre / left / right), the とびたつ button (drives to the nearest ramp), the take-off and landing cutscenes (wings sprout / fold, the veil) and a soft stop at the cliff.
// All procedural (canvas + merged vertex-coloured geometry), cost 0. Hidden / not created unless the host passes `explore`.
import { cue } from '@/lib/saturnplay/cue';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, bend, bendY } from '@/components/meadow/look';
import type { DriveState } from '@/lib/saturnplay/drive';
import { routeAround } from '@/lib/saturnplay/drive';
import { CLIFF, LANDING, RAMP, RAMPS, TAKEOFF, clampToCliff, landingAt, nearestRamp, rampWorld, rampY, takeoffAt, type CutPose, type RampSpec } from '@/lib/saturnplay/explore/takeoff';
import { createWings, flightPose, setWings, stepWings, type WingState } from '@/lib/saturnplay/explore/wings';
import { createWingsMesh } from './wingsMesh';
import { roadTexture } from './courseWorld';
import type { TrikeRider } from './trike';
import { cellRect, type SaturnTextures } from './saturnTextures';

export type AddonPhase = 'idle' | 'toRamp' | 'takeoff' | 'flight' | 'landing';
export type AddonCtx = { /** the shared Tier A textures of the host scene (strata for the cliff wall) */ tx?: SaturnTextures; /** start with the landing cutscene on this ramp (coming back from the sky) */ landing?: 'left' | 'centre' | 'right'; /** start the take-off at once (a friend visit) */ auto?: boolean; scene: THREE.Scene; host: HTMLElement; tr: TrikeRider; drive: DriveState; camera: THREE.PerspectiveCamera; bluena: THREE.Group; reduced: () => boolean; /** the take-off ended: the host mounts the sky (P3); in the lab the flight just hovers */ onTakeoffDone?: () => void; onLanded?: () => void };
const col = (g: THREE.BufferGeometry, hex: THREE.ColorRepresentation) => { const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };

/** a strip along the ramp's own frame: rows at l, profile (x across, y relative to the surface), vertex colours, uv across / along */
function strip(l0: number, l1: number, prof: { x: number; y: number; hex: string }[], flip = false, tile = 12): THREE.BufferGeometry {
  const rows: number[] = []; for (let l = l0; l < l1; l += 1) rows.push(l); rows.push(l1); const P = prof.length, pos: number[] = [], cs: number[] = [], uv: number[] = [], idx: number[] = []; const cc = prof.map((p) => new THREE.Color(p.hex));
  rows.forEach((l, i) => { prof.forEach((p, j) => { pos.push(p.x, 0.3 + rampY(l) + p.y, l); cs.push(cc[j].r, cc[j].g, cc[j].b); uv.push((p.x + RAMP.width / 2) / RAMP.width, l / tile); if (i < rows.length - 1 && j < P - 1) { const a = i * P + j, b = a + 1, c = (i + 1) * P + j + 1, d = (i + 1) * P + j; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); } }); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** one take-off ramp: a vinyl road (lanes read as on the courses) rising at its outer end, cream rims, honey underside + piers, the tonearm-gate ARCH at l = 0 with pennants, pastel pennant strings on brass posts */
export function buildRamp(r: RampSpec, roadTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group(); g.name = 'ramp-' + r.id; const w = RAMP.width / 2, cream = '#f4e6c1', creamTop = '#fbf1d6', honey = '#e2b968'; const l0 = -12, l1 = RAMP.length;
  const road = new THREE.Mesh(strip(l0, l1, [{ x: -w, y: 0, hex: '#fff' }, { x: w, y: 0, hex: '#fff' }]), bend(new THREE.MeshLambertMaterial({ map: roadTex, vertexColors: true, side: THREE.DoubleSide }), 'ramproad')); road.name = 'rampRoad'; road.frustumCulled = false; g.add(road);
  const rimL = [{ x: -w, y: 0, hex: cream }, { x: -w - 0.1, y: 0.8, hex: creamTop }, { x: -w - 0.4, y: 0.8, hex: creamTop }, { x: -w - 0.5, y: 0, hex: cream }, { x: -w - 0.5, y: -0.7, hex: honey }], rimR = rimL.map((p) => ({ ...p, x: -p.x })).reverse();
  const under = [{ x: -w, y: -0.7, hex: honey }, { x: -w, y: 0, hex: honey }], underR = [{ x: w, y: 0, hex: honey }, { x: w, y: -0.7, hex: honey }], bottom = [{ x: -w, y: -0.7, hex: honey }, { x: w, y: -0.7, hex: honey }];
  const parts: THREE.BufferGeometry[] = [strip(l0, l1, rimL, true), strip(l0, l1, rimR, true), strip(l0, l1, under), strip(l0, l1, underR), strip(l0, l1, bottom, true)].map(plain);
  // brass posts every 8 u on both rims + the arch at l = 0 (two tall posts and a curved tonearm-like beam over the road)
  const brass: THREE.BufferGeometry[] = []; for (const sd of [-1, 1]) for (let l = 0; l <= l1 - 2; l += 8) { const y = 0.3 + rampY(l) + 0.8; brass.push(col(new THREE.CylinderGeometry(0.1, 0.15, 1.6, 6).translate(sd * (w + 0.25), y + 0.8, l), '#d9ad4b'), col(new THREE.SphereGeometry(0.25, 8, 6).translate(sd * (w + 0.25), y + 1.7, l), '#f0cf7a')); }
  for (const sd of [-1, 1]) brass.push(col(new THREE.CylinderGeometry(0.28, 0.38, 6.2, 10).translate(sd * (w + 0.6), 3.4, 0), '#e3b552'), col(new THREE.SphereGeometry(0.5, 10, 8).translate(sd * (w + 0.6), 6.6, 0), '#f0cf7a'));
  const arch = new THREE.CatmullRomCurve3([new THREE.Vector3(-(w + 0.6), 6.6, 0), new THREE.Vector3(-w * 0.5, 8.0, 0), new THREE.Vector3(w * 0.5, 8.0, 0), new THREE.Vector3(w + 0.6, 6.6, 0)]); brass.push(col(new THREE.TubeGeometry(arch, 24, 0.2, 7), '#f0cf7a'));
  const flags: THREE.BufferGeometry[] = []; for (let k = 0; k < 9; k++) { const t0 = k / 9, t1 = (k + 0.7) / 9, a = arch.getPoint(t0), b = arch.getPoint(t1), m = arch.getPoint((t0 + t1) / 2); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y - 0.2, a.z, b.x, b.y - 0.2, b.z, m.x, m.y - 1.0, m.z], 3)); tri.setIndex([0, 1, 2]); tri.computeVertexNormals(); flags.push(col(tri, ['#f9c6d6', '#fff4e0', '#cfc8e8', '#fff4e0'][k % 4])); }
  const rimMesh = new THREE.Mesh(mergeGeometries(parts)!, bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'ramprim')); rimMesh.name = 'rampRim'; rimMesh.frustumCulled = false; g.add(rimMesh);
  const brassMesh = new THREE.Mesh(mergeGeometries([...brass, ...flags].map(plain))!, bend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x665533, side: THREE.DoubleSide }), 'rampbrass')); brassMesh.name = 'rampBrass'; brassMesh.frustumCulled = false; g.add(brassMesh);
  g.position.set(r.at.x, 0, r.at.z); g.rotation.y = r.heading; return g;
}
/** the cliff: the ground beyond the edge falls away (the dunes' vertices are pulled down), a cream rail with brass posts runs along the edge except at the three ramp mouths, a sea of soft clouds lies far below */
function buildCliff(scene: THREE.Scene, tx?: SaturnTextures): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group(); group.name = 'cliff'; const own: { dispose(): void }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.name === 'dunes' && m.isMesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); if (r > CLIFF.edge) p.setY(i, p.getY(i) - Math.min(60, (r - CLIFF.edge) * 4 + 6)); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }
    if ((/^mesas/.test(m.name) || m.name === 'cypress') && (m as THREE.InstancedMesh).isInstancedMesh) { const im = m as THREE.InstancedMesh, mat = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mat); mat.decompose(pos, q, sc); if (Math.hypot(pos.x, pos.z) > CLIFF.edge - 22) { sc.set(0, 0, 0); mat.compose(pos, q, sc); im.setMatrixAt(i, mat); } } im.instanceMatrix.needsUpdate = true; }
  });
  // the cliff WALL: a vertical ring face (mesa strata) from the edge down into the clouds, so the drop reads as a cliff, not a stretched slope
  { // 24 panels round the ring, each picks one of three strata cells (hashed) and may be mirrored, so the face does not repeat like a wallpaper
    const wg0 = new THREE.CylinderGeometry(CLIFF.edge + 0.5, CLIFF.edge + 0.5, 40, 96, 1, true).translate(0, -20, 0), wg = wg0.toNonIndexed(); wg0.dispose(); const pos = wg.attributes.position, uv = wg.attributes.uv; const cells = [1, 2, 4].map((i) => cellRect(3, 2, i));
    const hh = (n: number) => { let h = Math.imul(n + 7, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; }; const PANELS = 24;
    for (let t = 0; t < pos.count; t += 3) { let cx = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += pos.getX(t + k); cz += pos.getZ(t + k); } const ang = (a: number, b: number) => ((Math.atan2(a, b) / (Math.PI * 2) + 0.5) * PANELS + PANELS) % PANELS; const g = Math.floor(ang(cx, cz)), hv = hh(g), cell = cells[hv % 3], flip = (hv >> 4) & 1;
      for (let k = 0; k < 3; k++) { let u = ang(pos.getX(t + k), pos.getZ(t + k)) - g; if (u < -0.5) u += PANELS; if (u > PANELS - 0.5) u -= PANELS; u = Math.max(0, Math.min(1, u)); if (flip) u = 1 - u; uv.setXY(t + k, cell[0] + u * cell[2], cell[1] + Math.max(0, Math.min(1, uv.getY(t + k))) * cell[3]); } }
    wg.computeVertexNormals(); const wm = new THREE.MeshLambertMaterial({ color: tx ? 0xeadcd4 : 0xd8b48c, map: tx?.strata ?? null, side: THREE.BackSide }); const wall = new THREE.Mesh(wg, bend(wm, 'cliffwall')); wall.name = 'cliffWall'; wall.frustumCulled = false; group.add(wall); own.push(wg, wm); }
  // the rail: an arc of cream lip + brass posts, broken at the ramps
  const cream: THREE.BufferGeometry[] = [], brass: THREE.BufferGeometry[] = []; const N = 160, R = CLIFF.edge - 1.4;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; if (RAMPS.some((q) => { const dx = x - q.at.x, dz = z - q.at.z, l = dx * q.dir.x + dz * q.dir.z, lat = -dx * q.dir.z + dz * q.dir.x; return l > -20 && Math.abs(lat) < RAMP.width / 2 + 2.5; })) continue;
    const seg = new THREE.BoxGeometry((2 * Math.PI * R) / N + 0.1, 0.3, 0.4); seg.rotateY(-a - Math.PI / 2); seg.translate(x, CLIFF.railH, z); cream.push(col(seg, '#fbf1d6'));
    if (i % 3 === 0) { brass.push(col(new THREE.CylinderGeometry(0.12, 0.18, CLIFF.railH + 0.4, 6).translate(x, (CLIFF.railH + 0.4) / 2, z), '#d9ad4b'), col(new THREE.SphereGeometry(0.28, 8, 6).translate(x, CLIFF.railH + 0.5, z), '#f0cf7a')); } }
  const rail = new THREE.Mesh(mergeGeometries([...cream, ...brass].map(plain))!, bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'cliffrail')); rail.name = 'cliffRail'; rail.frustumCulled = false; group.add(rail);
  // the cloud sea: a big soft disc far below (fog-coloured pearl), plus a few puff blobs instanced round the edge
  const sea = new THREE.Mesh(new THREE.RingGeometry(CLIFF.edge + 1, 1500, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfbe9ef, transparent: true, opacity: 0.97, fog: false })); sea.position.y = -12; sea.name = 'cloudSea'; group.add(sea); own.push(sea.geometry, sea.material as THREE.Material);
  const puffG = new THREE.SphereGeometry(1, 10, 8), puffM = new THREE.MeshLambertMaterial({ color: 0xfff6f4, transparent: true, opacity: 0.92 }); const puffs = new THREE.InstancedMesh(puffG, bend(puffM, 'puff'), 70); const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(); let s = 7;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, r = CLIFF.edge + 4 + rnd() * 60, k = 7 + rnd() * 12; mm.compose(new THREE.Vector3(Math.cos(a) * r, -11 + rnd() * 7, Math.sin(a) * r), qq, new THREE.Vector3(k * 1.6, k * 0.6, k)); puffs.setMatrixAt(i, mm); } puffs.frustumCulled = false; puffs.name = 'cliffPuffs'; group.add(puffs); own.push(puffG, puffM);
  scene.add(group); return { group, dispose() { scene.remove(group); rail.geometry.dispose(); (rail.material as THREE.Material).dispose(); for (const o of own) o.dispose(); puffs.dispose(); } };
}

export type TakeoffAddon = {
  phase(): AddonPhase;
  /** とびたつ: drive to the nearest ramp, then take off */ takeoff(): void; /** QA: start the landing cutscene on a ramp (the veil opens, the wings fold) */ land(id?: RampSpec['id']): void;
  /** call every tick after the drive / camera / Bluena updates, before the DOM follow and the render */ after(dt: number, cam: { pos: THREE.Vector3 }): void;
  /** the lab's QA numbers */ state(): Record<string, unknown>; dispose(): void;
};
const T = { go: 'とびたつ' };
export function createTakeoffAddon(c: AddonCtx): TakeoffAddon {
  const tex = roadTexture('#cfc8e8', 9); tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1);
  const cliff = buildCliff(c.scene, c.tx); const ramps = RAMPS.map((r) => buildRamp(r, tex)); for (const g of ramps) c.scene.add(g);
  const wings = createWingsMesh(); c.tr.lean.add(wings.group); const ws: WingState = createWings(false);
  let phase: AddonPhase = 'idle'; let t = 0; let ramp: RampSpec = RAMPS[1]; let flightT = 0; let pose: CutPose | null = null; let veil = 0; let hover = { x: 0, z: 0, y: 0, h: 0 }; let flap = 0; let softStop = false;
  // DOM: the とびたつ pill (above the main buttons) and the veil
  const veilEl = document.createElement('div'); veilEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:#fff4e0;opacity:0;z-index:3'; veilEl.setAttribute('aria-hidden', 'true'); c.host.appendChild(veilEl);
  const css = document.createElement('style'); css.textContent = '[data-xp="busy"] [data-testid="run"],[data-xp="busy"] [data-testid="house"],[data-xp="busy"] [data-testid="sit"]{display:none!important}'; c.host.appendChild(css);
  const btn = document.createElement('button'); btn.dataset.ui = '1'; btn.dataset.testid = 'takeoff'; btn.setAttribute('data-testid', 'takeoff'); btn.textContent = T.go; btn.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(28px, env(safe-area-inset-bottom)) + 70px);z-index:4;pointer-events:auto;border-radius:9999px;padding:8px 22px;font:700 16px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif;background:rgba(255,250,236,0.94);color:#6a5384;border:2px solid #e8d3a0;box-shadow:0 6px 18px rgba(90,60,120,0.25)'; c.host.appendChild(btn);
  const startTakeoff = () => { if (phase !== 'idle') return; cue('takeoff'); const d = c.drive; if (d.mode === 'plate') return; ramp = nearestRamp(d.x, d.z); const a = rampWorld(ramp, -30), b = rampWorld(ramp, TAKEOFF.startL); d.at = null; d.goal = null; d.goalPlate = null; d.leaveReq = false; d.routeTag = 'ramp'; d.mode = 'roam'; d.route = [...routeAround({ x: d.x, z: d.z }, a), b]; phase = 'toRamp'; };
  btn.addEventListener('click', startTakeoff);
  if (c.landing) queueMicrotask(() => api.land(c.landing)); else if (c.auto) queueMicrotask(() => startTakeoff());
  const place = (p: CutPose, rr: RampSpec, reverse: boolean) => {
    const w = rampWorld(rr, p.l), y = 0.3 + p.y; BEND.uFocus.value.set(w.x, w.z); /* the ground bend is centred on the trike during the cutscenes */ const h = reverse ? rr.heading + Math.PI : rr.heading; const fp = flightPose(0, 0); void fp;
    c.tr.root.position.set(w.x, y + bendY(w.x, w.z), w.z); c.tr.root.rotation.set(reverse ? -p.pitch * -1 : p.pitch, h, 0, 'YXZ'); hover = { x: w.x, z: w.z, y, h };
    return { w, y, h };
  };
  const chase = (cp: THREE.PerspectiveCamera, w: { x: number; z: number }, y: number, h: number, pull: number) => {
    const fx = Math.sin(h), fz = Math.cos(h), back = 6.4 + 9 * pull, up = 3.0 + 6 * pull; cp.position.set(w.x - fx * back, y + up + bendY(w.x, w.z), w.z - fz * back); cp.lookAt(w.x + fx * 9.5, y + 1.4 + 2.0 * pull, w.z + fz * 9.5); const fov = 62 - 10 * pull; if (Math.abs(cp.fov - fov) > 1e-3) { cp.fov = fov; cp.updateProjectionMatrix(); }
  };
  const bluenaTo = (w: { x: number; z: number }, y: number, h: number, dt: number) => { const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h); const tgt = new THREE.Vector3(w.x - fx * 1.9 + rx * 1.7, y + 2.6 + bendY(w.x, w.z), w.z - fz * 1.9 + rz * 1.7); c.bluena.position.lerp(tgt, 1 - Math.exp(-6 * dt)); };
  const api: TakeoffAddon = {
    phase: () => phase, takeoff: startTakeoff,
    land(id) { cue('land'); ramp = RAMPS.find((r) => r.id === id) ?? RAMPS[1]; phase = 'landing'; t = 0; const d = c.drive; d.mode = 'parked'; d.speed = 0; d.route = null; d.routeTag = null; ws.u = 1; ws.target = 1; },
    after(dt, cam) {
      void cam; const d = c.drive, red = c.reduced();
      btn.style.display = phase === 'idle' && d.mode !== 'plate' && !d.leaving ? 'block' : 'none';
      // the soft stop at the cliff (the way out through the rail is open only on a ramp)
      if (phase === 'idle' || phase === 'toRamp') { const k = clampToCliff(d.x, d.z); softStop = k.hit; if (k.hit) { d.x = k.x; d.z = k.z; d.speed = Math.min(d.speed, 0.5); } }
      if (phase === 'toRamp') { if (d.at === 'ramp' || (d.mode === 'parked' && d.routeTag === null && Math.hypot(d.x - rampWorld(ramp, TAKEOFF.startL).x, d.z - rampWorld(ramp, TAKEOFF.startL).z) < 1.5)) { phase = 'takeoff'; t = 0; d.at = null; d.speed = 0; ws.u = 0; setWings(ws, true); } }
      if (phase === 'takeoff') {
        t += dt; d.mode = 'parked'; d.speed = 0; d.route = null; const p = takeoffAt(t, red); pose = p; ws.u = p.u; const q = place(p, ramp, false); chase(c.camera, q.w, q.y, q.h, p.pull); veil = p.veil; c.tr.update(dt, p.speed / 1.7 * 0.2);
        wings.update(ws, t, 1, red); bluenaTo(q.w, q.y, q.h, dt); if (p.done) { phase = 'flight'; flightT = 0; c.onTakeoffDone?.(); }
      } else if (phase === 'flight') { // P3 replaces this with the sky scene: the lab just keeps flying out over the clouds
        flightT += dt; const fx = Math.sin(hover.h), fz = Math.cos(hover.h); hover.x += fx * 12 * dt; hover.z += fz * 12 * dt; hover.y = 14 + Math.sin(flightT * 1.2) * 0.4; BEND.uFocus.value.set(hover.x, hover.z); ws.u = 1; veil = Math.max(0, 1 - flightT / 0.6); flap += dt;
        c.tr.root.position.set(hover.x, hover.y + bendY(hover.x, hover.z), hover.z); c.tr.root.rotation.set(0, hover.h, 0, 'YXZ'); chase(c.camera, { x: hover.x, z: hover.z }, hover.y, hover.h, 0.6); wings.update(ws, flightT + 1, 1, red); bluenaTo({ x: hover.x, z: hover.z }, hover.y, hover.h, dt);
      } else if (phase === 'landing') {
        t += dt; d.mode = 'parked'; d.speed = 0; const p = landingAt(t, red); pose = p; ws.u = p.u; const q = place(p, ramp, true); chase(c.camera, q.w, q.y, q.h, p.pull * 0.8); veil = p.veil; wings.update(ws, t, 0.5, red); bluenaTo(q.w, q.y, q.h, dt);
        if (p.done) { phase = 'idle'; ws.u = 0; setWings(ws, false); d.x = q.w.x; d.z = q.w.z; d.heading = q.h; d.mode = 'parked'; veil = 0; wings.update(ws, 0, 0, red); c.onLanded?.(); }
      } else { ws.target = 0; stepWings(ws, dt, red); wings.update(ws, 0, 0, red); }
      veilEl.style.opacity = String(veil); c.host.setAttribute('data-xp', phase === 'idle' ? 'idle' : 'busy');
    },
    state: () => ({ phase, t, ramp: ramp.id, u: ws.u, veil, softStop, pose, wingsVisible: wings.group.visible, ramps: RAMPS.map((r) => r.id), landing: LANDING.secs, takeoffSecs: TAKEOFF.secs }),
    dispose() { btn.remove(); veilEl.remove(); css.remove(); c.host.removeAttribute('data-xp'); cliff.dispose(); for (const g of ramps) { c.scene.remove(g); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); } wings.dispose(); tex.dispose(); },
  };
  return api;
}
