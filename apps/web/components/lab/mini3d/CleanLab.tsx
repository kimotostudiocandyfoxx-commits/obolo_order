'use client';

/**
 * Jupiter mini as a 3D model from a clean 4-view reference (client 2026-12-16, experiment 2). Side by side, each on its own
 * turntable: the earlier single-front-view Hunyuan model (with wings) and the new Tripo 3.1 multi-view models of the clean
 * wingless character (raw, and with the painted views baked back onto the UVs). One renderer, one scissor viewport per panel.
 *   ?real=jupiter-clean            (default) the panels below
 *   ?panels=a,b,c                  which panels (ids in PANELS)
 *   ?wire=1                        wireframe over the paint
 *   ?speed=0.6                     turntable rad/s (0 = still)  ?yaw=90 fixed view in degrees (with speed=0)
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

type Panel = { id: string; label: string; url: string };
const BASE = '/lab/mini3d/clean';
const PANELS: Panel[] = [
  { id: 'old', label: 'Hunyuan, one front view (earlier, with wings)', url: '/lab/mini3d/jupiter-mini.glb' },
  { id: 'raw', label: 'Tripo 3.1, 4 clean views (its own texture)', url: `${BASE}/jupiter-clean-raw.glb` },
  { id: 'bake', label: 'Tripo 3.1 + painted views baked to UV', url: `${BASE}/jupiter-clean-bake.glb` },
];

type Info = { tris: number; kb: number; err?: string };

export function CleanLab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);

  useEffect(() => {
    if (!q || !ref.current) return;
    const ids = (q.get('panels') ?? PANELS.map((p) => p.id).join(',')).split(',');
    const panels = ids.map((i) => PANELS.find((p) => p.id === i)).filter(Boolean) as Panel[];
    const speed = Number(q.get('speed') ?? 0.6);
    const yaw0 = (Number(q.get('yaw') ?? 0) * Math.PI) / 180;
    const wire = q.get('wire') === '1';
    const canvas = ref.current;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0xe9e4d8);
    renderer.setScissorTest(true);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(0.6, 1.2, 1.4);
    scene.add(sun);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    cam.position.set(0, 0.55, 4.2);
    cam.lookAt(0, 0.5, 0);
    const groups: (THREE.Group | null)[] = panels.map(() => null);
    let dead = false;
    panels.forEach((p, i) => {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder as never);
      l.load(
        p.url,
        (g) => {
          if (dead) return;
          let tris = 0;
          g.scene.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const mat = m.material as THREE.MeshStandardMaterial;
            // painted look: the baked picture as it is (unlit), no shine
            const map = mat.map;
            if (map) map.colorSpace = THREE.SRGBColorSpace;
            m.material = new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : mat.color, side: THREE.FrontSide, wireframe: false });
            tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
            if (wire) {
              const w = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x1a1a1a, wireframe: true, transparent: true, opacity: 0.35 }));
              m.add(w);
            }
          });
          const box = new THREE.Box3().setFromObject(g.scene);
          const size = box.getSize(new THREE.Vector3());
          const s = 1.6 / Math.max(size.y, 0.001);
          const grp = new THREE.Group();
          g.scene.scale.setScalar(s);
          g.scene.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s);
          grp.add(g.scene);
          scene.add(grp);
          groups[i] = grp;
          fetch(p.url, { method: 'HEAD' }).then((r) => setInfo((o) => ({ ...o, [p.id]: { tris: Math.round(tris), kb: Math.round(Number(r.headers.get('content-length') ?? 0) / 1024) } }))).catch(() => setInfo((o) => ({ ...o, [p.id]: { tris: Math.round(tris), kb: 0 } })));
        },
        undefined,
        () => setInfo((o) => ({ ...o, [p.id]: { tris: 0, kb: 0, err: 'not found yet' } })),
      );
    });
    let raf = 0;
    const t0 = performance.now();
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) renderer.setSize(W, H, false), renderer.setPixelRatio(dpr);
      const t = (performance.now() - t0) / 1000;
      const w = W / panels.length;
      renderer.setViewport(0, 0, W, H);
      renderer.setScissor(0, 0, W, H);
      renderer.clear();
      panels.forEach((_, i) => {
        groups.forEach((g, k) => g && (g.visible = k === i));
        const g = groups[i];
        if (g) g.rotation.y = yaw0 + t * speed;
        cam.aspect = w / H;
        cam.updateProjectionMatrix();
        renderer.setViewport(i * w, 0, w, H);
        renderer.setScissor(i * w, 0, w, H);
        renderer.render(scene, cam);
      });
    };
    draw();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    };
  }, [q]);

  const ids = (q?.get('panels') ?? PANELS.map((p) => p.id).join(',')).split(',');
  const panels = ids.map((i) => PANELS.find((p) => p.id === i)).filter(Boolean) as Panel[];
  return (
    <div style={{ minHeight: '100vh', background: '#e9e4d8', fontFamily: 'system-ui, sans-serif', color: '#2b2520' }}>
      <canvas ref={ref} style={{ width: '100%', height: '70vh', minHeight: 360, display: 'block' }} />
      <div style={{ display: 'flex' }}>
        {panels.map((p) => (
          <div key={p.id} style={{ flex: 1, padding: '10px 12px', fontSize: 13, lineHeight: 1.5 }}>
            <div style={{ fontWeight: 600 }}>{p.label}</div>
            <div>{info[p.id]?.err ?? (info[p.id] ? `${info[p.id].tris.toLocaleString()} triangles, ${info[p.id].kb} KB` : 'loading')}</div>
          </div>
        ))}
      </div>
      <p style={{ padding: '4px 12px 24px', fontSize: 12, opacity: 0.7 }}>?wire=1 wireframe, ?speed=0 and ?yaw=90 a fixed side view, ?panels=old,bake</p>
    </div>
  );
}
