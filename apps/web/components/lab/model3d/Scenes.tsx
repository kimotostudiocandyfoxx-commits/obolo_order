'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { addSmoothNormals, cardMaterial, disposeProp, firstMesh, inkMaterial, instanceTint, paintMaterial, PROP_UNIFORMS, type Manifest, type PropEntry } from '@/lib/model3d/props';

/**
 * Lab scenes (client 2026-12-16): the pipeline's models placed the way the real scenes place them, at the real phone
 * size. jupiter = the trip corridor (fov 55, fog 34..90, flight 6.2/s toward -z, trees both sides, vines/islands high,
 * flower clusters low); uranus = the town street (shops both sides, lamp posts, balloons in the sky).
 * ?look=paint|raw  ?ink=0  ?sway=0  ?var=<suffix>  ?t=<seconds> freezes the camera for screenshots  ?impostor=1 far props as cards
 */
export type SceneId = 'jupiter' | 'uranus';
export type Look = { paint: boolean; ink: boolean; sway: number; variation: number; fog: boolean; far: boolean };

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

type Placement = { x: number; y: number; z: number; ry: number; s: number; ring?: number };
/** jupiter flies forward: props live on a ring of this length behind/ahead of the camera, so only what the fog still shows is drawn */
const RING = 96;
/** the ink line is drawn only this close (world units ahead of the camera) */
const INK_DISTANCE = 30;

function PropInstances({ planet, entry, placements, look, scale = 1, tintBase = 0 }: { planet: string; entry: PropEntry; placements: Placement[]; look: Look; scale?: number; tintBase?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ink = useRef<THREE.InstancedMesh>(null);
  const cardA = useRef<THREE.InstancedMesh>(null);
  const cardB = useRef<THREE.InstancedMesh>(null);
  const gl = useThree((s) => s.gl);
  const data = useMemo(() => ({ geo: null as THREE.BufferGeometry | null, map: null as THREE.Texture | null }), []);
  const sway = look.sway * (entry.instancing?.sway ?? 0);
  useEffect(() => {
    let alive = true;
    if (!entry.file) return;
    loader.load(`${entry.dir ?? `/models3d/${planet}`}/${entry.file}`, (g) => {
      if (!alive) return disposeProp(g.scene);
      const m = firstMesh(g.scene);
      if (!m || !mesh.current) return;
      g.scene.updateMatrixWorld(true);
      m.geometry.applyMatrix4(m.matrixWorld); // the file may carry a node scale
      addSmoothNormals(m.geometry);
      data.geo = m.geometry;
      data.map = (m.material as THREE.MeshStandardMaterial).map ?? null;
      const mat = look.paint ? paintMaterial(data.map, { sway }) : new THREE.MeshBasicMaterial({ map: data.map });
      mesh.current.geometry = m.geometry;
      mesh.current.material = mat;
      const dummy = new THREE.Object3D();
      placements.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.ry, 0);
        dummy.scale.setScalar(p.s * scale);
        dummy.updateMatrix();
        mesh.current!.setMatrixAt(i, dummy.matrix);
        mesh.current!.setColorAt(i, instanceTint(i + tintBase, look.variation));
        ink.current?.setMatrixAt(i, dummy.matrix);
      });
      mesh.current.count = placements.length;
      mesh.current.instanceMatrix.needsUpdate = true;
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
      if (ink.current && look.paint && look.ink) {
        ink.current.geometry = m.geometry;
        ink.current.material = inkMaterial({ sway, thickness: 0.004 });
        ink.current.count = placements.length;
        ink.current.instanceMatrix.needsUpdate = true;
      }
      mesh.current.frustumCulled = false;
      if (ink.current) ink.current.frustumCulled = false;
    });
    return () => {
      alive = false;
      data.geo?.dispose();
      data.map?.dispose();
      (mesh.current?.material as THREE.Material | undefined)?.dispose();
      (ink.current?.material as THREE.Material | undefined)?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet, entry.file, look.paint, look.ink, sway, gl]);
  const cardsOnly = !entry.file;
  const imp = look.far || cardsOnly ? entry.impostor : undefined;
  const cardGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(imp?.aspect ?? 1, 1);
    g.translate(0, entry.impostor?.hang ? -0.5 : 0.5, 0);
    return g;
  }, [imp?.aspect, entry.impostor?.hang]);
  useEffect(() => {
    if (!imp) return;
    const tl = new THREE.TextureLoader();
    const mk = (f: string) => {
      const t = tl.load(`${entry.dir ?? `/models3d/${planet}`}/${f}`);
      t.colorSpace = THREE.SRGBColorSpace;
      return cardMaterial(t, { sway: look.sway * (entry.instancing?.sway ?? 0), hang: imp.hang });
    };
    if (cardA.current) { cardA.current.material = mk(imp.cards[0]); cardA.current.frustumCulled = false; }
    if (cardB.current) { cardB.current.material = mk(imp.cards[1]); cardB.current.frustumCulled = false; }
    return () => {
      for (const c of [cardA.current, cardB.current]) {
        const m = c?.material as THREE.MeshBasicMaterial | undefined;
        m?.map?.dispose();
        m?.dispose();
      }
    };
  }, [imp, planet, look.sway]);
  const dummy2 = useMemo(() => new THREE.Object3D(), []);
  const dummy3 = useMemo(() => new THREE.Object3D(), []);
  useFrame((st) => {
    const im = mesh.current;
    if (!im || !placements.some((p) => p.ring)) return;
    if (!cardsOnly && !im.geometry?.attributes?.position) return;
    const cz = st.camera.position.z;
    let nNear = 0;
    let nFar = 0;
    let nInk = 0;
    placements.forEach((p) => {
      const z = p.ring ? cz + 8 - (((cz + 8 - p.z) % p.ring) + p.ring) % p.ring : p.z;
      const ry = p.ry + (p.ring ? Math.floor((cz - p.z) / p.ring) * 1.7 : 0);
      const far = !!imp && (cardsOnly || (!!p.ring && cz - z > imp.switchDistance));
      dummy2.position.set(p.x, p.y, z);
      dummy2.rotation.set(0, ry, 0);
      dummy2.scale.setScalar(p.s * scale);
      dummy2.updateMatrix();
      if (!far) {
        im.setMatrixAt(nNear, dummy2.matrix);
        // the inked hull doubles the triangles: only the props close enough for the line to be seen get it
        if (ink.current && cz - z < INK_DISTANCE) ink.current.setMatrixAt(nInk++, dummy2.matrix);
        nNear++;
      } else if (cardA.current && cardB.current) {
        cardA.current.setMatrixAt(nFar, dummy2.matrix);
        dummy3.copy(dummy2);
        dummy3.rotation.y += Math.PI / 2;
        dummy3.updateMatrix();
        cardB.current.setMatrixAt(nFar, dummy3.matrix);
        nFar++;
      }
    });
    im.count = nNear;
    if (ink.current) ink.current.count = nInk;
    if (cardA.current && cardB.current) {
      cardA.current.count = cardB.current.count = nFar;
      cardA.current.instanceMatrix.needsUpdate = cardB.current.instanceMatrix.needsUpdate = true;
    }
    im.instanceMatrix.needsUpdate = true;
    if (ink.current) ink.current.instanceMatrix.needsUpdate = true;
  });
  const n = placements.length;
  return (
    <>
      <instancedMesh ref={mesh} args={[undefined, undefined, n]} />
      {look.paint && look.ink ? <instancedMesh ref={ink} args={[undefined, undefined, n]} /> : <group />}
      {imp ? <instancedMesh ref={cardA} args={[cardGeo, undefined, n]} /> : null}
      {imp ? <instancedMesh ref={cardB} args={[cardGeo, undefined, n]} /> : null}
    </>
  );
}

function rnd(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** camera: forward flight (jupiter) or a slow dolly along the street (uranus); frozen at ?t */
function Rig({ scene, freeze, onFps }: { scene: SceneId; freeze: number | null; onFps: (s: string) => void }) {
  const { camera, gl } = useThree();
  const t0 = useRef(0);
  const acc = useRef({ n: 0, t: 0 });
  useFrame((st, dt) => {
    PROP_UNIFORMS.uTime.value = st.clock.elapsedTime;
    const t = freeze ?? st.clock.elapsedTime;
    if (scene === 'jupiter') {
      const z = -t * 6.2;
      camera.position.set(Math.sin(t * 0.3) * 1.2, 3.2 + Math.sin(t * 0.5) * 0.4, z);
      camera.lookAt(camera.position.x * 0.5, 3.4, z - 20);
    } else {
      const z = 6 - (t * 1.2) % 40;
      camera.position.set(0, 2.6, z);
      camera.lookAt(0, 2.0, z - 16);
    }
    acc.current.n++;
    acc.current.t += dt;
    if (acc.current.t > 1) {
      const i = gl.info;
      onFps(`${Math.round(acc.current.n / acc.current.t)} fps · ${i.render.calls} draws · ${Math.round(i.render.triangles / 1000)}k tris`);
      acc.current = { n: 0, t: 0 };
    }
  });
  void t0;
  return null;
}

export function ModelScene({ planet, manifest, scene, look, freeze, suffix, onFps }: { planet: string; manifest: Manifest; scene: SceneId; look: Look; freeze: number | null; suffix: string; onFps: (s: string) => void }) {
  // C (and the cards-only D props) are the shipped models, whose names carry no suffix; A and B are the lab's comparison variants
  const pick = (m: PropEntry) => (suffix === '-C' ? !/-(A|B)$/.test(m.name) : m.name.endsWith(suffix));
  const by = (kind: string) => manifest.models.find((m) => m.kind === kind && pick(m)) ?? manifest.models.find((m) => m.kind === kind && !/-(A|B)$/.test(m.name));
  const lay = useMemo(() => {
    const r = rnd(11);
    const out: Record<string, Placement[]> = {};
    if (scene === 'jupiter') {
      out.tree = []; out.vine = []; out.island = []; out.flowers = [];
      for (let k = 0; k < 6; k++) for (const side of [-1, 1]) out.tree.push({ x: side * (7 + r() * 6), y: 0, z: -k * 16 - r() * 4, ry: r() * 6.28, s: 14 + r() * 5, ring: RING });
      for (let k = 0; k < 4; k++) out.vine.push({ x: (r() - 0.5) * 14, y: 9 + r() * 3, z: -k * 24, ry: r() * 6.28, s: 7, ring: RING });
      for (let k = 0; k < 2; k++) out.island.push({ x: (r() < 0.5 ? -1 : 1) * (9 + r() * 9), y: 11 + r() * 4, z: -k * 48 - 10, ry: r() * 6.28, s: 6, ring: RING });
      for (let k = 0; k < 9; k++) out.flowers.push({ x: (r() < 0.5 ? -1 : 1) * (4 + r() * 5), y: 0, z: -k * 10.6, ry: r() * 6.28, s: 2.2, ring: RING });
    } else {
      out.shop = []; out.lamp = []; out.balloon = [];
      for (let k = 0; k < 8; k++) for (const side of [-1, 1]) out.shop.push({ x: side * 6.2, y: 0, z: 2 - k * 8.6, ry: side * -Math.PI / 2 + (r() - 0.5) * 0.15, s: 6.2 + r() * 1.2 });
      for (let k = 0; k < 16; k++) for (const side of [-1, 1]) out.lamp.push({ x: side * 2.6, y: 0, z: 4 - k * 4.3, ry: 0, s: 3.2 });
      for (let k = 0; k < 8; k++) out.balloon.push({ x: (r() - 0.5) * 30, y: 9 + r() * 8, z: -10 - k * 9, ry: r() * 6.28, s: 4 + r() * 2 });
    }
    return out;
  }, [scene]);
  const bg = scene === 'jupiter' ? '#f3dba8' : '#cfdcf5';
  const fog = scene === 'jupiter' ? '#d3c88c' : '#d9e2f6';
  return (
    <Canvas flat dpr={1} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: 220 }} style={{ position: 'absolute', inset: 0 }}>
      <color attach="background" args={[bg]} />
      {look.fog ? <fog attach="fog" args={[fog, 34, 90]} /> : null}
      <hemisphereLight args={['#fff6e0', '#8a6f9a', 1.6]} />
      <directionalLight position={[6, 12, 8]} intensity={1.6} color="#fff0d0" />
      <Rig scene={scene} freeze={freeze} onFps={onFps} />
      {scene === 'uranus' ? (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0, -30]}>
          <planeGeometry args={[40, 200]} />
          <meshBasicMaterial color="#efe3cf" />
        </mesh>
      ) : null}
      {Object.entries(lay).map(([kind, pl]) => {
        const e = by(kind);
        return e ? <PropInstances key={kind + e.name} planet={planet} entry={e} placements={pl} look={look} scale={e.size[1] > 0 ? 1 / e.size[1] : 1} tintBase={kind.length * 7} /> : null;
      })}
    </Canvas>
  );
}
