'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BEND, bendCompile } from '@/lib/trip3d/bend';
import { bendPoint, flightRadius } from '@/lib/trip3d/lens';
import { BL_ABSORB, BL_BACK, BL_OUT, FINALE_BURST, step, visitLandmarks, type TripInput, type TripState } from '@/lib/trip3d/engine';
import { CameraFollow } from '@/lib/trip3d/follow';
import { makeFleet, stepFleet, type Fleet } from '@/lib/trip3d/boids';
import { creatureAt, type Creature, type Decor } from '@/lib/trip3d/world';
import { LENS_FLIGHT_MAX, type TripSkin } from '@/lib/trip3d/skins';
import { PauseWhenHidden, SWIRL_INK, makeDab, smooth, useTextures, type TripView } from './TripCanvas';

/**
 * The Neptune trip's view (skin 'sea', design/spec/trip-engine.md "海王星"): you ride your own shell submarine over an endless
 * tiny-planet seabed. Same engine, world streamer, bend, camera, Bluena and tap-dash as the Jupiter flight (TripCanvas); what is
 * Neptune's own: the GAME SHELLS (tap one: you dash to it, it opens, its bubble floats out, Bluena draws the work in), free bubbles
 * drifting above, coral/kelp/rock gates as instanced cards, fish schools (boids, instanced), rising bubbles, the sub and the
 * My Shell (マイ貝) at the planet's centre. Painted, unlit, no glow: ink strokes and opaque pictures only.
 */

const SEA_HI = { slots: 12, fish: 12, bubbles: 30, far: 120 };
const SEA_LO = { slots: 8, fish: 7, bubbles: 14, far: 90 };
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const QS = new THREE.Quaternion();
const TINTS = ['#ffffff', '#ffe3ee', '#e2efff', '#f1ffe4', '#fff0c8'];
/** the planet's own profile object: My Shell, big and near the start (the closed sphere will bring you back to it) */
export const HOME_SHELL = { x: 0, z: -46, scale: 15 };

function World({ skin, st, inp, works, mini, lo, calm, onView, onHome }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; mini: number; lo: boolean; calm: boolean; onView: (v: TripView) => void; onHome?: () => void }) {
  const { camera, gl, size, scene } = useThree();
  const Q = lo ? SEA_LO : SEA_HI;
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const sea = skin.art.sea!;
  const lens = { fisheye: Math.min(LENS_FLIGHT_MAX, skin.lens.fisheye), curve: Math.min(LENS_FLIGHT_MAX, skin.lens.curve) };
  const FAR = Q.far;
  const R = flightRadius(Math.min(0.75, skin.lens.curve));
  useEffect(() => {
    BEND.radius.value = R;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = 55 + lens.fisheye * 30;
    cam.updateProjectionMatrix();
  }, [camera, R, lens.fisheye]);
  useEffect(() => {
    st.world.cfg.radius = lo ? 3 : skin.world.radius;
    st.world.invalidate();
  }, [st, lo, skin]);

  const cards = skin.art.cards ?? [];
  const brushSrc = '/brushui/trail-0.webp';
  const miniFront = `${skin.art.minis?.front ?? '/ac/sample/neptune/p'}${mini}.webp`;
  const urls = useMemo(
    () => [skin.art.backdrop, ...cards.map((c) => c.src), ...sea.shells.flatMap((s) => [s.closed, s.open]), sea.bubble, ...sea.fish, sea.sub, sea.ground, miniFront, brushSrc, '/ui/bluena/orb-closed.webp', '/ui/bluena/orb-open.webp', ...works].filter(Boolean) as string[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skin, mini, works.join('|')],
  );
  const tex = useTextures(urls, aniso);
  const GROUND_TILE = 32;
  const ground = useMemo(() => {
    const g = tex[sea.ground];
    if (!g) return null;
    g.wrapS = g.wrapT = THREE.MirroredRepeatWrapping;
    const n = ((FAR + 60) * 2) / GROUND_TILE;
    g.repeat.set(n, n);
    g.needsUpdate = true;
    return g;
  }, [tex, sea.ground, FAR]);
  const dab = useMemo(() => makeDab(), []);
  useEffect(() => () => dab.dispose(), [dab]);

  const colA = useMemo(() => new THREE.Color(skin.fog), [skin]);
  const colB = useMemo(() => new THREE.Color(skin.finaleSky), [skin]);
  const colS = useMemo(() => new THREE.Color(skin.sky), [skin]);
  useEffect(() => {
    scene.fog = new THREE.Fog(skin.fog, FAR * 0.32, FAR * 1.05);
    scene.background = new THREE.Color(skin.sky);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, skin, FAR]);

  const NS = Q.slots;
  const me = useRef<THREE.Group>(null);
  const meBubble = useRef<THREE.Mesh>(null);
  const meSub = useRef<THREE.Mesh>(null);
  const bl = useRef<THREE.Group>(null);
  const blOpen = useRef<THREE.Mesh>(null);
  const blClosed = useRef<THREE.Mesh>(null);
  const swirlBrush = useRef<THREE.InstancedMesh>(null);
  const burst = useRef<THREE.InstancedMesh>(null);
  const lines = useRef<THREE.InstancedMesh>(null);
  const decorRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const groundRef = useRef<THREE.Mesh>(null);
  const pano = useRef<THREE.Mesh>(null);
  const absorbG = useRef<THREE.Group>(null);
  const absorbArt = useRef<THREE.Mesh>(null);
  const slotG = useRef<(THREE.Group | null)[]>([]);
  const slotShell = useRef<(THREE.Mesh | null)[]>([]);
  const slotBub = useRef<(THREE.Group | null)[]>([]);
  const slotArt = useRef<(THREE.Mesh | null)[]>([]);
  const slotBubRing = useRef<(THREE.Mesh | null)[]>([]);
  const openK = useRef<number[]>(Array.from({ length: 24 }, () => 0));
  const slotIds = useMemo(() => Array.from({ length: 24 }, () => ({ id: null as number | null, pos: new THREE.Vector3() })), []);
  const fishRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const bubbleRef = useRef<THREE.InstancedMesh>(null);
  const homeG = useRef<THREE.Group>(null);
  const homeShell = useRef<THREE.Mesh>(null);
  const homeBub = useRef<THREE.Group>(null);
  const homeArt = useRef<THREE.Mesh>(null);
  const homeK = useRef(0);
  const landscape = size.width > size.height * 1.15;
  const follow = useMemo(() => new CameraFollow({ back: landscape ? 5.4 : 7.2, up: landscape ? 1.9 : 2.6, lookAhead: 10, lookUp: landscape ? 0.6 : 1.0, yawRate: calm ? 2.2 : 3.2, posRate: calm ? 4 : 6, lookRate: calm ? 5 : 7, vertFollow: calm ? 0.85 : 0.95 }), [calm, landscape]);
  const blPos = useMemo(() => new THREE.Vector3(), []);
  const fpsRef = useRef({ n: 0, t: 0, v: 0, min: 999 });
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), v: new THREE.Vector3(), v2: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ'), r: new THREE.Vector3() }), []);
  const fleet = useRef<Fleet | null>(null);
  if (!fleet.current) fleet.current = makeFleet(2, Q.fish, { x: 0, z: -30 }, [2.5, 22], skin.world.seed);
  const caps = useMemo(() => {
    const cells = (2 * skin.world.radius + 1) ** 2 * 0.8;
    const out: number[] = cards.map(() => 6);
    for (const d of skin.world.decor) out[d.card] += Math.ceil(cells * d.p * (0.5 + d.max / 2) * 1.6) + 4;
    return out.map((n) => n + 24);
  }, [skin]); // eslint-disable-line react-hooks/exhaustive-deps
  const bucket = useMemo(() => cards.map(() => [] as { d: Decor; dist: number }[]), [cards.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = useMemo(() => [] as Creature[], []);
  const cpos = useMemo(() => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0 }), []);
  const trailRef = useRef<THREE.InstancedMesh>(null);
  const trailPts = useMemo(() => Array.from({ length: 22 }, () => ({ p: new THREE.Vector3(), age: 9 })), []);
  const trailHead = useRef(0);
  const trailAcc = useRef(0);
  const dashK = useRef(0);
  const bendPatch = bendCompile;

  useEffect(() => {
    onView({
      pick: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        let best: number | null = null;
        let bd = 0.26;
        const ox = st.world.origin.x;
        const oz = st.world.origin.z;
        const proj = (x: number, y: number, z: number) => {
          const bp = bendPoint(st.x - ox, st.z - oz, x, y, z, BEND.radius.value);
          return tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
        };
        for (let i = 0; i < NS; i++) {
          const sl = slotIds[i];
          const g = slotG.current[i];
          if (sl.id == null || !g || !g.visible || st.world.taken.has(sl.id)) continue;
          const p = proj(g.position.x, g.position.y + 0.8, g.position.z);
          if (p.z > 1) continue;
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (d < bd) (bd = d), (best = sl.id);
        }
        if (best == null && homeG.current?.visible) {
          const p = proj(HOME_SHELL.x - ox, HOME_SHELL.scale * 0.5, HOME_SHELL.z - oz);
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (p.z < 1 && d < 0.5) onHome?.();
        }
        return best;
      },
      anchor: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const o = st.world.origin;
        const p = tmp.p.set(st.x - o.x, st.y + 0.7, st.z - o.z).project(camera);
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      fps: () => fpsRef.current.v,
      fpsMin: () => fpsRef.current.min,
    });
  }, [onView, onHome, gl, camera, st, tmp, slotIds, NS]);

  useFrame((_s, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const f = fpsRef.current;
    f.n++;
    f.t += rawDt;
    if (f.t > 0.5) {
      f.v = Math.round(f.n / f.t);
      f.min = Math.min(f.min, f.v);
      f.n = 0;
      f.t = 0;
    }
    step(st, inp.current, dt, skin.motion);
    const W = st.world;
    const ox = W.origin.x;
    const oz = W.origin.z;
    const t = st.t;
    const px = st.x - ox;
    const pz = st.z - oz;
    const moving = st.speed / skin.motion.speed;
    const hb = (window as unknown as { __trip?: { holdBl?: number } }).__trip?.holdBl;
    if (hb != null && st.bl.target != null) (st.bl.phase = 'absorb'), (st.bl.t = hb * BL_ABSORB), W.taken.add(st.bl.target);

    // water colour: a lighter, warmer blue as the finale nears
    const kF = smooth(0, 14, t - (skin.motion.duration - skin.motion.finale));
    if (scene.fog && scene.background) {
      (scene.fog as THREE.Fog).color.copy(colA).lerp(colB, kF * 0.7);
      (scene.background as THREE.Color).copy(colS).lerp(colB, kF * 0.7);
    }

    // you: the shell sub seen from behind with your mini in its bubble; heading, bank, pitch, a gentle bob; the shell opens at the start
    if (me.current) {
      const bob = Math.sin(t * 1.9) * (calm ? 0.07 : 0.14) + Math.sin(t * 4.7) * 0.02;
      me.current.position.set(px, st.y + bob, pz);
      tmp.e.set(-st.vy * 0.05 - moving * 0.06, st.yaw, -st.yawRate * 0.4, 'YXZ');
      me.current.setRotationFromEuler(tmp.e);
    }
    if (meBubble.current) {
      const k = smooth(0.2, 2.0, t);
      meBubble.current.position.y = 0.55 + k * 0.7 + Math.sin(t * 2.4) * 0.04;
      meBubble.current.scale.setScalar(0.5 + k * 1.5);
    }

    follow.update(camera, tmp.v.set(px, st.y, pz), st.yaw, dt);
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    if (pano.current) pano.current.position.set(cx, cy * 0.5 + 30, cz);
    BEND.center.value.set(px, 0, pz);
    if (groundRef.current) groundRef.current.position.set(Math.round(px / (GROUND_TILE * 2)) * GROUND_TILE * 2, -0.05, Math.round(pz / (GROUND_TILE * 2)) * GROUND_TILE * 2);

    // decor cards (coral, kelp, rock gates): pooled instances written every frame
    bucket.forEach((b) => (b.length = 0));
    const lim = FAR + 6;
    const consider = (d: Decor) => {
      const dist = Math.hypot(d.x - ox - cx, d.z - oz - cz);
      if (dist < (d.landmark ? lim + 50 : lim)) bucket[d.card]?.push({ d, dist });
    };
    for (const c of W.active(st.x, st.z)) for (const d of c.decor) consider(d);
    for (const d of W.extraDecor) consider(d);
    cards.forEach((cd, k) => {
      const im = decorRefs.current[k];
      if (!im) return;
      let n = 0;
      const cap = caps[k] ?? 40;
      for (const { d, dist } of bucket[k]) {
        if (n >= cap) break;
        const fade = smooth(0, 1, (FAR + 4 - dist) / 26) * (d.landmark ? 1 : smooth(3, 10, dist));
        if (fade <= 0.01) continue;
        const sc = d.scale * fade;
        const hh = cd.h * sc;
        const sway = Math.sin(t * 0.7 + d.phase) * 0.012;
        tmp.p.set(d.x - ox, d.y + hh / 2, d.z - oz);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.q.multiply(QS.setFromAxisAngle(Z_AXIS, sway));
        tmp.s.set(cd.h * cd.aspect * sc * (d.flip ? -1 : 1), hh, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(n, tmp.m);
        // a gentle colour drift per instance so one painting makes a reef
        im.setColorAt(n, tmp.c.setRGB(0.88 + 0.12 * d.tint, 0.92 + 0.08 * Math.sin(d.tint * 9), 0.9 + 0.1 * (1 - d.tint)));
        n++;
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });

    // the game shells and drifting bubbles: the nearest NS get a pooled slot
    W.creaturesNear(st.x, st.z, FAR + 4, near);
    near.sort((a, b) => (a.x - st.x) ** 2 + (a.z - st.z) ** 2 - ((b.x - st.x) ** 2 + (b.z - st.z) ** 2));
    const top = near.length > NS ? near.slice(0, NS) : near;
    for (let i = 0; i < NS; i++) if (slotIds[i].id != null && !top.some((c) => c.id === slotIds[i].id)) slotIds[i].id = null;
    for (const c of top) {
      if (slotIds.some((s, i) => i < NS && s.id === c.id)) continue;
      const free = slotIds.findIndex((s, i) => i < NS && s.id == null);
      if (free >= 0) slotIds[free].id = c.id;
    }
    const absorbing = st.bl.phase === 'absorb' ? st.bl.target : null;
    const goal = st.dash?.id ?? (st.bl.phase === 'out' || st.bl.phase === 'absorb' ? st.bl.target : null);
    for (let i = 0; i < NS; i++) {
      const g = slotG.current[i];
      if (!g) continue;
      const sl = slotIds[i];
      const c = sl.id != null ? W.creature(sl.id) : null;
      if (!c || (W.taken.has(c.id) && c.id !== absorbing)) {
        g.visible = false;
        openK.current[i] = 0;
        continue;
      }
      const cp = creatureAt(c, t, cpos);
      const bx = cp.x - ox;
      const bz = cp.z - oz;
      const dx = bx - cx;
      const dz = bz - cz;
      const dist = Math.hypot(dx, dz);
      const fade = smooth(0, 1, (FAR + 2 - dist) / 24);
      const isShell = c.kind === 'mini';
      const grow = (1 + Math.min(1.6, Math.max(0, dist - 12) / 46)) * fade * smooth(1.5, 6, dist);
      const shell = slotShell.current[i];
      const bub = slotBub.current[i];
      const art = slotArt.current[i];
      const ring = slotBubRing.current[i];
      const bubTex = tex[sea.bubble];
      if (isShell) {
        const sp = c.who % sea.shells.length;
        const S = sea.shells[sp];
        // opens when you are near or you are going for it; closes again when you leave
        const wantOpen = c.id === goal || c.id === absorbing || Math.hypot(st.x - c.x, st.z - c.z) < 15 ? 1 : 0;
        openK.current[i] += (wantOpen - openK.current[i]) * (1 - Math.exp(-5 * dt));
        const ok = openK.current[i];
        const open = ok > 0.5;
        const tx = tex[open ? S.open : S.closed] ?? tex[S.closed];
        if (shell) {
          const mat = shell.material as THREE.MeshBasicMaterial;
          if (tx && mat.map !== tx) (mat.map = tx), (mat.needsUpdate = true);
          mat.color.set(TINTS[Math.floor(c.phase * 3) % TINTS.length]);
          shell.visible = !!tx;
          const squash = 1 + (open ? 0.03 : -0.02) + Math.sin(ok * Math.PI) * 0.06;
          shell.scale.set(5.6 * grow, 5.6 * grow * squash, 1);
          shell.position.set(0, 0, 0);
        }
        g.position.set(bx, c.y + 2.7 * grow, bz);
        // the bubble rises out of the opened shell
        if (bub) {
          bub.visible = ok > 0.55 && !!bubTex;
          const k = smooth(0.55, 1, ok);
          bub.position.set(0, (0.4 + k * 3.4) * grow + Math.sin(t * 2 + c.phase) * 0.12, 0.05);
          bub.scale.setScalar(Math.max(0.01, k * 1.15 * grow));
        }
      } else {
        // a free bubble drifting up and down, the work inside
        if (shell) shell.visible = false;
        g.position.set(bx, cp.y, bz);
        if (bub) {
          bub.visible = !!bubTex;
          bub.position.set(0, Math.sin(t * 1.4 + c.phase) * 0.3, 0);
          bub.scale.setScalar(1.25 * grow * (0.97 + 0.03 * Math.sin(t * 5 + c.phase)));
        }
        openK.current[i] = 0;
      }
      if (art) {
        const url = works[c.work % works.length];
        const mat = art.material as THREE.MeshBasicMaterial;
        if (tex[url] && mat.map !== tex[url]) (mat.map = tex[url]!), (mat.needsUpdate = true);
      }
      if (ring) {
        const mat = ring.material as THREE.MeshBasicMaterial;
        if (bubTex && mat.map !== bubTex) (mat.map = bubTex), (mat.needsUpdate = true);
      }
      sl.pos.copy(g.position);
      g.rotation.y = Math.atan2(cx - g.position.x, cz - g.position.z);
      g.visible = fade > 0.02;
    }

    // My Shell: the planet's own profile object, big and far-visible, opens as you come near
    if (homeG.current) {
      const hx = HOME_SHELL.x - ox;
      const hz = HOME_SHELL.z - oz;
      const dist = Math.hypot(hx - cx, hz - cz);
      const vis = dist < FAR + 40 && dist > 6;
      homeG.current.visible = vis && !!tex[sea.shells[2].closed];
      const sc = HOME_SHELL.scale * smooth(0, 1, (FAR + 40 - dist) / 30);
      homeG.current.position.set(hx, sc * 0.5, hz);
      homeG.current.rotation.y = Math.atan2(cx - hx, cz - hz);
      homeK.current += ((dist < 48 ? 1 : 0) - homeK.current) * (1 - Math.exp(-3 * dt));
      const S = sea.shells[2];
      const tx = tex[homeK.current > 0.5 ? S.open : S.closed];
      if (homeShell.current) {
        const mat = homeShell.current.material as THREE.MeshBasicMaterial;
        if (tx && mat.map !== tx) (mat.map = tx), (mat.needsUpdate = true);
        mat.color.set('#fff4d6');
        homeShell.current.scale.set(sc, sc, 1);
      }
      if (homeBub.current) {
        homeBub.current.visible = homeK.current > 0.55 && !!tex[sea.bubble];
        const k = smooth(0.55, 1, homeK.current);
        homeBub.current.position.set(0, sc * (0.1 + 0.55 * k), 0.1);
        homeBub.current.scale.setScalar(Math.max(0.01, sc * 0.34 * k));
        const m = homeArt.current?.material as THREE.MeshBasicMaterial | undefined;
        const u = works[Math.floor(t / 4) % works.length];
        if (m && tex[u] && m.map !== tex[u]) (m.map = tex[u]!), (m.needsUpdate = true);
      }
    }

    // fish schools (boids): two instanced pictures, each fish turned to face its swimming direction as seen from the camera
    const fl = fleet.current!;
    stepFleet(fl, dt, { x: st.x, z: st.z, yaw: st.yaw }, [2.5, 22]);
    camera.updateMatrixWorld();
    const camRight = tmp.r.setFromMatrixColumn(camera.matrixWorld, 0);
    for (let kind = 0; kind < 2; kind++) {
      const im = fishRefs.current[kind];
      if (!im) continue;
      let n = 0;
      for (const q of fl.fish) {
        if (q.kind !== kind) continue;
        const dist = Math.hypot(q.x - st.x, q.z - st.z);
        const fade = smooth(0, 1, (FAR - dist) / 30) * smooth(2, 6, dist);
        const face = q.vx * camRight.x + q.vz * camRight.z >= 0 ? 1 : -1;
        const wig = 1 + Math.sin(t * 9 + q.x * 3) * 0.05;
        tmp.p.set(q.x - ox, q.y, q.z - oz);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.s.set(1.9 * face * fade * wig, 1.9 * fade, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(n++, tmp.m);
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }

    // rising bubbles in a box that wraps around you
    if (bubbleRef.current) {
      const n = bubbleRef.current.count;
      const B = 56;
      for (let i = 0; i < n; i++) {
        const rx = (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * B;
        const rz = (Math.abs(Math.sin(i * 78.233) * 12345.678) % 1) * B;
        const wx = ((((rx - st.x) % B) + B) % B) - B / 2 + st.x;
        const wz = ((((rz - st.z) % B) + B) % B) - B / 2 + st.z;
        const yy = 1 + ((((i * 3.7 + t * (0.9 + (i % 5) * 0.25)) % 38) + 38) % 38);
        tmp.p.set(wx - ox + Math.sin(t * 0.6 + i) * 0.5, yy, wz - oz);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.s.setScalar(0.22 + (i % 4) * 0.12);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        bubbleRef.current.setMatrixAt(i, tmp.m);
      }
      bubbleRef.current.instanceMatrix.needsUpdate = true;
    }

    // Bluena: at your shoulder; on a tap it flies out, opens, draws the work in, comes back
    const hx2 = Math.cos(st.yaw);
    const hz2 = -Math.sin(st.yaw);
    const fx = -Math.sin(st.yaw);
    const fz = -Math.cos(st.yaw);
    const rest = tmp.p.set(px + hx2 * 1.3 - fx * 0.1, st.y + 1.0 + Math.sin(t * 1.7) * 0.1, pz + hz2 * 1.3 - fz * 0.1);
    const b = st.bl;
    const tgt = b.target != null ? W.creature(b.target) : null;
    const tslot = b.target != null ? slotIds.find((s) => s.id === b.target) : undefined;
    const tgtFlat = tgt ? (tslot ? tslot.pos : tmp.v.set(tgt.x - ox, tgt.y, tgt.z - oz)) : null;
    const tgtBent = tgtFlat ? bendPoint(px, pz, tgtFlat.x, tgtFlat.y, tgtFlat.z, R) : null;
    const tgtPos = tgtBent ? tmp.v2.set(tgtBent[0], tgtBent[1], tgtBent[2]) : null;
    if (b.phase === 'idle' || !tgtPos) blPos.lerp(rest, 1 - Math.exp(-7 * dt));
    else if (b.phase === 'out') blPos.lerp(tgtPos, Math.min(1, b.t / BL_OUT) ** 2 * 0.6 + 0.08);
    else if (b.phase === 'absorb') blPos.lerp(tgtPos, 0.2);
    else blPos.lerp(rest, Math.min(1, 0.12 + (b.t / BL_BACK) * 0.5));
    const blLook = Math.atan2(cx - blPos.x, cz - blPos.z);
    if (bl.current) {
      bl.current.position.copy(blPos);
      bl.current.rotation.set(0, blLook, Math.sin(t * 1.3) * 0.08);
      bl.current.scale.setScalar(b.phase === 'absorb' ? 1.15 + Math.sin((b.t / BL_ABSORB) * Math.PI) * 0.25 : 1);
    }
    const isOpen = b.phase === 'out' || b.phase === 'absorb';
    if (blOpen.current) blOpen.current.visible = isOpen;
    if (blClosed.current) blClosed.current.visible = !isOpen;
    // the bubble (with the work inside) shrinking into Bluena, and Bluena's ink swirl
    const kk = b.phase === 'absorb' && tgtPos ? Math.min(1, (b.t / BL_ABSORB) * 1.15) : -1;
    if (absorbG.current) {
      absorbG.current.visible = kk >= 0;
      if (kk >= 0 && tgtPos && tgt) {
        const sm = tmp.p.copy(tgtPos);
        const top = tgt.kind === 'mini' ? 3.6 : 0;
        sm.y += top * (1 - kk);
        sm.lerp(blPos, kk);
        absorbG.current.position.copy(sm);
        absorbG.current.scale.setScalar(Math.max(0.02, 1.5 * (1 - kk * 0.98)));
        absorbG.current.rotation.set(0, blLook, kk * 5);
        const wm = absorbArt.current?.material as THREE.MeshBasicMaterial | undefined;
        const url = works[tgt.work % works.length];
        if (wm && tex[url] && wm.map !== tex[url]) (wm.map = tex[url]!), (wm.needsUpdate = true);
      }
    }
    if (swirlBrush.current) {
      const n = swirlBrush.current.count;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        let a = 0;
        tmp.p.copy(blPos);
        if (kk >= 0 && tgtPos) {
          const r0 = 0.55 + (i % 4) * 0.28;
          const ang = (i / n) * Math.PI * 2 + kk * 7;
          const rr = r0 * (1 - kk) + 0.1;
          tmp.p.set(tgtPos.x + (blPos.x - tgtPos.x) * kk + Math.cos(ang) * rr * Math.cos(blLook), tgtPos.y + (blPos.y - tgtPos.y) * kk + Math.sin(ang) * rr * 0.85, tgtPos.z + (blPos.z - tgtPos.z) * kk - Math.cos(ang) * rr * Math.sin(blLook) + 0.1);
          a = ang + Math.PI / 2;
          sc = (1 - kk * 0.55) * (kk > 0.88 ? (1 - kk) / 0.12 : 1);
        }
        tmp.q.setFromEuler(tmp.e.set(0, blLook, a, 'YXZ'));
        tmp.s.set(Math.max(0.0001, sc) * 1.5, Math.max(0.0001, sc) * 0.34, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        swirlBrush.current.setMatrixAt(i, tmp.m);
        swirlBrush.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % SWIRL_INK.length]));
      }
      swirlBrush.current.instanceMatrix.needsUpdate = true;
      if (swirlBrush.current.instanceColor) swirlBrush.current.instanceColor.needsUpdate = true;
    }

    // the finale's arrival: a big ring of ink strokes opens round the gate
    if (burst.current) {
      const fn = st.finale;
      const k = fn && fn.arrived >= 0 ? Math.min(1, (t - fn.arrived) / FINALE_BURST) : -1;
      const n = burst.current.count;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        tmp.p.set(0, -50, 0);
        let a = 0;
        if (k >= 0 && fn) {
          const ring2 = i % 3;
          const ang = (i / n) * Math.PI * 2 * 3 + k * 2.2 * (ring2 + 1);
          const rr = (3 + k * (14 + ring2 * 5)) * (0.6 + 0.4 * Math.sin(i));
          tmp.p.set(fn.bx - ox + Math.cos(ang) * rr, st.y + 1 + ring2 * 2.4 + Math.sin(ang * 2) * 2 + k * 4, fn.bz - oz + Math.sin(ang) * rr);
          a = ang + Math.PI / 2;
          sc = 4.2 * Math.sin(Math.min(1, k * 1.1) * Math.PI) ** 0.7;
        }
        tmp.q.setFromEuler(tmp.e.set(0, Math.atan2(cx - tmp.p.x, cz - tmp.p.z), a, 'YXZ'));
        tmp.s.set(Math.max(0.0001, sc), Math.max(0.0001, sc) * 0.3, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        burst.current.setMatrixAt(i, tmp.m);
        burst.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % SWIRL_INK.length]));
      }
      burst.current.instanceMatrix.needsUpdate = true;
      if (burst.current.instanceColor) burst.current.instanceColor.needsUpdate = true;
    }

    // the sub's wake: little bubbles from the stern
    trailAcc.current += dt * (0.4 + moving * 2.2) * 9;
    while (trailAcc.current > 1) {
      trailAcc.current -= 1;
      const p = trailPts[trailHead.current++ % trailPts.length];
      p.p.set(st.x - fx * 1.2 + (Math.random() - 0.5) * 0.5, st.y + 0.2 + (Math.random() - 0.5) * 0.3, st.z - fz * 1.2 + (Math.random() - 0.5) * 0.5);
      p.age = 0;
    }
    if (trailRef.current) {
      trailPts.forEach((p, i) => {
        p.age += dt;
        const k = p.age / 1.6;
        tmp.s.setScalar(k >= 1 ? 0.0001 : 0.3 * (1 - k * 0.4) * Math.min(1, p.age * 5));
        tmp.p.set(p.p.x - ox, p.p.y + p.age * 1.1, p.p.z - oz);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        trailRef.current!.setMatrixAt(i, tmp.m);
      });
      trailRef.current.instanceMatrix.needsUpdate = true;
    }

    // speed strokes during a tap-dash: ink brush streaks at the edges (not glow)
    dashK.current += ((st.dash ? 1 : 0) - dashK.current) * (1 - Math.exp(-(st.dash ? 14 : 6) * dt));
    if (lines.current) {
      const n = lines.current.count;
      const k = dashK.current;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        tmp.p.set(0, -50, 0);
        if (k > 0.05) {
          const ang = (i / n) * Math.PI * 2 + Math.sin(i * 3.1) * 0.3;
          const rr = 1.6 + ((i * 7) % 5) * 0.45;
          const zz = -(3 + ((((t * 9 + i * 1.37) % 1) + 1) % 1) * 9);
          tmp.v.set(Math.cos(ang) * rr * 1.1, Math.sin(ang) * rr * 1.5, zz).applyMatrix4(camera.matrixWorld);
          tmp.p.copy(tmp.v);
          sc = k * (0.9 + (i % 3) * 0.3);
        }
        tmp.q.copy(camera.quaternion);
        tmp.e.set(0, 0, Math.atan2(Math.sin((i / n) * Math.PI * 2), Math.cos((i / n) * Math.PI * 2)), 'XYZ');
        tmp.q.multiply(QS.setFromEuler(tmp.e));
        tmp.s.set(Math.max(0.0001, sc) * 1.5, Math.max(0.0001, sc) * 0.07, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        lines.current.setMatrixAt(i, tmp.m);
        lines.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % 3 === 0 ? 0 : 1]));
      }
      lines.current.instanceMatrix.needsUpdate = true;
      if (lines.current.instanceColor) lines.current.instanceColor.needsUpdate = true;
    }
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) visitLandmarks(st);
  });

  const backTex = skin.art.backdrop ? tex[skin.art.backdrop] : undefined;
  const brushTex = tex[brushSrc];
  const bubTex = tex[sea.bubble];
  useEffect(() => {
    if (backTex) (backTex.wrapS = backTex.wrapT = THREE.MirroredRepeatWrapping), backTex.repeat.set(3, 1.1), backTex.offset.set(0, -0.05), (backTex.needsUpdate = true);
  }, [backTex]);
  return (
    <>
      {backTex ? (
        <mesh ref={pano} renderOrder={-10}>
          <cylinderGeometry args={[150, 150, 230, 48, 1, true]} />
          <meshBasicMaterial map={backTex} side={THREE.BackSide} fog={false} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5}>
        <planeGeometry args={[(FAR + 60) * 2, (FAR + 60) * 2, 72, 72]} />
        <meshBasicMaterial map={ground ?? undefined} color={ground ? '#ffffff' : skin.ground} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendg'} />
      </mesh>
      {cards.map((c, k) => (
        <instancedMesh key={c.src} ref={(m) => void (decorRefs.current[k] = m)} args={[undefined, undefined, caps[k] ?? 40]} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[c.src]} transparent alphaTest={0.04} side={THREE.DoubleSide} visible={!!tex[c.src]} onBeforeCompile={bendPatch} />
        </instancedMesh>
      ))}
      {sea.fish.map((u, k) => (
        <instancedMesh key={u} ref={(m) => void (fishRefs.current[k] = m)} args={[undefined, undefined, Q.fish + 2]} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[u]} transparent alphaTest={0.04} side={THREE.DoubleSide} visible={!!tex[u]} onBeforeCompile={bendPatch} />
        </instancedMesh>
      ))}
      {Array.from({ length: NS }, (_, i) => (
        <group key={i} ref={(g) => void (slotG.current[i] = g)} visible={false}>
          <mesh ref={(m) => void (slotShell.current[i] = m)} renderOrder={2}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial transparent alphaTest={0.04} side={THREE.DoubleSide} onBeforeCompile={bendPatch} />
          </mesh>
          <group ref={(g) => void (slotBub.current[i] = g)} visible={false}>
            <mesh ref={(m) => void (slotArt.current[i] = m)} position={[0, 0, 0.01]} renderOrder={3}>
              <planeGeometry args={[1.7, 1.7]} />
              <meshBasicMaterial transparent alphaTest={0.04} onBeforeCompile={bendPatch} />
            </mesh>
            <mesh ref={(m) => void (slotBubRing.current[i] = m)} position={[0, 0, 0.03]} renderOrder={4}>
              <planeGeometry args={[3, 3]} />
              <meshBasicMaterial transparent alphaTest={0.02} onBeforeCompile={bendPatch} />
            </mesh>
          </group>
        </group>
      ))}
      <group ref={homeG} visible={false}>
        <mesh ref={homeShell} renderOrder={2}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial transparent alphaTest={0.04} side={THREE.DoubleSide} onBeforeCompile={bendPatch} />
        </mesh>
        <group ref={homeBub} visible={false}>
          <mesh ref={homeArt} position={[0, 0, 0.01]} renderOrder={3}>
            <planeGeometry args={[1.7, 1.7]} />
            <meshBasicMaterial transparent alphaTest={0.04} onBeforeCompile={bendPatch} />
          </mesh>
          <mesh renderOrder={4} position={[0, 0, 0.03]}>
            <planeGeometry args={[3, 3]} />
            <meshBasicMaterial map={bubTex} transparent alphaTest={0.02} visible={!!bubTex} onBeforeCompile={bendPatch} />
          </mesh>
        </group>
      </group>
      <group ref={absorbG} visible={false}>
        <mesh renderOrder={4} position={[0, 0, 0.02]}>
          <planeGeometry args={[2.4, 2.4]} />
          <meshBasicMaterial map={bubTex} transparent alphaTest={0.02} fog={false} visible={!!bubTex} />
        </mesh>
        <mesh ref={absorbArt} position={[0, 0, 0.01]} renderOrder={4}>
          <planeGeometry args={[1.35, 1.35]} />
          <meshBasicMaterial transparent alphaTest={0.04} fog={false} />
        </mesh>
      </group>
      <group ref={me}>
        <mesh ref={meSub} scale={[3.6, 3.6, 1]} position={[0, 0.5, 0]} renderOrder={2}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[sea.sub]} transparent alphaTest={0.04} fog={false} side={THREE.DoubleSide} visible={!!tex[sea.sub]} />
        </mesh>
        <mesh ref={meBubble} scale={[2, 2, 1]} position={[0, 1.25, 0.08]} renderOrder={3}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[miniFront]} transparent alphaTest={0.04} fog={false} side={THREE.DoubleSide} visible={!!tex[miniFront]} />
        </mesh>
      </group>
      <group ref={bl}>
        <mesh ref={blClosed} renderOrder={4}>
          <planeGeometry args={[0.95, 0.95]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-closed.webp']} transparent alphaTest={0.05} fog={false} visible={!!tex['/ui/bluena/orb-closed.webp']} />
        </mesh>
        <mesh ref={blOpen} renderOrder={4} visible={false}>
          <planeGeometry args={[1.1, 1.1]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-open.webp']} transparent alphaTest={0.05} fog={false} />
        </mesh>
      </group>
      {brushTex ? (
        <>
          <instancedMesh ref={swirlBrush} args={[undefined, undefined, 24]} renderOrder={5} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} fog={false} />
          </instancedMesh>
          <instancedMesh ref={lines} args={[undefined, undefined, 22]} renderOrder={7} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} depthTest={false} fog={false} opacity={0.55} side={THREE.DoubleSide} />
          </instancedMesh>
          <instancedMesh ref={burst} args={[undefined, undefined, 36]} renderOrder={5} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} fog={false} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      ) : null}
      {bubTex ? (
        <>
          <instancedMesh ref={trailRef} args={[undefined, undefined, 22]} renderOrder={1} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={bubTex} transparent depthWrite={false} opacity={0.85} />
          </instancedMesh>
          <instancedMesh ref={bubbleRef} args={[undefined, undefined, Q.bubbles]} renderOrder={1} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={bubTex} transparent depthWrite={false} opacity={0.8} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendb'} />
          </instancedMesh>
        </>
      ) : null}
    </>
  );
}

export const SeaCanvas = memo(function SeaCanvas({ skin, st, inp, works, quality, mini, calm, paused, onView, onHome }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; robe?: string; quality: 'hi' | 'lo'; mini: number; calm: boolean; paused: boolean; onView: (v: TripView) => void; onHome?: () => void }) {
  const dpr: [number, number] = quality === 'hi' ? [1, 2] : [0.75, 1];
  return (
    <Canvas flat dpr={dpr} gl={{ antialias: quality === 'hi', alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: 260 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      <PauseWhenHidden paused={paused} />
      <World skin={skin} st={st} inp={inp} works={works} mini={mini} lo={quality === 'lo'} calm={calm} onView={onView} onHome={onHome} />
    </Canvas>
  );
});
