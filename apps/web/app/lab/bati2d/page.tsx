'use client';

import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * /lab/bati2d?planet=moon|jupiter|mercury&view=q3|front: Bati alone (the member hidden) on a transparent 768 x 768 canvas, the real planet-mini model with its face and wings.
 * It is the source of the 2D pictures of Bati (public/lab/bati/<planet>.webp): scripts/moonassets/render-bati-2d.mjs drives it, waits for [data-ready] and
 * crops the canvas. Rerun the script when a model changes.
 */
export default function Bati2dPage() {
  const ref = useRef<HTMLCanvasElement>(null);
  const q = useSearchParams();
  const pq = q.get('planet');
  const planet = pq === 'mercury' ? 'mercury' : pq === 'moon' ? 'moon' : 'jupiter';
  const view = q.get('view') === 'front' ? 'front' : 'q3';
  useEffect(() => {
    let off = () => {};
    void (async () => {
      const el = ref.current;
      if (!el) return;
      if (planet === 'moon') {
        // the Moon Bati (public/lab/moon/bati-moon.glb, wings at their calm rest pose), flat even light, front 3/4, transparent
        const THREE = await import('three');
        const { createMoonBatiGlb } = await import('@/components/moon3d/moonBatiGlb');
        const m = await createMoonBatiGlb();
        m.state.calm = true; m.tick(0);
        const r = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.outputColorSpace = THREE.SRGBColorSpace; r.setPixelRatio(1); r.setSize(768, 768, false); r.setClearColor(0x000000, 0);
        const scene = new THREE.Scene();
        scene.add(new THREE.AmbientLight(0xffffff, 3.2));
        m.root.rotation.y = view === 'front' ? 0 : 0.28;
        scene.add(m.root); scene.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(m.root), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        const cam = new THREE.PerspectiveCamera(20, 1, 0.01, 100);
        const d = (Math.max(sz.x, sz.y) * 0.62) / Math.tan((20 * Math.PI) / 360);
        cam.position.set(c.x, c.y + sz.y * 0.12, c.z + d); cam.lookAt(c.x, c.y, c.z);
        r.render(scene, cam);
        off = () => { m.dispose(); r.dispose(); };
        el.setAttribute('data-ready', '1');
        return;
      }
      const { createPlanetMini } = await import('@/components/lab/planetmini/scene');
      const a = createPlanetMini(el, { member: 'none', planet, partner: true, solo: true, clip: 'planet', view: view as 'q3', ink: false, nofan: true, speed: 1, transparent: true });
      await a.ready;
      off = () => a.dispose();
      setTimeout(() => el.setAttribute('data-ready', '1'), 2500);
    })();
    return () => off();
  }, [planet, view]);
  return (
    <div style={{ background: 'transparent', margin: 0 }}>
      <canvas ref={ref} width={768} height={768} style={{ width: 768, height: 768, display: 'block' }} />
    </div>
  );
}
