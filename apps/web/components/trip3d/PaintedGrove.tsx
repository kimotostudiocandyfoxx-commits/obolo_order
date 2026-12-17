'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { bendCompile } from '@/lib/trip3d/bend';
import type { SphereTripState } from '@/lib/trip3d/engineSphere';
import type { TripSkin } from '@/lib/trip3d/skins';
import { localYaw, offsetDir, toLocal } from '@/lib/trip3d/world';

/**
 * Look A (R107 painterly direction): painted tree ILLUSTRATIONS (generated art, brush-stroke oil look) stand round the planet as a far
 * grove — each one two crossed planes (never a camera-facing card), planet-fixed (positions from a fixed hash round My Tree, yaw kept
 * rigid with localYaw). Non-interactive background life; a grove tree shrinks away as you come within ~40 units so the live category
 * trees take over the foreground. One instanced mesh per picture: a handful of draw calls.
 */
const N = 28;
const SRC = ['a', 'b', 'c', 'd'].map((k) => `/lab/trip-jupiter/trees/tree-${k}.webp`);
const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function PaintedGrove({ st, skin }: { st: SphereTripState; skin: TripSkin }) {
  const { camera } = useThree();
  const R = skin.sphere!.R;
  const home = st.world.home().dir;
  const ringR = skin.sphere!.ringR ?? 24;
  const spots = useMemo(() => {
    const out: { dir: ReturnType<typeof offsetDir>; pic: number; h: number; yaw: number }[] = [];
    let s = 91;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) {
      const az = r() * Math.PI * 2;
      const d = ringR + 34 + r() * 120;
      out.push({ dir: offsetDir(home, az, d, R), pic: i % 4, h: 24 + r() * 20, yaw: r() * Math.PI });
    }
    return out;
  }, [home, R, ringR]);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const mats = useMemo(
    () =>
      SRC.map((src) => {
        const m = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, opacity: 1, visible: false });
        new THREE.TextureLoader().load(
          src,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 4;
            m.map = t;
            m.visible = true;
            m.needsUpdate = true;
          },
          undefined,
          () => undefined,
        );
        m.onBeforeCompile = bendCompile;
        m.customProgramCacheKey = () => 'bendgrove';
        return m;
      }),
    [],
  );
  useEffect(() => () => mats.forEach((m) => { m.map?.dispose(); m.dispose(); }), [mats]);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), tl: { x: 0, z: 0, arc: 0 }, Y: new THREE.Vector3(0, 1, 0) }), []);
  useFrame(() => {
    const cam = camera.position;
    const cnt = [0, 0, 0, 0];
    for (const sp of spots) {
      const L = toLocal(st.frame, sp.dir, R, tmp.tl);
      const d = Math.hypot(L.x - cam.x, L.z - cam.z);
      if (d > 260) continue;
      const k = smooth(34, 52, d);
      if (k <= 0.02) continue;
      const im = refs.current[sp.pic];
      if (!im || cnt[sp.pic] >= N) continue;
      const yaw = sp.yaw + localYaw(st.frame, sp.dir, R);
      const h = sp.h * k;
      for (let c = 0; c < 2; c++) {
        // two crossed planes (rigid, world-fixed): each slot takes both
        if (cnt[sp.pic] >= N * 2) break;
        tmp.p.set(L.x, 0, L.z);
        tmp.q.setFromAxisAngle(tmp.Y, yaw + c * Math.PI * 0.5);
        tmp.s.set(h, h, h);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(cnt[sp.pic]++, tmp.m);
      }
    }
    refs.current.forEach((im, i) => {
      if (!im) return;
      im.count = cnt[i];
      im.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {mats.map((m, i) => (
        <instancedMesh key={i} ref={(im) => void (refs.current[i] = im)} args={[geo, m, N * 2]} frustumCulled={false} renderOrder={-2} />
      ))}
    </>
  );
}
