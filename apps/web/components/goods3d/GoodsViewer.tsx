'use client';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js';
import { addGoodsLights, frameDistance } from '@/lib/goods3d/scene';
import { goodsObject, loadArt, type GoodsSource } from '@/lib/goods3d/source';
import { disposeGoods } from '@/lib/goods3d/templates';

/**
 * 3D goods (client 2026-12-16): the shared viewer — a member taps a goods item and turns it in their fingers.
 * Drag to turn (with inertia), pinch or wheel to zoom, double-tap to go back to the start; on arrival the item swings
 * round once and then turns slowly by itself until it is touched. Painted-look light, no glow, no tone mapping. Import
 * it with next/dynamic (ssr: false) so three.js and R3F load only where an item is opened.
 */

export { goodsObject, loadArt, type GoodsSource };

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function Stage({ item, resetKey }: { item: THREE.Object3D; resetKey: number }) {
  const { scene, camera, size } = useThree();
  const controls = useRef<OrbitControlsImpl>(null);
  const holder = useRef<THREE.Group>(null);
  const arrive = useRef(0);
  const back = useRef<{ t: number; from: THREE.Vector3 } | null>(null);
  const [auto, setAuto] = useState(true);
  const home = useRef(new THREE.Vector3());

  useEffect(() => {
    const lights = addGoodsLights(scene);
    return () => lights.forEach((l) => scene.remove(l));
  }, [scene]);

  // frame the item once it is in place
  useEffect(() => {
    if (!holder.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const { distance, center } = frameDistance(holder.current, cam.fov, size.width / size.height, 1.08);
    home.current.set(center.x, center.y + distance * 0.06, center.z + distance);
    cam.position.copy(home.current);
    cam.near = distance / 50;
    cam.far = distance * 20;
    cam.updateProjectionMatrix();
    if (controls.current) {
      controls.current.target.copy(center);
      controls.current.minDistance = distance * 0.45;
      controls.current.maxDistance = distance * 1.8;
      controls.current.update();
    }
    arrive.current = performance.now();
    setAuto(true);
  }, [item, camera, size.width, size.height]);

  // double-tap: glide back to the start
  useEffect(() => {
    if (resetKey) back.current = { t: performance.now(), from: camera.position.clone() };
  }, [resetKey, camera]);

  useFrame(() => {
    const h = holder.current;
    if (!h) return;
    const t = (performance.now() - arrive.current) / 1100;
    // arrival: a swing from the side and a small grow, once
    if (t < 1) {
      const e = ease(t);
      h.rotation.y = (1 - e) * -1.25;
      h.scale.setScalar(0.86 + 0.14 * e);
    } else if (h.scale.x !== 1) {
      h.rotation.y = 0;
      h.scale.setScalar(1);
    }
    if (back.current) {
      const k = ease((performance.now() - back.current.t) / 420);
      camera.position.lerpVectors(back.current.from, home.current, k);
      if (k >= 1) back.current = null;
    }
    controls.current?.update();
  });

  return (
    <>
      <group ref={holder}>
        <primitive object={item} />
      </group>
      <OrbitControls
        ref={controls as never}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.075}
        rotateSpeed={0.85}
        zoomSpeed={0.8}
        autoRotate={auto}
        autoRotateSpeed={0.9}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI - 0.6}
        onStart={() => setAuto(false)}
      />
    </>
  );
}

/** paper grain over the 3D view: the same quiet texture as our painted screens */
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0.09 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

export function GoodsViewer({ source, className = '', onReady, onError }: { source: GoodsSource; className?: string; onReady?: () => void; onError?: (e: Error) => void }) {
  const [item, setItem] = useState<THREE.Object3D | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [visible, setVisible] = useState(true);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const key = useMemo(() => JSON.stringify(source), [source]);

  useEffect(() => {
    let alive = true;
    let made: THREE.Object3D | null = null;
    setItem(null);
    goodsObject(source)
      .then((o) => {
        if (!alive) return disposeGoods(o);
        made = o;
        setItem(o);
        onReady?.();
      })
      .catch((e: Error) => alive && onError?.(e));
    return () => {
      alive = false;
      if (made) disposeGoods(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // nothing draws while the page is hidden
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  return (
    <div
      className={`relative h-full w-full touch-none select-none ${className}`}
      data-testid="goods-viewer"
      data-ready={item ? '1' : '0'}
      onPointerUp={(e) => {
        const p = lastTap.current;
        const now = performance.now();
        if (now - p.t < 320 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 24) {
          setResetKey((k) => k + 1);
          lastTap.current = { t: 0, x: 0, y: 0 };
        } else lastTap.current = { t: now, x: e.clientX, y: e.clientY };
      }}
    >
      <Canvas flat dpr={[1, 2]} frameloop={visible ? 'always' : 'never'} camera={{ fov: 30, position: [0, 0, 4] }} gl={{ antialias: true, alpha: true }}>
        {item ? <Stage item={item} resetKey={resetKey} /> : null}
      </Canvas>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: GRAIN, mixBlendMode: 'multiply' }} />
    </div>
  );
}
