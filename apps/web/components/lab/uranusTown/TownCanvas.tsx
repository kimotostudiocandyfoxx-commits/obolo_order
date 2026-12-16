'use client';

import { Billboard, Clone, Instance, Instances, useGLTF, useTexture } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { CAM_BACK, CAM_UP, PLAZA_R, SHOP_H, STREET_HW, STREET_L, doorOf, shopSpots, type Quality, type TownLayout, type TownScene } from './townScene';

/**
 * The sky town drawn with React Three Fiber + drei (client 2026-12-16: 3D only for special outings — this whole file
 * and three.js load when you enter the town and are disposed when you leave; design/spec/uranus-town.md §9).
 *
 * Everything is a painted picture standing in a real 3D town: unlit (MeshBasicMaterial), sRGB textures, no tone mapping
 * (`flat`), the output encoded once — the painting's own colours. The frame loop is driven from outside
 * (frameloop="never"): TownLab's one loop moves the walker, then `draw()` advances this canvas, so there is one clock
 * and the recorder can ask for exact frames.
 */
export type World = { t: number; dt: number; x: number; z: number; bob: number; flip: boolean };

const url = (base: string, src: string) => (src.startsWith('/') ? src : `${base}/${src}`);
/** set once: this runs again on every React re-render, and a needless `needsUpdate` would upload every picture again */
const srgb = (t: THREE.Texture, aniso: number) => {
  if (t.colorSpace === THREE.SRGBColorSpace && t.anisotropy === aniso) return t;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
};
/** a small seeded random, so the town is the same every visit */
const seeded = (s0: number) => () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);

/** a painted cut-out standing on the ground: its foot at y = 0 */
function Card({ map, aspect, h, opacity, depthWrite = true, alphaTest = 0.35, matRef }: { map: THREE.Texture; aspect: number; h: number; opacity?: number; depthWrite?: boolean; alphaTest?: number; matRef?: RefObject<THREE.MeshBasicMaterial | null> }) {
  return (
    <mesh position={[0, h / 2, 0]}>
      <planeGeometry args={[h * aspect, h]} />
      <meshBasicMaterial ref={matRef} map={map} transparent alphaTest={alphaTest} depthWrite={depthWrite} opacity={opacity ?? 1} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Ground({ floor }: { floor: THREE.Texture }) {
  const TILE = 1.7;
  const PAVE_R = PLAZA_R + 9;
  const STREET_W = STREET_HW * 2 + 10;
  const PAVE_L = STREET_L + 50;
  const [plaza, street, mouth] = useMemo(() => {
    const mk = (rx: number, ry: number) => {
      const t = floor.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.needsUpdate = true;
      return t;
    };
    return [mk((PAVE_R * 2) / TILE, (PAVE_R * 2) / TILE), mk(STREET_W / TILE, PAVE_L / TILE), mk(4.7 / TILE, 9 / TILE)];
  }, [floor, PAVE_R, STREET_W, PAVE_L]);
  return (
    <>
      {/* the paving reaches well past where you can walk (the camera stands behind you, outside the walkable disc) */}
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[PAVE_R, 72]} />
        <meshBasicMaterial map={plaza} />
      </mesh>
      {/* wide enough to carry the shops; it runs on into the haze (no hard end on the horizon) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -PLAZA_R - PAVE_L / 2 + 1]}>
        <planeGeometry args={[STREET_W, PAVE_L]} />
        <meshBasicMaterial map={street} />
      </mesh>
      {/* the other streets' mouths (dressed, closed for now) */}
      {MOUTHS.map((a) => (
        <mesh key={a} rotation={[-Math.PI / 2, 0, -a]} position={[Math.sin(a) * (PLAZA_R + 3.6), 0.001, -Math.cos(a) * (PLAZA_R + 3.6)]}>
          <planeGeometry args={[4.7, 9]} />
          <meshBasicMaterial map={mouth} />
        </mesh>
      ))}
    </>
  );
}
const MOUTHS = [-120, -60, 60, 120].map((d) => (d * Math.PI) / 180);

/** the sky panorama: a fixed distance up the main street (the camera never turns), its horizon on the eye line */
function Sky({ map }: { map: THREE.Texture }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m) return;
    const cam = camera as THREE.PerspectiveCamera;
    const D = 120;
    const sh = 2 * D * Math.tan(((cam.fov / 2) * Math.PI) / 180) * 1.6;
    m.scale.set(sh * 1.6, sh, 1);
    m.position.set(cam.position.x * 0.7, cam.position.y + sh * 0.1, cam.position.z - D);
  });
  return (
    <mesh ref={ref} renderOrder={-10}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} fog={false} depthWrite={false} />
    </mesh>
  );
}

function Clouds({ maps, lay, hi, world }: { maps: THREE.Texture[]; lay: TownLayout; hi: boolean; world: RefObject<World> }) {
  const list = useMemo(() => {
    const rnd = seeded(11);
    return Array.from({ length: hi ? 20 : 12 }, (_, k) => {
      const ci = k % lay.clouds.length;
      const s = 3 + rnd() * 4;
      const a = rnd() * Math.PI * 2;
      const r = PLAZA_R + 6 + rnd() * 18;
      return { ci, s, x: Math.sin(a) * r, z: -Math.cos(a) * r - 8, y: -3.4 - s * 0.5 - rnd() * 1.2, d: 0.05 + rnd() * 0.1 };
    });
  }, [hi, lay.clouds.length]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = world.current.t;
    list.forEach((c, i) => refs.current[i]?.position.set(c.x + Math.sin(t * c.d + c.s) * 0.8, c.y, c.z));
  });
  return (
    <>
      {list.map((c, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} renderOrder={-5}>
          <Card map={maps[c.ci]} aspect={lay.clouds[c.ci].aspect} h={c.s} opacity={0.95} depthWrite={false} alphaTest={0} />
        </group>
      ))}
    </>
  );
}

/** balloons over the town (the home lab's painted balloon model, unlit) */
function Balloons({ hi, world }: { hi: boolean; world: RefObject<World> }) {
  const { scene: src } = useGLTF('/lab/uranus3d/smallballoon.glb');
  const { proto, size } = useMemo(() => {
    const p = src.clone(true);
    p.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as THREE.MeshStandardMaterial;
      if (old.map) old.map.colorSpace = THREE.SRGBColorSpace;
      mesh.material = new THREE.MeshBasicMaterial({ map: old.map ?? null, color: new THREE.Color(1.08, 1.04, 1.02) });
    });
    const box = new THREE.Box3().setFromObject(p);
    p.position.sub(box.getCenter(new THREE.Vector3()));
    return { proto: p, size: box.getSize(new THREE.Vector3()) };
  }, [src]);
  const list = useMemo(() => {
    const rnd = seeded(23);
    return Array.from({ length: hi ? 6 : 3 }, () => {
      const sc = (1.2 + rnd() * 1.2) / size.y;
      const a = rnd() * Math.PI * 2;
      const r = 6 + rnd() * 16;
      return { sc, x: Math.sin(a) * r, z: -Math.cos(a) * r - 10, y: 7 + rnd() * 6, ph: rnd() * 6 };
    });
  }, [hi, size.y]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = world.current.t;
    list.forEach((b, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.set(b.x + Math.sin(t * 0.15 + b.ph) * 0.6, b.y + Math.sin(t * 0.5 + b.ph) * 0.25, b.z);
      g.rotation.set(0.04 * Math.sin(t * 0.4 + b.ph), t * 0.12 + b.ph, 0);
    });
  });
  return (
    <>
      {list.map((b, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} scale={b.sc}>
          <Clone object={proto} />
        </group>
      ))}
    </>
  );
}

/** other shoppers strolling in the plaza (painted minis, whole sprites, on slow circles) */
function Strollers({ maps, lay, hi, world }: { maps: THREE.Texture[]; lay: TownLayout; hi: boolean; world: RefObject<World> }) {
  const list = useMemo(() => {
    const rnd = seeded(5);
    return Array.from({ length: hi ? 6 : 4 }, (_, k) => ({ mi: (k * 3 + 2) % lay.minis.length, r: 3 + (k % 3) * 1.3, a: (k / 6) * Math.PI * 2, v: (k % 2 ? 1 : -1) * (0.09 + rnd() * 0.06), ph: rnd() * 6 }));
  }, [hi, lay.minis.length]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const mats = useRef(list.map(() => ({ current: null as THREE.MeshBasicMaterial | null })));
  useFrame(({ camera }) => {
    const { t, dt } = world.current;
    list.forEach((s, i) => {
      const g = groups.current[i];
      if (!g) return;
      s.a += s.v * dt;
      const sx = Math.sin(s.a) * s.r;
      const sz = -Math.cos(s.a) * s.r;
      g.position.set(sx, 0.05 * Math.abs(Math.sin(t * 5 + s.ph)), sz);
      g.rotation.z = 0.04 * Math.sin(t * 5 + s.ph);
      // a shopper the camera comes close to steps out of the way (fades), never filling the screen
      const dc = Math.hypot(sx - camera.position.x, sz - camera.position.z);
      const op = Math.max(0, Math.min(1, (dc - 4.4) / 1.6));
      const m = mats.current[i].current;
      if (m) {
        m.alphaTest = op < 1 ? 0.02 : 0.35;
        m.opacity = op;
      }
      g.visible = op > 0.02;
    });
  });
  return (
    <>
      {list.map((s, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)}>
          <Card map={maps[s.mi]} aspect={lay.minis[s.mi].aspect} h={0.95} matRef={mats.current[i]} />
        </group>
      ))}
    </>
  );
}

/** each shop's keeper: the maker's painted mini beside the door; waves when you come near */
function Keepers({ maps, lay, world }: { maps: THREE.Texture[]; lay: TownLayout; world: RefObject<World> }) {
  const spots = useMemo(() => shopSpots(lay.shops.length), [lay.shops.length]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const { t, x, z } = world.current;
    spots.forEach((_, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.y = 0.04 * Math.abs(Math.sin(t * 2 + i));
      const near = Math.hypot(g.position.x - x, g.position.z - z) < 4.2;
      g.rotation.z = (near ? 0.16 : 0.03) * Math.sin(t * (near ? 7 : 3) + i);
    });
  });
  return (
    <>
      {spots.map((sp, i) => {
        const mi = i % lay.minis.length;
        return (
          <group key={i} ref={(g) => void (refs.current[i] = g)} position={[sp.side * (STREET_HW + 0.55), 0, sp.z + 1.5]}>
            <Card map={maps[mi]} aspect={lay.minis[mi].aspect} h={1.0} />
          </group>
        );
      })}
    </>
  );
}

/** the walker: the 2D rig figure painted into its own canvas every frame, on a card; and a soft ink shadow under them */
function Walker({ canvas, world }: { canvas: HTMLCanvasElement; world: RefObject<World> }) {
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }, [canvas]);
  const shadow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grd.addColorStop(0, 'rgba(70,40,80,0.42)');
    grd.addColorStop(1, 'rgba(70,40,80,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => (tex.dispose(), shadow.dispose()), [tex, shadow]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // the rig canvas is premultiplied: un-premultiply, then encode for the screen like every other picture
        fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main(){ vec4 c = texture2D(uMap, vUv); if (c.a < 0.45) discard; gl_FragColor = vec4(c.rgb / c.a, c.a);\n#include <colorspace_fragment>\n}',
        transparent: true,
        depthWrite: false,
      }),
    [tex],
  );
  const H = 1.55 / 0.95;
  const g = useRef<THREE.Group>(null);
  const sh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const { x, z, flip } = world.current;
    g.current?.position.set(x, 0, z);
    g.current?.scale.set(flip ? -1 : 1, 1, 1);
    sh.current?.position.set(x, 0.01, z);
    tex.needsUpdate = true;
  });
  return (
    <>
      <group ref={g}>
        <mesh position={[0, H / 2, 0]} renderOrder={50} material={mat}>
          <planeGeometry args={[(H * canvas.width) / canvas.height, H]} />
        </mesh>
      </group>
      <mesh ref={sh} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.1, 0.55]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

function Town({ lay, base, walker, quality, world, onReady }: { lay: TownLayout; base: string; walker: HTMLCanvasElement; quality: Quality; world: RefObject<World>; onReady: (sc: TownScene) => void }) {
  const hi = quality === 'hi';
  const { gl, camera, size, advance, raycaster } = useThree();
  const aniso = Math.min(hi ? 8 : 4, gl.capabilities.getMaxAnisotropy());
  const prep = (t: THREE.Texture | THREE.Texture[]) => void (Array.isArray(t) ? t : [t]).forEach((x) => srgb(x, aniso));
  const [sky, floor, fountain, lamp, planter, bunting] = useTexture([lay.sky, lay.floor, lay.fountain.src, lay.lamp.src, lay.planter.src, lay.bunting.src].map((s) => url(base, s)), prep);
  const shopMaps = useTexture(lay.shops.map((s) => url(base, s.src)), prep);
  const miniMaps = useTexture(lay.minis.map((s) => url(base, s.src)), prep);
  const cloudMaps = useTexture(lay.clouds.map((s) => url(base, s.src)), prep);
  // leaving the town frees its pictures and the balloon model (R3F disposes the renderer and the scene itself on unmount;
  // drei's loaders keep a cache, which is emptied here so nothing of the town stays in memory at home or in chat)
  useEffect(
    () => () => {
      const all = [lay.sky, lay.floor, lay.fountain.src, lay.lamp.src, lay.planter.src, lay.bunting.src, ...lay.shops.map((s) => s.src), ...lay.minis.map((s) => s.src), ...lay.clouds.map((s) => s.src)].map((s) => url(base, s));
      for (const t of [sky, floor, fountain, lamp, planter, bunting, ...shopMaps, ...miniMaps, ...cloudMaps]) t.dispose();
      useTexture.clear(all);
      useGLTF.clear('/lab/uranus3d/smallballoon.glb');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const spots = useMemo(() => shopSpots(lay.shops.length), [lay.shops.length]);
  const shopRefs = useRef<(THREE.Mesh | null)[]>([]);

  const lampSpots = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.31;
      const x = Math.sin(a) * (PLAZA_R + 0.35);
      const z = -Math.cos(a) * (PLAZA_R + 0.35);
      // not on the street's mouth, and none on the near (camera) side, where they would stand between you and the camera
      if ((Math.abs(x) < STREET_HW + 0.8 && z < 0) || z > -1.5) continue;
      out.push([x, z]);
    }
    // street lamps halfway between the shops (never in front of a shop front)
    for (let k = 0; k < 4; k++) for (const side of [-1, 1]) out.push([side * (STREET_HW + 0.45), -PLAZA_R - 4.2 + 4.3 - k * 8.6 - 8.6]);
    return out;
  }, []);

  // a phone held upright needs a wider view to see the shops on both sides of the street
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width / size.height < 0.8 ? 64 : 46;
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  // the camera follows smoothly from behind and above (it never turns: up the street is always "up")
  const camPos = useRef(new THREE.Vector3(0, CAM_UP, CAM_BACK + 5.2));
  const camLook = useRef(new THREE.Vector3(0, 1.35, 0.6));
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const { dt, x, z, bob } = world.current;
    const k = dt > 0 ? 1 - Math.exp(-dt * 3.2) : 1;
    camPos.current.lerp(tmp.set(x * 0.82, CAM_UP + 0.03 * Math.abs(Math.sin(bob * Math.PI)), z + CAM_BACK), k);
    // upright phone: look a little higher, so you stand in the lower third and see more of the street ahead
    camLook.current.lerp(tmp.set(x * 0.9, size.width / size.height < 0.8 ? 2.15 : 1.35, z - 4.6), k);
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);
    camera.updateMatrixWorld();
  }, -1);

  // what TownLab's loop needs from the scene
  const sizeRef = useRef(size);
  sizeRef.current = size;
  useEffect(() => {
    const ndc = new THREE.Vector2();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const v = new THREE.Vector3();
    const aim = (sx: number, sy: number) => raycaster.setFromCamera(ndc.set((sx / sizeRef.current.width) * 2 - 1, -(sy / sizeRef.current.height) * 2 + 1), camera);
    onReady({
      resize: () => {},
      draw: (t, x, z, bob, flip) => {
        const w = world.current;
        w.dt = Math.max(0, Math.min(0.1, t - w.t));
        Object.assign(w, { t, x, z, bob, flip });
        advance(t * 1000);
      },
      ground: (sx, sy) => {
        aim(sx, sy);
        return raycaster.ray.intersectPlane(ground, hit) ? [hit.x, hit.z] : null;
      },
      screen: (x, y, z) => {
        v.set(x, y, z).project(camera);
        return [((v.x + 1) / 2) * sizeRef.current.width, ((1 - v.y) / 2) * sizeRef.current.height];
      },
      pickShop: (sx, sy) => {
        aim(sx, sy);
        const hits = raycaster.intersectObjects(shopRefs.current.filter(Boolean) as THREE.Mesh[], false);
        return hits.length ? (hits[0].object.userData.i as number) : null;
      },
      door: (i) => doorOf(lay.shops.length, i),
      info: () => `${lay.shops.length} shops · r3f · ${quality} · ${sizeRef.current.width}×${sizeRef.current.height} · px ${gl.getPixelRatio().toFixed(2)} · ${gl.info.render.calls} calls · ${Math.round(gl.info.render.triangles / 1000)}k tris`,
      dispose: () => {},
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const FOUNT_H = 4.6;
  const LAMP_H = 3.2;
  const BW = STREET_HW * 2 + 2.6;
  return (
    <>
      <color attach="background" args={[lay.haze]} />
      <fog attach="fog" args={[lay.haze, 30, 80]} />
      <Sky map={sky} />
      <Ground floor={floor} />
      {/* the fountain at the plaza's heart: its base sits on the plaza (what is painted under the base sinks below the paving) */}
      <Billboard lockX lockZ position={[0, -(1 - (lay.fountain.sill ?? 1)) * FOUNT_H, 0]}>
        <Card map={fountain} aspect={lay.fountain.aspect} h={FOUNT_H} />
      </Billboard>
      {/* shop fronts along the main street, turned toward the plaza so they read as you come */}
      {spots.map((sp, i) => {
        const L = lay.shops[i];
        return (
          <mesh key={i} ref={(m) => void (shopRefs.current[i] = m)} userData={{ i }} position={[sp.x, -(1 - (L.sill ?? 1)) * SHOP_H + SHOP_H / 2, sp.z]} rotation-y={-sp.side * 0.78}>
            <planeGeometry args={[SHOP_H * L.aspect, SHOP_H]} />
            <meshBasicMaterial map={shopMaps[i]} transparent alphaTest={0.35} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
      {/* lamps round the plaza and along the street: one draw call */}
      <Instances limit={lampSpots.length} frustumCulled={false}>
        <planeGeometry args={[LAMP_H * lay.lamp.aspect, LAMP_H]} />
        <meshBasicMaterial map={lamp} transparent alphaTest={0.35} side={THREE.DoubleSide} />
        {lampSpots.map(([x, z], i) => (
          <Instance key={i} position={[x, LAMP_H / 2, z]} />
        ))}
      </Instances>
      {/* planters closing the other streets */}
      <Instances limit={MOUTHS.length} frustumCulled={false}>
        <planeGeometry args={[0.9 * lay.planter.aspect, 0.9]} />
        <meshBasicMaterial map={planter} transparent alphaTest={0.35} side={THREE.DoubleSide} />
        {MOUTHS.map((a) => (
          <Instance key={a} position={[Math.sin(a) * (PLAZA_R + 0.4), 0.45, -Math.cos(a) * (PLAZA_R + 0.4)]} rotation={[0, -a, 0]} />
        ))}
      </Instances>
      {/* bunting over the main street */}
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[0, 4.3, -PLAZA_R - 2 - k * 8.6]}>
          <planeGeometry args={[BW, BW / lay.bunting.aspect]} />
          <meshBasicMaterial map={bunting} transparent alphaTest={0.3} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Clouds maps={cloudMaps} lay={lay} hi={hi} world={world} />
      <Suspense fallback={null}>
        <Balloons hi={hi} world={world} />
      </Suspense>
      <Strollers maps={miniMaps} lay={lay} hi={hi} world={world} />
      <Keepers maps={miniMaps} lay={lay} world={world} />
      <Walker canvas={walker} world={world} />
    </>
  );
}

/**
 * The resolution follows the real frame time: looked at every 1.5 s, a step down when frames take over 24 ms, a step up
 * under 14 ms. (drei's PerformanceMonitor was tried first: it took over 8 s to come down two steps on a slow machine.)
 */
function Adapt({ min, max, set }: { min: number; max: number; set: (f: (d: number) => number) => void }) {
  const s = useRef({ last: 0, at: 0, ft: 16 });
  useFrame(() => {
    const now = performance.now();
    const a = s.current;
    const d = now - a.last;
    a.last = now;
    if (d > 0 && d < 500) a.ft += (d - a.ft) * 0.05;
    if (!a.at) a.at = now;
    if (now - a.at < 1500) return;
    a.at = now;
    if (a.ft > 24) set((p) => Math.max(min, p - 0.25));
    else if (a.ft < 14) set((p) => Math.min(max, p + 0.25));
  });
  return null;
}

/**
 * The town's canvas. `onReady` hands TownLab the scene's handle once every picture is loaded. The resolution steps down
 * by itself on a slow phone and back up on a fast one; `adapt=false` for the recorder.
 */
export const TownCanvas = memo(function TownCanvas({ lay, base, walker, quality, adapt, onReady }: { lay: TownLayout; base: string; walker: HTMLCanvasElement; quality: Quality; adapt: boolean; onReady: (sc: TownScene) => void }) {
  const hi = quality === 'hi';
  const world = useRef<World>({ t: 0, dt: 0, x: 0, z: 5.2, bob: 0, flip: false });
  const prMax = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, hi ? 2 : 1.25);
  const prMin = hi ? 1 : 0.7;
  const [dpr, setDpr] = useState(Math.min(prMax, hi ? 1.75 : 1));
  return (
    <Canvas flat frameloop="never" dpr={dpr} gl={{ antialias: hi, alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 50, near: 0.1, far: 260 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      {adapt ? <Adapt min={prMin} max={prMax} set={setDpr} /> : null}
      <Suspense fallback={null}>
        <Town lay={lay} base={base} walker={walker} quality={quality} world={world} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
});
