'use client';

import { useEffect, useRef, useState } from 'react';
import { frontDepth, makeDab, makeStrokeField, PALETTE_WARM, paintMaterials, type PaintSet } from './paintLook';

/**
 * /lab/paint3d (client 2026-12-14): 3D を筆の絵に見せる試し — the KIMORIN-hood member made 3D (Hunyuan 3D 3.1 on Runware,
 * from the rig prototype's painting) and one prop (the Mars traffic UFO, its atlas repainted in the AC touch), drawn with
 * the painted look of paintLook.ts. ?look=npr (default) | tex (the model's texture as it comes) | proj (the texture
 * repainted from painted views, when design/style-ac/paint3d made it) ; ?spin=0 stops the turn ; ?side=2d puts the 2D
 * painting beside it ; ?prop=0 hides the UFO ; ?sway=0 stops the cloth ; ?yaw=<deg> a fixed angle (for sheets).
 */
const DIR = '/lab/paint3d';
const FIG: Record<string, string> = { npr: `${DIR}/member-a.glb`, tex: `${DIR}/member-a.glb`, proj: `${DIR}/member-proj.glb` };
const PROP = '/planets/mars-film/ufo3d/traffic-ufo.glb';

type Look = 'npr' | 'tex' | 'proj';

export function Paint3dLab() {
  const host = useRef<HTMLDivElement>(null);
  const [fps, setFps] = useState(0);
  const [info, setInfo] = useState('');
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const look = (q.get('look') as Look) || 'npr';
  const spin = q.get('spin') !== '0';
  const side2d = q.get('side') === '2d';
  const showProp = q.get('prop') !== '0';
  const sway = q.get('sway') !== '0';
  const fixedYaw = q.get('yaw');

  useEffect(() => {
    let stop = false;
    let raf = 0;
    const el = host.current;
    if (!el) return;
    (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      if (stop) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(w, h);
      renderer.domElement.style.cssText = 'position:absolute;inset:0';
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50);
      cam.position.set(0, 0.62, 3.4);
      cam.lookAt(0, 0.5, 0);

      const field = makeStrokeField(THREE);
      const dab = makeDab(THREE);
      const loader = new GLTFLoader();
      const sets: PaintSet[] = [];

      /** load a GLB, bake it to height 1 with its feet on y=0 (so the look's widths and the motion's heights are in one unit) */
      const load = async (src: string, height: number, yRange: [number, number], fieldScale: number, swayK: number, front?: { tex: import('three').Texture; rect: [number, number, number, number] }) => {
        const gltf = await loader.loadAsync(src);
        const meshes: import('three').Mesh[] = [];
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) meshes.push(m);
        });
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        const k = height / size.y;
        const centre = box.getCenter(new THREE.Vector3());
        const g = new THREE.Group();
        let verts = 0;
        for (const m of meshes) {
          const geo = (m.geometry as import('three').BufferGeometry).clone();
          geo.applyMatrix4(m.matrixWorld);
          geo.translate(-centre.x, -box.min.y, -centre.z);
          geo.scale(k, k, k);
          if (!geo.attributes.normal) geo.computeVertexNormals();
          verts += geo.attributes.position.count;
          const map = ((m.material as import('three').MeshStandardMaterial).map ?? null) as import('three').Texture | null;
          const set = paintMaterials(THREE, map, field, dab, PALETTE_WARM, yRange, fieldScale);
          set.shared.uSway.value = swayK;
          sets.push(set);
          if (front) {
            geo.computeBoundingBox();
            const bb = geo.boundingBox!;
            const boxX: [number, number] = [bb.min.x, bb.max.x];
            const zr: [number, number] = [bb.min.z, bb.max.z];
            const u = set.body.uniforms;
            u.uFront.value = front.tex;
            u.uFrontDepth.value = frontDepth(THREE, geo, boxX, zr);
            u.uFrontOn.value = 1;
            const gk = Number(q.get('grade') ?? '1');
            u.uGain.value.set(1.15, 0.92, 0.95);
            u.uBias.value.set(0.02, -0.02, 0.0);
            u.uGradeK.value = gk;
            u.uImgRect.value.set(...front.rect);
            u.uBoxX.value.set(...boxX);
            u.uZRange.value.set(...zr);
          }
          const body = new THREE.Mesh(geo, set.body);
          const hull = new THREE.Mesh(geo, set.hull);
          // (c) the edge dabs live on every 3rd vertex
          const pos = geo.attributes.position;
          const nor = geo.attributes.normal;
          const step = 3;
          const n = Math.floor(pos.count / step);
          const pg = new THREE.BufferGeometry();
          const p = new Float32Array(n * 3);
          const nn = new Float32Array(n * 3);
          const seed = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const j = i * step;
            p.set([pos.getX(j), pos.getY(j), pos.getZ(j)], i * 3);
            nn.set([nor.getX(j), nor.getY(j), nor.getZ(j)], i * 3);
            seed[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
          }
          pg.setAttribute('position', new THREE.BufferAttribute(p, 3));
          pg.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
          pg.setAttribute('aSeed', new THREE.BufferAttribute(seed.map((x) => Math.abs(x)), 1));
          const pts = new THREE.Points(pg, set.dabs);
          hull.renderOrder = 0;
          body.renderOrder = 1;
          pts.renderOrder = 2;
          g.add(hull, body, pts);
          set.setMode(look === 'tex' ? 'tex' : 'npr');
        }
        const bb = new THREE.Box3().setFromObject(g);
        return { g, verts, dbg: `${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)} → ${bb.min.y.toFixed(2)}..${bb.max.y.toFixed(2)}` };
      };

      // the source painting, projected from the front (its figure's box in the picture: 683×1024, x 46–640, y 7–1009)
      const useFront = q.get('front') !== '0' && look !== 'tex';
      const frontTex = useFront ? await new THREE.TextureLoader().loadAsync(`${DIR}/front-2d.webp`) : null;
      if (frontTex) frontTex.colorSpace = THREE.SRGBColorSpace;
      const fig = await load(FIG[look] ?? FIG.npr, 1, [0, 1], 1.3, sway ? 1 : 0, frontTex ? { tex: frontTex, rect: [46 / 683, 1 - 7 / 1024, 640 / 683, 1 - 1009 / 1024] } : undefined);
      if (stop) return;
      scene.add(fig.g);
      let prop: import('three').Group | null = null;
      if (showProp) {
        const pr = await load(PROP, 0.07, [0, 0.07], 6, 0);
        prop = new THREE.Group();
        prop.add(pr.g);
        scene.add(prop);
      }
      setInfo(`${look} · ${fig.verts} verts`);

      let last = performance.now();
      let frames = 0;
      let acc = 0;
      const t0 = performance.now();
      const draw = (t: number, yaw: number | null) => {
        for (const s of sets) s.shared.uTime.value = t;
        fig.g.rotation.y = yaw != null ? yaw : fixedYaw != null ? (Number(fixedYaw) * Math.PI) / 180 : spin ? t * 0.45 : 0;
        // a small idle: the whole figure rises and settles with the breath
        fig.g.position.y = 0.004 * Math.sin(t * 1.9);
        if (prop) {
          const a = t * 0.6;
          prop.position.set(Math.cos(a) * 0.5, 1.02 + 0.04 * Math.sin(t * 1.3), Math.sin(a) * 0.5 - 0.15);
          prop.rotation.set(0.25 * Math.sin(a), -a + Math.PI / 2, -0.2);
        }
        renderer.render(scene, cam);
      };
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        frames++;
        acc += now - last;
        last = now;
        if (acc > 1000) {
          setFps(Math.round((frames * 1000) / acc));
          frames = 0;
          acc = 0;
        }
        draw((now - t0) / 1000, null);
        raf = requestAnimationFrame(tick);
      };
      // ?manual=1: no clock — a recorder draws exact frames (window.__paint3d.draw(t, yawRadians))
      if (q.get('manual') !== '1') raf = requestAnimationFrame(tick);
      else draw(0, null);
      (window as unknown as { __paint3d?: object }).__paint3d = { ready: true, draw };
    })().catch((e) => setInfo(`error: ${String(e)}`));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      el.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'radial-gradient(ellipse at 50% 45%, #f3e6cf 0%, #d9c3a2 60%, #a98c6c 100%)' }}>
      {/* paper grain over everything (screen space on purpose: the canvas, not the object) */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
        {side2d && (
          <div style={{ flex: 1, position: 'relative' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${DIR}/front-2d.webp`} alt="2D" style={{ position: 'absolute', left: '50%', top: '50%', height: '78%', transform: 'translate(-50%,-46%)' }} />
          </div>
        )}
        <div ref={host} style={{ flex: 1, position: 'relative' }} />
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: 0.22,
          mixBlendMode: 'multiply',
          backgroundImage:
            'url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%27160%27 height=%27160%27><filter id=%27n%27><feTurbulence type=%27fractalNoise%27 baseFrequency=%270.9%27 numOctaves=%272%27/><feColorMatrix values=%270 0 0 0 0.55 0 0 0 0 0.5 0 0 0 0 0.45 0 0 0 0.9 0%27/></filter><rect width=%27160%27 height=%27160%27 filter=%27url(%23n)%27/></svg>")',
        }}
      />
      <div data-testid="paint3d-info" style={{ position: 'absolute', left: 8, top: 8, font: '12px monospace', color: '#3a2a20' }}>
        {info} · {fps} fps
      </div>
    </div>
  );
}
