'use client';

import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useSearchParams } from 'next/navigation';
import { loadGateGlb } from '@/components/temple/gateAssets';

/**
 * /lab/fitgen?m=shelf,stool,dome,mirror  QA sheet of the generated fitting-room models (public/temple/fit/*.glb): one row per model, four angles (front, side, back, 3/4) with the real texture.
 * Not linked from the app. window.__fitgen = { tris: {name: n}, done: true } when drawn.
 */
function Inner() {
  const ref = useRef<HTMLCanvasElement>(null);
  const q = useSearchParams();
  useEffect(() => {
    const names = (q.get('m') ?? 'shelf,stool').split(',');
    const canvas = ref.current!; const W = 1200, H = 300 * names.length;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H, false); r.setScissorTest(true);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#d9d2e6');
    let alive = true; const stats: Record<string, number> = {};
    void (async () => {
      for (let i = 0; i < names.length; i++) {
        const g = await loadGateGlb(names[i], 'fit');
        g.geo.computeBoundingBox(); const bb = g.geo.boundingBox!; const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
        const mesh = new THREE.Mesh(g.geo, new THREE.MeshBasicMaterial({ map: g.map })); scene.add(mesh);
        stats[names[i]] = (g.geo.index?.count ?? g.geo.attributes.position.count) / 3;
        const R = Math.max(size.x, size.y, size.z) * 1.35;
        (q.get('yaw') ? q.get('yaw')!.split(',').map((d) => (+d * Math.PI) / 180) : [0, Math.PI / 2, Math.PI, Math.PI / 4]).forEach((yaw, k) => {
          const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
          cam.position.set(c.x + Math.sin(yaw) * R * 2.2, c.y + R * (k === 3 ? 0.5 : 0.12), c.z + Math.cos(yaw) * R * 2.2); cam.lookAt(c);
          r.setViewport(k * 300, (names.length - 1 - i) * 300, 300, 300); r.setScissor(k * 300, (names.length - 1 - i) * 300, 300, 300); r.render(scene, cam);
        });
        scene.remove(mesh);
      }
      if (alive) (window as unknown as { __fitgen: unknown }).__fitgen = { tris: stats, done: true };
    })();
    return () => { alive = false; r.dispose(); };
  }, [q]);
  return <canvas ref={ref} width={1200} height={600} style={{ width: 1200, height: 'auto', display: 'block' }} />;
}
export default function Page() { return <Suspense fallback={null}><Inner /></Suspense>; }
