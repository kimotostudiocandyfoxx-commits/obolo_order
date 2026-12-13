'use client';

import { useEffect, useRef, useState } from 'react';
import type { LoopGrade } from '@/lib/player/marsFilm';

/**
 * 火星のUFOを本物の3Dに (client 2026-12-12, test): the painted UFO made into a GLB by Hunyuan 3D 3.1 (Runware), drawn
 * with three.js over the painted loops. The look stays close to the painting: the texture keeps the painted colours
 * (no PBR), light comes in 3 flat steps (cel), a rim light in the height's colour on the edges facing away from the
 * camera's side (the sun is low ahead in all three loops — back light), a soft glow behind, and the member's colour as
 * a tint. three.js is loaded only when this mounts (lazy); a WebGL failure calls onFail so the caller shows its sprite.
 *
 * `path(t)` places the UFO in normalised screen space each frame: x,y (0..1, centre of the UFO), s (its width as a
 * share of the canvas width), yaw / bank / pitch in radians.
 */
export interface UfoPose {
  x: number;
  y: number;
  s: number;
  yaw: number;
  bank: number;
  pitch: number;
  /** 0..1, how far it is (1 = far: dimmer, hazier) */
  far?: number;
}

export function Ufo3d({
  src,
  grade,
  tint,
  path,
  onFail,
  className,
}: {
  src: string;
  grade: LoopGrade;
  /** the member's colour (#rrggbb), mixed into the paint a little */
  tint?: string;
  path: (t: number) => UfoPose;
  onFail?: () => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const gradeRef = useRef(grade);
  gradeRef.current = grade;
  const pathRef = useRef(path);
  pathRef.current = path;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    let raf = 0;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
        if (dead || !host.current) return;
        const el = host.current;
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement);
        renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';

        const scene = new THREE.Scene();
        // an orthographic-ish feel would flatten it; a narrow lens keeps the painting's calm perspective
        const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
        cam.position.set(0, 0, 10);

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(src);
        if (dead) return;
        const model = gltf.scene;
        // centre and normalise: 1 unit wide
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        model.position.sub(centre);
        const unit = new THREE.Group();
        unit.add(model);
        unit.scale.setScalar(1 / Math.max(size.x, size.z, 1e-6));
        const rig = new THREE.Group(); // yaw → pitch → bank
        rig.add(unit);
        scene.add(rig);

        // cel material: the painted texture, lit in 3 flat steps, a fresnel rim in the height's colour
        const uniforms = {
          uLight: { value: new THREE.Vector3(0.3, 0.75, -0.6).normalize() },
          uShade: { value: new THREE.Color(grade.shade) },
          uShadeK: { value: grade.shadeK },
          uRim: { value: new THREE.Color(grade.rim) },
          uTint: { value: new THREE.Color(tint ?? '#ffffff') },
          uTintK: { value: tint ? 0.28 : 0 },
          uFar: { value: 0 },
          uHaze: { value: new THREE.Color(grade.glow) },
        };
        const mats: import('three').ShaderMaterial[] = [];
        model.traverse((o) => {
          const m = o as import('three').Mesh;
          if (!m.isMesh) return;
          const old = m.material as import('three').MeshStandardMaterial;
          const map = old.map ?? null;
          if (map) map.colorSpace = THREE.SRGBColorSpace;
          const mat = new THREE.ShaderMaterial({
            uniforms: { ...uniforms, uMap: { value: map }, uHasMap: { value: map ? 1 : 0 }, uBase: { value: old.color ?? new THREE.Color('#c86040') } },
            vertexShader: /* glsl */ `
              varying vec2 vUv; varying vec3 vN; varying vec3 vV;
              void main() {
                vUv = uv;
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                vN = normalize(normalMatrix * normal);
                vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
              }`,
            fragmentShader: /* glsl */ `
              uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uBase;
              uniform vec3 uLight; uniform vec3 uShade; uniform float uShadeK; uniform vec3 uRim;
              uniform vec3 uTint; uniform float uTintK; uniform float uFar; uniform vec3 uHaze;
              varying vec2 vUv; varying vec3 vN; varying vec3 vV;
              void main() {
                vec3 paint = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : uBase;
                // the 3D maker's texture comes out softer and pinker than the painting: a little contrast and
                // saturation back, and warmed toward the painting's copper
                paint = clamp((paint - 0.45) * 1.18 + 0.45, 0.0, 1.0);
                float lum = dot(paint, vec3(0.299, 0.587, 0.114));
                paint = mix(vec3(lum), paint, 0.82) * vec3(0.98, 0.95, 1.04);
                // the member's colour: a soft multiply toward it (keeps the painted strokes)
                paint = mix(paint, paint * uTint * 1.6, uTintK);
                vec3 n = normalize(vN);
                float d = dot(n, normalize(uLight));
                // 3 flat steps, the darkest not black (painted shadow is coloured)
                float k = d > 0.35 ? 1.0 : d > -0.15 ? 0.78 : 0.58;
                vec3 c = paint * k;
                c = mix(c, c * (0.55 + uShade * 0.9), uShadeK * (1.0 - k * 0.6));
                // rim: edges seen at a grazing angle, brighter on the side the sun is (behind, low ahead)
                float f = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.4);
                float side = clamp(0.55 + 0.6 * n.y, 0.0, 1.0);
                c += uRim * smoothstep(0.35, 0.85, f) * 0.85 * side;
                // far: into the height's haze
                c = mix(c, uHaze * 0.9, uFar * uFar * 0.4);
                gl_FragColor = vec4(c, 1.0);
                #include <colorspace_fragment>
              }`,
          });
          m.material = mat;
          mats.push(mat);
        });

        // glow behind (a soft sprite in the height's colour)
        const gc = document.createElement('canvas');
        gc.width = gc.height = 128;
        const gx = gc.getContext('2d')!;
        const rg = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
        rg.addColorStop(0, 'rgba(255,255,255,0.9)');
        rg.addColorStop(0.4, 'rgba(255,255,255,0.35)');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        gx.fillStyle = rg;
        gx.fillRect(0, 0, 128, 128);
        const glowTex = new THREE.CanvasTexture(gc);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(grade.glow), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.renderOrder = -1;
        scene.add(glow);

        let W = 0;
        let H = 0;
        const fit = () => {
          const r = el.getBoundingClientRect();
          if (r.width === W && r.height === H) return;
          W = r.width;
          H = r.height;
          renderer.setSize(W, H, false);
          cam.aspect = W / Math.max(1, H);
          cam.updateProjectionMatrix();
        };
        const v = new THREE.Vector3();
        const frame = () => {
          raf = requestAnimationFrame(frame);
          fit();
          if (!W) return;
          const g = gradeRef.current;
          for (const m of mats) {
            m.uniforms.uShade.value.set(g.shade);
            m.uniforms.uShadeK.value = g.shadeK;
            m.uniforms.uRim.value.set(g.rim);
            m.uniforms.uHaze.value.set(g.glow);
          }
          (glow.material as import('three').SpriteMaterial).color.set(g.glow);
          const p = pathRef.current(performance.now() / 1000);
          for (const m of mats) m.uniforms.uFar.value = p.far ?? 0;
          // screen → world at the model's depth (z=0 plane, camera at 10)
          const hWorld = 2 * Math.tan((cam.fov * Math.PI) / 360) * 10;
          const wWorld = hWorld * cam.aspect;
          v.set((p.x - 0.5) * wWorld, (0.5 - p.y) * hWorld, 0);
          rig.position.copy(v);
          rig.scale.setScalar(p.s * wWorld * 0.84); // the model's width vs the picture's (the picture has a margin)
          rig.rotation.set(p.pitch, p.yaw, p.bank, 'YXZ');
          glow.position.set(v.x, v.y, -0.5);
          glow.scale.setScalar(p.s * wWorld * 1.6);
          renderer.render(scene, cam);
        };
        frame();
        setReady(true);
        cleanup = () => {
          cancelAnimationFrame(raf);
          renderer.dispose();
          renderer.domElement.remove();
          glowTex.dispose();
          for (const m of mats) m.dispose();
        };
      } catch {
        if (!dead) onFail?.();
      }
    })();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
    // the model and tint are fixed for a mount; grade and path are read live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, tint]);

  return <div ref={host} className={className} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: ready ? 1 : 0, transition: 'opacity .4s' }} />;
}
