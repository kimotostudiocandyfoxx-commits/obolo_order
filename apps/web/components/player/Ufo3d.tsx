'use client';

import { useEffect, useRef, useState } from 'react';
import type { LoopGrade } from '@/lib/player/marsFilm';
import { celMaterial, loadUfoModel, setCelGrade } from './ufo3dCel';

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

        const { rig, meshes } = await loadUfoModel(THREE, src);
        if (dead) return;
        scene.add(rig);
        // the cel look (ufo3dCel, shared with the film mode's traffic)
        const mats = meshes.map((m) => {
          const mat = celMaterial(THREE, m.material as import('three').MeshStandardMaterial, grade, tint);
          m.material = mat;
          return mat;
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
          for (const m of mats) setCelGrade(m, g);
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
